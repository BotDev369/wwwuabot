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

/**
 * Перемкнути фічу проєкту: увімкнення прибирає виняток, вимкнення — заводить.
 *
 * Саме `DELETE`, а не `enabled = 1`: типове «так» живе у відсутності рядка, і
 * другий спосіб сказати те саме зробив би читання двозначним.
 */
export async function setFeatureEnabled(
  db: D1Database,
  tenantId: number,
  featureKey: string,
  enabled: boolean,
): Promise<void> {
  await ensureTables(db, ["tenant_features"]);
  if (enabled) {
    await db
      .prepare("DELETE FROM tenant_features WHERE tenant_id = ? AND feature_key = ?")
      .bind(tenantId, featureKey)
      .run();
    return;
  }
  await db
    .prepare(
      `INSERT INTO tenant_features (tenant_id, feature_key, enabled) VALUES (?, ?, 0)
       ON CONFLICT(tenant_id, feature_key) DO UPDATE SET enabled = 0, updated_at = datetime('now')`,
    )
    .bind(tenantId, featureKey)
    .run();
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
