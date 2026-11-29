/**
 * Перемикачі фіч проєкту для панелі: читання й одна зміна.
 *
 * @module web-admin-dev/src/shared/api/features.api
 */

import { apiFetch } from "./client";

/** Фіча очима панелі: ключ, людська назва й поточний стан. */
export interface FeatureState {
  key: string;
  title: string;
  enabled: boolean;
}

function withTenant(path: string, tenant: string): string {
  return `${path}?tenant=${encodeURIComponent(tenant)}`;
}

/** Стан усіх фіч вибраного проєкту. */
export async function listTenantFeatures(tenant: string): Promise<FeatureState[]> {
  const res = await apiFetch<{ features: FeatureState[] }>(
    withTenant("/api/admin/features", tenant),
  );
  return res.features ?? [];
}

/** Увімкнути або вимкнути фічу проєкту. */
export async function updateTenantFeature(
  tenant: string,
  feature: string,
  enabled: boolean,
): Promise<void> {
  await apiFetch(withTenant("/api/admin/features", tenant), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ feature, enabled }),
  });
}
