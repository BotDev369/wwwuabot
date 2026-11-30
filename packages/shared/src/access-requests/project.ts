/**
 * Прохання вступити в проєкт — та сама дія, що й кнопка на платформі.
 *
 * Одна таблиця `access_requests` і одне правило дедуплікації для чату й Mini
 * App: пара `(user_id, tenant_id)` — ключ прохання. Окремий модуль, а не
 * `index`: типи й текст потрібні оболонкам, а SQL — лише воркерам.
 * @module @wwwuabot/shared/access-requests/project
 */

import { ensureTables } from "../database/ensure-tables";

/** Що сталося з проханням: створене вперше чи вже лежало. */
export interface ProjectRequestResult {
  created: boolean;
  /** Номер наявного прохання; `null` — його щойно створили. */
  id: number | null;
}

/** Створити прохання вступити в проєкт; повтор віддає наявне. */
export async function requestProjectAccess(
  db: D1Database,
  userId: number,
  tenantId: number,
): Promise<ProjectRequestResult> {
  await ensureTables(db, ["access_requests"]);

  const existing = await db
    .prepare("SELECT id FROM access_requests WHERE user_id = ? AND tenant_id = ? LIMIT 1")
    .bind(userId, tenantId)
    .first<{ id: number }>();
  if (existing) return { created: false, id: existing.id };

  await db
    .prepare("INSERT INTO access_requests (user_id, text, tenant_id) VALUES (?, '', ?)")
    .bind(userId, tenantId)
    .run();
  return { created: true, id: null };
}
