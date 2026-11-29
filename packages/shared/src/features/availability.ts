/**
 * Перемикачі фіч: **рядок вимикає, його відсутність — увімкнено**.
 *
 * Типове «так» живе в правилі читання, а не в сіді: інакше забутий сід тихо
 * вимикав би платформу. Тому в `tenant_features` лежать лише винятки.
 *
 * @module @wwwuabot/shared/features
 */

import { ensureTables } from "../database/ensure-tables";

/** Вимкнені фічі проєкту; порожня множина — усе ввімкнено. */
export async function readDisabledFeatures(
  db: D1Database,
  tenantId: number,
): Promise<ReadonlySet<string>> {
  await ensureTables(db, ["tenant_features"]);
  const rows = await db
    .prepare("SELECT feature_key FROM tenant_features WHERE tenant_id = ? AND enabled = 0")
    .bind(tenantId)
    .all<{ feature_key: string }>();
  return new Set((rows.results ?? []).map((row) => row.feature_key));
}

/** Чи бачить проєкт фічу; рядка немає — бачить. */
export async function isFeatureEnabled(
  db: D1Database,
  tenantId: number,
  featureKey: string,
): Promise<boolean> {
  await ensureTables(db, ["tenant_features"]);
  const row = await db
    .prepare("SELECT enabled FROM tenant_features WHERE tenant_id = ? AND feature_key = ? LIMIT 1")
    .bind(tenantId, featureKey)
    .first<{ enabled: number }>();
  return !row || row.enabled !== 0;
}
