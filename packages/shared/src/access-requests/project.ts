/**
 * Прохання вступити в проєкт — та сама дія, що й кнопка на платформі.
 *
 * Одна таблиця `access_requests` і одне правило дедуплікації для чату й Mini
 * App: пара `(user_id, tenant_id)` — ключ прохання. Окремий модуль, а не
 * `index`: типи й текст потрібні оболонкам, а SQL — лише воркерам.
 * @module @wwwuabot/shared/access-requests/project
 */

import { ensureTables } from "../database/ensure-tables";
import type { AccessRequestStatus } from "./index";

/** Що сталося з проханням: створене вперше чи вже лежало. */
export interface ProjectRequestResult {
  /** `true` — рядок щойно створено або повернуто з відмови в чергу. */
  created: boolean;
  /** Номер наявного прохання; `null` — його щойно створили. */
  id: number | null;
}

/**
 * Створити прохання вступити в проєкт; повтор віддає наявне.
 *
 * Відхилене прохання можна попросити ще раз — це обіцяє текст відмови, тож
 * рядок не плодиться, а повертається в чергу (`pending`, без дати рішення):
 * історія відмови лишається в тому самому рядку до нового рішення.
 */
export async function requestProjectAccess(
  db: D1Database,
  userId: number,
  tenantId: number,
): Promise<ProjectRequestResult> {
  await ensureTables(db, ["access_requests"]);

  const existing = await db
    .prepare(
      `SELECT id, COALESCE(status, 'pending') AS status
         FROM access_requests WHERE user_id = ? AND tenant_id = ? LIMIT 1`,
    )
    .bind(userId, tenantId)
    .first<{ id: number; status: AccessRequestStatus }>();

  if (existing) {
    if (existing.status !== "rejected") return { created: false, id: existing.id };
    await db
      .prepare("UPDATE access_requests SET status = 'pending', decided_at = NULL WHERE id = ?")
      .bind(existing.id)
      .run();
    return { created: true, id: existing.id };
  }

  await db
    .prepare("INSERT INTO access_requests (user_id, text, tenant_id) VALUES (?, '', ?)")
    .bind(userId, tenantId)
    .run();
  return { created: true, id: null };
}

/** Чи вдалося зафіксувати рішення: друге рішення по тому самому проханню — ні. */
export type DecisionClaim = { ok: true } | { ok: false; reason: "not_found" | "already_decided" };

/**
 * Записати рішення **одним умовним UPDATE** — і лише якщо прохання ще в черзі.
 *
 * Умова `COALESCE(status, 'pending')` важлива для живої бази: колонка додана
 * пізніше, тож у старих рядків там `NULL`, а не `'pending'`. Через це ж
 * подвійний клік адміна не створює другого членства: право на дію забирає той,
 * хто перший перевів рядок із `pending`, а решта отримує `already_decided`.
 *
 * Успішне рішення пише ще й **незмінний рядок в `access_request_decisions`**:
 * `access_requests` тримає лише поточний стан, а повторне прохання скидає його
 * в `pending` — без окремого сліду відмова зникла б із бази й з панелі.
 */
export async function claimAccessRequestDecision(
  db: D1Database,
  id: number,
  status: Exclude<AccessRequestStatus, "pending">,
  decidedBy: number | null = null,
): Promise<DecisionClaim> {
  await ensureTables(db, ["access_requests", "access_request_decisions"]);

  // Час беремо один на обидва записи: інакше слід і поточний стан розійшлися б
  // на секунду й панель показувала б два різні «коли».
  const decidedAt = new Date().toISOString().slice(0, 19).replace("T", " ");
  const result = await db
    .prepare(
      `UPDATE access_requests SET status = ?, decided_at = ?
        WHERE id = ? AND COALESCE(status, 'pending') = 'pending'`,
    )
    .bind(status, decidedAt, id)
    .run();
  if ((result.meta?.changes ?? 0) === 0) {
    const exists = await db
      .prepare("SELECT id FROM access_requests WHERE id = ?")
      .bind(id)
      .first<{ id: number }>();
    return { ok: false, reason: exists ? "already_decided" : "not_found" };
  }

  // Слід — окремим рядком на кожне рішення, без UPDATE і DELETE: історія не
  // перетирається ні повторною дією, ні повторним проханням.
  await db
    .prepare(
      `INSERT INTO access_request_decisions
         (request_id, user_id, tenant_id, status, decided_at, decided_by)
       SELECT id, user_id, tenant_id, ?, ?, ? FROM access_requests WHERE id = ?`,
    )
    .bind(status, decidedAt, decidedBy, id)
    .run();
  return { ok: true };
}
