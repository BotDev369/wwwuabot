/**
 * Головний проєкт: одна гарантія для `api-dev` і `bot-dev`.
 *
 * @module @wwwuabot/shared/database/tenants
 */

import { ensureTables } from "./ensure-tables";
import { DEFAULT_TENANT_KEY } from "../tenants/index";

/** Проєкт у тому вигляді, у якому його бачить бот і API. */
export interface TenantRow {
  id: number;
  key: string;
  name: string;
  status: string;
  /** Режим входу; у рядку, створеному до колонки, — `null` (це `request`). */
  join_mode?: string | null;
}

/** Головний проєкт уже перевірили в цьому інстансі — окремо для кожної бази. */
const defaults = new WeakMap<D1Database, Promise<number>>();

/**
 * Гарантує, що головний проєкт існує, і повертає його номер.
 *
 * Ідемпотентна: спершу читає `main`, і лише якщо рядка немає — заводить його.
 * Провал не кешується, інакше одна збійна секунда D1 лишала б воркер без
 * проєкту до перезапуску інстансу.
 */
export function ensureDefaultTenant(db: D1Database): Promise<number> {
  const cached = defaults.get(db);
  if (cached) return cached;

  const task = (async () => {
    await ensureTables(db, ["tenants", "tenant_members"]);

    const existing = await db
      .prepare("SELECT id FROM tenants WHERE key = ?")
      .bind(DEFAULT_TENANT_KEY)
      .first<{ id: number }>();
    if (existing) return existing.id;

    // Назва = ключ, доки немає бренду: справжня назва приїде з налаштуваннями.
    await db
      .prepare("INSERT INTO tenants (key, name) VALUES (?, ?)")
      .bind(DEFAULT_TENANT_KEY, DEFAULT_TENANT_KEY)
      .run();

    const created = await db
      .prepare("SELECT id FROM tenants WHERE key = ?")
      .bind(DEFAULT_TENANT_KEY)
      .first<{ id: number }>();
    if (!created) throw new Error(`D1: default tenant "${DEFAULT_TENANT_KEY}" was not created.`);
    return created.id;
  })();

  task.catch(() => defaults.delete(db));
  defaults.set(db, task);
  return task;
}

/** Проєкт за ключем; `null` — такого немає. */
export async function readTenantByKey(db: D1Database, key: string): Promise<TenantRow | null> {
  return db
    .prepare("SELECT id, key, name, status, join_mode FROM tenants WHERE key = ?")
    .bind(key)
    .first<TenantRow>();
}

/** Проєкт за номером; `null` — такого немає. */
export async function readTenantById(db: D1Database, id: number): Promise<TenantRow | null> {
  return db
    .prepare("SELECT id, key, name, status, join_mode FROM tenants WHERE id = ?")
    .bind(id)
    .first<TenantRow>();
}

/** Чи є людина членом проєкту. Головний проєкт членства не потребує (D26). */
export async function isTenantMember(
  db: D1Database,
  tenantId: number,
  userId: number,
): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 AS present FROM tenant_members WHERE tenant_id = ? AND user_id = ?")
    .bind(tenantId, userId)
    .first<{ present: number }>();
  return Boolean(row);
}

/** Чи людина — власник проєкту (D42): роль читаємо там, де її пишуть, — `tenant_members`. */
export async function isTenantOwner(
  db: D1Database,
  tenantId: number,
  userId: number,
): Promise<boolean> {
  const row = await db
    .prepare(
      "SELECT 1 AS present FROM tenant_members WHERE tenant_id = ? AND user_id = ? AND role = 'owner'",
    )
    .bind(tenantId, userId)
    .first<{ present: number }>();
  return Boolean(row);
}

/** Власники проєкту — адресати сповіщень (BACKLOG #15). */
export async function listTenantOwnerIds(db: D1Database, tenantId: number): Promise<number[]> {
  const result = await db
    .prepare("SELECT user_id FROM tenant_members WHERE tenant_id = ? AND role = 'owner'")
    .bind(tenantId)
    .all<{ user_id: number }>();
  return (result.results ?? []).map((row) => Number(row.user_id));
}

/**
 * Додати членство, не чіпаючи наявне: повторний вступ того самого рядка нічого
 * не робить і не змінює роль.
 *
 * Роль тут — літерал `'member'`, а не параметр: власника заводить лише
 * заведення проєкту, тож вступ не може стати шляхом до чужої ролі.
 */
export async function addTenantMember(
  db: D1Database,
  tenantId: number,
  userId: number,
): Promise<boolean> {
  const result = await db
    .prepare(
      "INSERT OR IGNORE INTO tenant_members (tenant_id, user_id, role) VALUES (?, ?, 'member')",
    )
    .bind(tenantId, userId)
    .run();
  return (result.meta?.changes ?? 0) > 0;
}

/**
 * Запам'ятати проєкт людини в боті (D28).
 *
 * `INSERT … ON CONFLICT`, а не `UPDATE`: рядка `users` може ще не бути, і тоді
 * простий `UPDATE` тихо втратив би вибір. Цією самою дією людина, яка вступила
 * на платформі, з'являється в проєкті й у чаті, а не лише в Mini App.
 */
export async function rememberTenantForUser(
  db: D1Database,
  userId: number,
  tenantId: number,
): Promise<void> {
  await ensureTables(db, ["users"]);
  await db
    .prepare(
      `INSERT INTO users (user_id, tenant_id, created_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET tenant_id = excluded.tenant_id`,
    )
    .bind(userId, tenantId)
    .run();
}

/**
 * Проєкт, який людина обрала останнім; `null` — не обирала (рядка немає).
 *
 * Читає те саме поле, що пише `rememberTenantForUser` (D28): у боті й у Mini App
 * один вибір, тож спільнота, у якій людина працювала, відкривається знову.
 */
export async function readUserTenantId(db: D1Database, userId: number): Promise<number | null> {
  const row = await db
    .prepare("SELECT tenant_id FROM users WHERE user_id = ?")
    .bind(userId)
    .first<{ tenant_id: number | null }>();
  return row?.tenant_id ?? null;
}

/** Роль людини в проєкті; `null` — вона не член. Потрібна, щоб не прибрати власника. */
export async function readTenantMemberRole(
  db: D1Database,
  tenantId: number,
  userId: number,
): Promise<string | null> {
  const row = await db
    .prepare("SELECT role FROM tenant_members WHERE tenant_id = ? AND user_id = ?")
    .bind(tenantId, userId)
    .first<{ role: string }>();
  return row?.role ?? null;
}

/**
 * Прибрати членство; `false` — рядка не було.
 *
 * Одна дія на два входи (вихід людини й відкликання власником): друга копія
 * `DELETE` розійшлася б із першою на першій же зміні схеми.
 */
export async function removeTenantMember(
  db: D1Database,
  tenantId: number,
  userId: number,
): Promise<boolean> {
  const result = await db
    .prepare("DELETE FROM tenant_members WHERE tenant_id = ? AND user_id = ?")
    .bind(tenantId, userId)
    .run();
  return (result.meta?.changes ?? 0) > 0;
}

/**
 * Передати власність: власник стає учасником, учасник — власником.
 *
 * Один `UPDATE` на два рядки: D1 виконує його атомарно, тож стану «власників
 * двоє» чи «власника немає» не існує навіть між двома запитами. `false` —
 * рядків не два (когось прибрали між перевіркою і записом).
 */
export async function transferTenantOwner(
  db: D1Database,
  tenantId: number,
  fromUserId: number,
  toUserId: number,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE tenant_members
          SET role = CASE WHEN user_id = ? THEN 'owner' ELSE 'member' END
        WHERE tenant_id = ? AND user_id IN (?, ?)`,
    )
    .bind(toUserId, tenantId, fromUserId, toUserId)
    .run();
  return (result.meta?.changes ?? 0) === 2;
}
