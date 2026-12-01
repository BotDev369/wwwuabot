/**
 * Вхід у проєкт: `entry` каже, що це за проєкт і чи я в ньому; `join` робить
 * дію за режимом (`docs/ENTRY_MODES.md`).
 *
 * @module web-platform-dev/src/shared/api/tenant-entry.api
 */

import { apiFetch, apiFetchRaw } from "./client";

/** Режим входу так, як його бачить клієнт. */
export type TenantJoinMode = "request" | "open";

/** Стан входу: проєкт за посиланням, чи людина в ньому і чи вона його власник (D42). */
export interface TenantEntry {
  tenant: { id: number; key: string; name: string };
  mode: TenantJoinMode;
  member: boolean;
  owner: boolean;
}

interface JoinResponse {
  ok: boolean;
  status: "member" | "requested";
}

/** `null` — проєкту за посиланням немає (закритий або неіснуючий). */
export async function fetchTenantEntry(): Promise<TenantEntry | null> {
  const response = await apiFetchRaw("/api/user/tenant/entry");
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as TenantEntry;
}

/** `member` — уже в проєкті, `requested` — прохання лягло. */
export async function joinTenant(): Promise<"member" | "requested"> {
  const data = await apiFetch<JoinResponse>("/api/user/tenant/join", { method: "POST" });
  return data.status === "member" ? "member" : "requested";
}
