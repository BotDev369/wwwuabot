/**
 * Проєкт і тариф його учасників — клієнт до `api-dev` (`docs/ENTRY_MODES.md`).
 *
 * Дозвіл вирішує сервер: тут лише транспорт і один тип помилки, щоб екран міг
 * показати `403` як стан «ви не власник», а не як збій застосунку.
 *
 * @module web-platform-dev/src/shared/api/tenant-project.api
 */

import { apiFetchRaw } from "./client";

/** Тариф учасника — та сама колонка `users.tariff`, що й на сервері. */
export type TenantTariff = "free" | "pro";

/** Учасник проєкту з тарифом. */
export interface TenantMember {
  user_id: number;
  role: string;
  first_name: string;
  last_name: string;
  username: string | null;
  tariff: TenantTariff;
}

/** Відмова сервера на дію з членством: код — це стан, який показує екран. */
export class TenantMembershipError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "TenantMembershipError";
  }
}

/** `403 tenant_owner_required` — очікувана відмова, а не поломка. */
export class TenantOwnerRequiredError extends Error {
  constructor() {
    super("tenant_owner_required");
    this.name = "TenantOwnerRequiredError";
  }
}

/** Відповідь сервера на зміну тарифу. */
export interface TariffUpdate {
  user_id: number;
  tariff: TenantTariff;
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => ({}));
}

function errorOf(body: unknown): string {
  const error = (body as { error?: unknown }).error;
  return typeof error === "string" ? error : "";
}

/** Учасники проєкту з тарифами; `403` — не власник. */
export async function fetchTenantMembers(): Promise<TenantMember[]> {
  const response = await apiFetchRaw("/api/user/tenant/members");
  if (response.status === 403) throw new TenantOwnerRequiredError();
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = (await readJson(response)) as { members?: TenantMember[] };
  return body.members ?? [];
}

/** Записати тариф учаснику; `403` — не власник. */
export async function setMemberTariff(userId: number, tariff: TenantTariff): Promise<TariffUpdate> {
  const response = await apiFetchRaw("/api/user/tenant/tariff", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId, tariff }),
  });
  if (response.status === 403) throw new TenantOwnerRequiredError();
  const body = await readJson(response);
  if (!response.ok) {
    const error = errorOf(body);
    throw new Error(error || `HTTP ${response.status}`);
  }
  return body as TariffUpdate;
}

async function mutate(path: string, userId?: number): Promise<void> {
  const response = await apiFetchRaw(path, {
    method: "DELETE",
    ...(userId === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ user_id: userId }),
        }),
  });
  if (response.ok) return;
  const body = await readJson(response);
  throw new TenantMembershipError(errorOf(body) || `HTTP ${response.status}`);
}

/** Вийти з проєкту, у якому я член; власник і головний проєкт — відмова. */
export function leaveTenant(): Promise<void> {
  return mutate("/api/user/tenant/leave");
}

/** Відкликати членство (лише власник проєкту). */
export function removeTenantMember(userId: number): Promise<void> {
  return mutate("/api/user/tenant/members", userId);
}

/**
 * Передати власність учаснику (лише чинний власник).
 *
 * `body` несе ціль, тому не `mutate`: та шле `DELETE`, а передавання — `PUT`,
 * бо нічого не створює й не видаляє, а міняє ролі.
 */
export async function transferTenantOwnership(userId: number): Promise<void> {
  const response = await apiFetchRaw("/api/user/tenant/owner", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId }),
  });
  if (response.ok) return;
  const body = await readJson(response);
  throw new TenantMembershipError(errorOf(body) || `HTTP ${response.status}`);
}
