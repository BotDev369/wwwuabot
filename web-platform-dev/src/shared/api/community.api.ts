/**
 * Клієнт головної спільноти й фіч власника (P2–P3): лише транспорт, дозвіл
 * вирішує сервер. `403` несе окремий тип, щоб екран показав «керує власник» як
 * стан (`docs/COMMUNITIES.md`).
 *
 * @module web-platform-dev/src/shared/api/community.api
 */

import { apiFetchRaw } from "./client";
import { TenantOwnerRequiredError } from "./tenant-project.api";

/** Оголошення власника: заголовок і текст, порожні поля на екран не йдуть. */
export interface CommunityAnnouncement {
  title: string;
  body: string;
  updatedAt: string | null;
}

/** Стан головної для цієї людини: член — бачить, гість — ні. */
export interface CommunityHome {
  member: boolean;
  owner: boolean;
  tenant: { key: string; name: string } | null;
  announcement: CommunityAnnouncement | null;
  limits: { title: number; body: number };
}

/** Одна фіча з переліку власника: підпис екрана й поточний стан. */
export interface OwnerFeature {
  key: string;
  title: string;
  enabled: boolean;
}

/** Стеля полів, коли сервер її ще не назвав (перший кадр, збій читання). */
const LIMITS = { title: 90, body: 4000 };

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => ({}));
}

function errorOf(body: unknown): string {
  const error = (body as { error?: unknown }).error;
  return typeof error === "string" ? error : "";
}

/** Головна спільноти; гість дістає `member: false` і жодного тексту. */
export async function fetchCommunityHome(): Promise<CommunityHome> {
  const response = await apiFetchRaw("/api/user/community");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = (await readJson(response)) as Partial<CommunityHome>;
  return {
    member: body.member === true,
    owner: body.owner === true,
    tenant: body.tenant ?? null,
    announcement: body.announcement ?? null,
    limits: body.limits ?? LIMITS,
  };
}

/** Записати оголошення; `403` — не власник спільноти. */
export async function saveCommunityAnnouncement(
  title: string,
  body: string,
): Promise<CommunityAnnouncement> {
  const response = await apiFetchRaw("/api/user/community/announcement", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, body }),
  });
  if (response.status === 403) throw new TenantOwnerRequiredError();
  const parsed = await readJson(response);
  if (!response.ok) throw new Error(errorOf(parsed) || `HTTP ${response.status}`);
  const announcement = (parsed as { announcement?: CommunityAnnouncement }).announcement;
  if (!announcement) throw new Error("announcement_missing");
  return announcement;
}

/** Фічі, які перемикає власник; `403` — не власник. */
export async function fetchOwnerFeatures(): Promise<OwnerFeature[]> {
  const response = await apiFetchRaw("/api/user/community/features");
  if (response.status === 403) throw new TenantOwnerRequiredError();
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = (await readJson(response)) as { features?: OwnerFeature[] };
  return body.features ?? [];
}

/** Увімкнути або вимкнути фічу; закріплена за платформою — `403`. */
export async function setOwnerFeature(feature: string, enabled: boolean): Promise<void> {
  const response = await apiFetchRaw("/api/user/community/features", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ feature, enabled }),
  });
  if (response.ok) return;
  if (response.status === 403) throw new TenantOwnerRequiredError();
  const body = await readJson(response);
  throw new Error(errorOf(body) || `HTTP ${response.status}`);
}
