/**
 * Дерево екранів нової спільноти (`docs/COMMUNITIES.md`). `/api/screens` читає
 * рядки з `tenant_id`, тож спільнота без них відкриває порожній застосунок — не
 * «інший вигляд», а нічого. Тому нова спільнота отримує копію дерева головної, і
 * лише в порожню: повторний виклик не перезаписує те, що власник налаштував.
 *
 * @module api-dev/src/services/screens-seed
 */

import { ensureTables } from "@wwwuabot/shared/database/ensure-tables";

/** Колонки, які переїжджають у нову спільноту: слова й порядок, без `id`. */
const COLUMNS = `key, parent_key, title, icon, sort_order, in_menu, is_active,
        page_data, search_terms`;

/** Скільки рядків скопійовано; `0` — спільнота вже має дерево або це головна. */
export async function seedTenantScreens(
  db: D1Database,
  tenantId: number,
  sourceTenantId: number,
): Promise<number> {
  if (tenantId === sourceTenantId) return 0;
  await ensureTables(db, ["platform_screens"]);

  const existing = await db
    .prepare("SELECT COUNT(*) AS total FROM platform_screens WHERE tenant_id = ?")
    .bind(tenantId)
    .first<{ total: number }>();
  if (Number(existing?.total ?? 0) > 0) return 0;

  const result = await db
    .prepare(
      `INSERT INTO platform_screens (tenant_id, ${COLUMNS})
       SELECT ?, ${COLUMNS} FROM platform_screens WHERE tenant_id = ?`,
    )
    .bind(tenantId, sourceTenantId)
    .run();
  return result.meta?.changes ?? 0;
}
