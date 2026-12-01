/**
 * Проєкти: читання, заведення й членство — один шар над `tenants`.
 *
 * Рядок читають резолвер, адмінка й далі бот; три копії `SELECT … FROM tenants`
 * розійшлися б на першій правці. `ensureDefaultTenant` — гарантія, а не сід.
 *
 * @module api-dev/src/services/tenants
 */

import { ensureTables } from "@wwwuabot/shared/database/ensure-tables";
import { seedTenantScreens } from "./screens-seed.service";
import { apiLog } from "../shared/logger";
import {
  ensureDefaultTenant,
  isTenantMember,
  readTenantById,
  readTenantByKey,
  readTenantMemberRole,
  removeTenantMember,
  transferTenantOwner,
  type TenantRow,
} from "@wwwuabot/shared/database/tenants";
import {
  tenantJoinMode,
  tenantKeyFromStartParam,
  type TenantJoinMode,
  type TenantRole,
  type TenantTariff,
} from "@wwwuabot/shared/tenants";

// Читання проєктів і членства — спільні з ботом: друга копія SQL розійшлася б
// на першій правці (D27).
export {
  ensureDefaultTenant,
  isTenantMember,
  isTenantOwner,
  listTenantOwnerIds,
  readTenantById,
  readTenantByKey,
  readTenantMemberRole,
  readUserTenantId,
  rememberTenantForUser,
  removeTenantMember,
  transferTenantOwner,
} from "@wwwuabot/shared/database/tenants";

/** Проєкт у тому вигляді, у якому його віддають назовні. */
export interface Tenant {
  id: number;
  key: string;
  name: string;
  status: string;
}

/**
 * Проєкт із режимом входу — те, що бачить адмінка (D41).
 *
 * Окремий тип, а не поле в `Tenant`: резолверу проєкту режим не потрібен, а
 * рядок бази несе `NULL`, який назова не має права показати як є.
 */
export interface TenantWithJoinMode extends Tenant {
  join_mode: TenantJoinMode;
}

/** Проєкт разом із кількістю членів — для списку в панелі. */
export interface TenantWithMembers extends TenantWithJoinMode {
  members: number;
}

function toTenant(row: TenantRow): Tenant {
  return { id: row.id, key: row.key, name: row.name, status: row.status };
}

/** Рядок бази → те, що бачить адмінка: режим нормалізований, а не `NULL`. */
function toTenantWithMode(row: TenantRow): TenantWithJoinMode {
  return { ...toTenant(row), join_mode: tenantJoinMode(row.join_mode) };
}

/** Результат заведення: або рядок, або причина відмови. */
export type CreateTenantResult =
  { ok: true; tenant: Tenant } | { ok: false; reason: "invalid-key" | "exists" };

/** Найдовша назва проєкту — та сама межа, що в заголовку панелі. */
const MAX_TENANT_NAME = 80;

/** Усі проєкти — старший першим, із кількістю членів. */
export async function listTenants(db: D1Database): Promise<TenantWithMembers[]> {
  await ensureDefaultTenant(db);
  const result = await db
    .prepare(
      `SELECT t.id, t.key, t.name, t.status, t.join_mode,
              (SELECT COUNT(*) FROM tenant_members m WHERE m.tenant_id = t.id) AS members
         FROM tenants t
        ORDER BY t.id`,
    )
    .all<TenantRow & { members: number }>();
  return (result.results ?? []).map((row) => ({ ...toTenantWithMode(row), members: row.members }));
}

/** Проєкти, у яких людина справді є членом (головний сюди не входить). */
export async function listUserTenants(db: D1Database, userId: number): Promise<Tenant[]> {
  const result = await db
    .prepare(
      `SELECT t.id, t.key, t.name, t.status
         FROM tenants t
         JOIN tenant_members m ON m.tenant_id = t.id
        WHERE m.user_id = ?
        ORDER BY t.id`,
    )
    .bind(userId)
    .all<Tenant>();
  return result.results ?? [];
}

/** Спільнота людини разом із роллю — те, що бачить перемикач у хедері. */
export interface MyCommunity extends Tenant {
  role: TenantRole;
}

/**
 * Активні спільноти людини: власницькі першими, далі — за назвою.
 *
 * Головний проєкт сюди не входить: він простір над спільнотами (D26), і його
 * перемикач показує окремим пунктом.
 */
export async function listMyCommunities(db: D1Database, userId: number): Promise<MyCommunity[]> {
  const result = await db
    .prepare(
      `SELECT t.id, t.key, t.name, t.status, m.role
         FROM tenants t
         JOIN tenant_members m ON m.tenant_id = t.id
        WHERE m.user_id = ? AND t.status = 'active'
        ORDER BY CASE m.role WHEN 'owner' THEN 0 ELSE 1 END, t.name, t.id`,
    )
    .bind(userId)
    .all<TenantRow & { role: TenantRole }>();
  return (result.results ?? []).map((row) => ({ ...toTenant(row), role: row.role }));
}

/**
 * Заводить проєкт.
 *
 * Ключ нормалізується тим самим правилом, що й у deep link (`p_` не частина
 * ключа, а префікс адреси), тож «створив `p_shop`» і «відкрив `p_shop`»
 * означають одне й те саме. Порожня назва замінюється ключем: проєкт без назви
 * у списку панелі виглядав би як помилка.
 */
export async function createTenant(
  db: D1Database,
  rawKey: string,
  rawName: string,
  ownerId?: number,
): Promise<CreateTenantResult> {
  await ensureTables(db, ["tenants", "tenant_members"]);

  const key = tenantKeyFromStartParam(`p_${rawKey.trim().toLowerCase()}`);
  if (!key) return { ok: false, reason: "invalid-key" };

  if (await readTenantByKey(db, key)) return { ok: false, reason: "exists" };

  const name = rawName.trim().slice(0, MAX_TENANT_NAME) || key;
  await db.prepare("INSERT INTO tenants (key, name) VALUES (?, ?)").bind(key, name).run();

  const tenant = await readTenantByKey(db, key);
  if (!tenant) throw new Error(`D1: tenant "${key}" was not created.`);

  // Без власника новий проєкт ніхто не відкриє в боті: членства немає ні в кого.
  if (ownerId !== undefined) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO tenant_members (tenant_id, user_id, role) VALUES (?, ?, 'owner')`,
      )
      .bind(tenant.id, ownerId)
      .run();
  }

  // Дерево екранів: спільнота без нього відкриває порожній застосунок. Збій
  // копіювання не скасовує створення (рядок уже є), але й не мовчить: причина
  // йде в лог, а порожнє меню видно одразу.
  try {
    await seedTenantScreens(db, tenant.id, await ensureDefaultTenant(db));
  } catch (error: unknown) {
    apiLog.error("tenant screens seed failed", error);
  }

  return { ok: true, tenant: toTenant(tenant) };
}

/** Результат зміни режиму: рядок проєкту або «такого проєкту немає». */ export type SetJoinModeResult =
  { ok: true; tenant: TenantWithJoinMode } | { ok: false; reason: "not-found" };

/**
 * Перемикає режим входу проєкту.
 *
 * Пише лише цю колонку — решта проєкту лишається як була, а відповідь уже несе
 * нормалізований режим, щоб панель не тлумачила `NULL` власним правилом.
 */
export async function setTenantJoinMode(
  db: D1Database,
  id: number,
  mode: TenantJoinMode,
): Promise<SetJoinModeResult> {
  await ensureTables(db, ["tenants"]);
  const row = await readTenantById(db, id);
  if (!row) return { ok: false, reason: "not-found" };

  await db.prepare("UPDATE tenants SET join_mode = ? WHERE id = ?").bind(mode, id).run();
  return { ok: true, tenant: toTenantWithMode({ ...row, join_mode: mode }) };
}

/** Результат зміни тарифу: записано або ціль не є членом цього проєкту. */
export type SetMemberTariffResult =
  { ok: true; userId: number; tariff: TenantTariff } | { ok: false; reason: "not_a_member" };

/** Записати тариф учаснику; не-член — відмова, а не мовчазний UPDATE. */
export async function setMemberTariff(
  db: D1Database,
  tenantId: number,
  userId: number,
  tariff: TenantTariff,
): Promise<SetMemberTariffResult> {
  if (!(await isTenantMember(db, tenantId, userId))) {
    return { ok: false, reason: "not_a_member" };
  }

  await db.prepare("UPDATE users SET tariff = ? WHERE user_id = ?").bind(tariff, userId).run();
  return { ok: true, userId, tariff };
}

/** Учасник проєкту в тому вигляді, у якому його бачить власник. */
export interface TenantMember {
  user_id: number;
  role: string;
  first_name: string;
  last_name: string;
  username: string | null;
  tariff: TenantTariff;
}

/** Учасники проєкту з тарифом; власник першим, далі — за номером. */
export async function listTenantMembers(db: D1Database, tenantId: number): Promise<TenantMember[]> {
  await ensureTables(db, ["tenant_members", "users"]);
  const result = await db
    .prepare(
      `SELECT m.user_id, m.role,
              COALESCE(u.first_name, '') AS first_name,
              COALESCE(u.last_name, '') AS last_name,
              u.username,
              COALESCE(u.tariff, 'free') AS tariff
         FROM tenant_members m
         LEFT JOIN users u ON u.user_id = m.user_id
        WHERE m.tenant_id = ?
        ORDER BY CASE m.role WHEN 'owner' THEN 0 ELSE 1 END, m.user_id`,
    )
    .bind(tenantId)
    .all<{
      user_id: number;
      role: string;
      first_name: string;
      last_name: string;
      username: string | null;
      tariff: string;
    }>();
  return (result.results ?? []).map((row) => ({
    user_id: Number(row.user_id),
    role: row.role,
    first_name: row.first_name,
    last_name: row.last_name,
    username: row.username ?? null,
    tariff: row.tariff === "pro" ? "pro" : "free",
  }));
}

/** Результат виходу: прибрано або причина відмови. */
export type LeaveTenantResult =
  { ok: true } | { ok: false; reason: "not_a_member" | "owner_cannot_leave" };

/**
 * Вихід із проєкту — людиною самою.
 *
 * Власник вийти не може: проєкт лишився б без того, хто ним керує (передавання
 * власності — окрема робота, а тихо осиротілий проєкт — ні). Вибір людини в
 * боті скидається на головний проєкт лише тоді, коли він вказував на цей.
 */
export async function leaveTenant(
  db: D1Database,
  tenantId: number,
  userId: number,
  mainTenantId: number,
): Promise<LeaveTenantResult> {
  return dropMembership(db, tenantId, userId, mainTenantId, "owner_cannot_leave");
}

/** Результат відкликання: прибрано або причина відмови. */
export type RemoveMemberResult =
  { ok: true; userId: number } | { ok: false; reason: "not_a_member" | "owner_cannot_remove" };

/** Відкликання членства власником; власника проєкту прибрати не можна. */
export async function removeTenantMemberByOwner(
  db: D1Database,
  tenantId: number,
  userId: number,
  mainTenantId: number,
): Promise<RemoveMemberResult> {
  const result = await dropMembership(db, tenantId, userId, mainTenantId, "owner_cannot_remove");
  return result.ok ? { ok: true, userId } : result;
}

/** Спільний крок обох дій: роль → `DELETE` → скидання вибору в боті. */
async function dropMembership<R extends string>(
  db: D1Database,
  tenantId: number,
  userId: number,
  mainTenantId: number,
  ownerReason: R,
): Promise<{ ok: true } | { ok: false; reason: "not_a_member" | R }> {
  const role = await readTenantMemberRole(db, tenantId, userId);
  if (!role) return { ok: false, reason: "not_a_member" };
  if (role === "owner") return { ok: false, reason: ownerReason };

  await removeTenantMember(db, tenantId, userId);
  await ensureTables(db, ["users"]);
  await db
    .prepare("UPDATE users SET tenant_id = ? WHERE user_id = ? AND tenant_id = ?")
    .bind(mainTenantId, userId, tenantId)
    .run();
  return { ok: true };
}

/** Результат передавання власності: новий власник або причина відмови. */
export type TransferOwnerResult =
  | { ok: true; from: number; to: number }
  | {
      ok: false;
      reason: "not_a_member" | "target_not_a_member" | "target_is_owner" | "same_user";
    };

/**
 * Передати власність учаснику того самого проєкту.
 *
 * Джерело ролі — `tenant_members` (D42), тож перевіряємо обидва рядки й міняємо
 * їх одним запитом: окремі `UPDATE` лишали б вікно, у якому власників двоє або
 * жодного. Членства ніхто не втрачає — обидва рядки лишаються на місці.
 */
export async function transferOwner(
  db: D1Database,
  tenantId: number,
  fromUserId: number,
  toUserId: number,
): Promise<TransferOwnerResult> {
  if (fromUserId === toUserId) return { ok: false, reason: "same_user" };

  const fromRole = await readTenantMemberRole(db, tenantId, fromUserId);
  if (fromRole !== "owner") return { ok: false, reason: "not_a_member" };

  const toRole = await readTenantMemberRole(db, tenantId, toUserId);
  if (!toRole) return { ok: false, reason: "target_not_a_member" };
  if (toRole === "owner") return { ok: false, reason: "target_is_owner" };

  const moved = await transferTenantOwner(db, tenantId, fromUserId, toUserId);
  // Рядки зникли між перевіркою і записом — це гонка, а не успіх.
  if (!moved) return { ok: false, reason: "target_not_a_member" };
  return { ok: true, from: fromUserId, to: toUserId };
}
