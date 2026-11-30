/**
 * Проєкти для селекта панелі.
 *
 *`/api/admin/tenants` віддає всі проєкти з кількістю членів; селект показує
 * лише активні, бо в архівний контент писати нікуди.
 *
 * @module web-admin-dev/src/shared/api/tenants.api
 */

import { apiFetch } from "./client";

import type { TenantJoinMode } from "@wwwuabot/shared/tenants";

/** Проєкт у відповіді адмін-API. */
export interface AdminTenant {
  id: number;
  key: string;
  name: string;
  status: string;
  members?: number;
  join_mode?: TenantJoinMode;
}

/** Усі проєкти — старший першим. */
export async function listAdminTenants(): Promise<AdminTenant[]> {
  const res = await apiFetch<{ tenants: AdminTenant[] }>("/api/admin/tenants");
  return res.tenants ?? [];
}

/** Активні проєкти: з них складається селект. */
export async function listActiveTenants(): Promise<AdminTenant[]> {
  const tenants = await listAdminTenants();
  return tenants.filter((tenant) => tenant.status === "active");
}

/**
 * Режим входу одного проєкту: `request` — за проханням, `open` — вступ зразу.
 *
 * Зворотна дія рівня проєкту: пише лише колонку режиму й повертає рядок.
 */
export async function updateTenantJoinMode(
  id: number,
  join_mode: TenantJoinMode,
): Promise<AdminTenant> {
  const res = await apiFetch<{ tenant: AdminTenant }>("/api/admin/tenants", {
    method: "PATCH",
    body: JSON.stringify({ id, join_mode }),
  });
  return res.tenant;
}
