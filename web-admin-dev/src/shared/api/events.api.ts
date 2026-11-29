/**
 * Журнал дій з адмінки.
 *
 * Ті самі `/api/admin/*`-шляхи, що й у решти панелі: cookie-сесію додає
 * спільний `apiFetch`, а адмін-гейт стоїть у `api-dev` до контролера.
 *
 * @module web-admin-dev/src/shared/api/events.api
 */

import type {
  EventKind,
  EventList,
  EventMatrix,
  EventPlaces,
  EventProjects,
  EventSurface,
  EventSummary,
  EventUserSummary,
} from "@wwwuabot/shared/events";
import { apiFetch } from "./client";

/** Тіло прибирання: ознаки плюс `all` (єдина згода на «стерти все»). */
export interface EventCleanupRequest {
  all?: boolean;
  dryRun?: boolean;
  /** Проєкт вибірки: те саме звуження, що й на екрані. */
  tenant?: string;
  userId?: number;
  from?: string;
  to?: string;
  surface?: EventSurface;
  kind?: EventKind;
}

/** Динаміка журналу за діапазон: місця по днях, а не одне число. */
export function fetchEventMatrix(
  range: { from: string; to: string },
  tenant?: string | null,
): Promise<EventMatrix> {
  return apiFetch<EventMatrix>(`/api/admin/events/matrix?${rangeQuery(range, tenant)}`);
}

/**
 * Діапазон разом із проєктом: `tenant` звужує, `null` — усі проєкти.
 *
 * Порожній параметр не додається: старий запит без нього лишається тим самим.
 */
function rangeQuery(range: { from: string; to: string }, tenant?: string | null): string {
  const query = `from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
  return tenant ? `${query}&tenant=${encodeURIComponent(tenant)}` : query;
}

export function fetchEventSummary(
  range: { from: string; to: string },
  tenant?: string | null,
): Promise<EventSummary> {
  return apiFetch<EventSummary>(`/api/admin/events/summary?${rangeQuery(range, tenant)}`);
}

/** Активність проєктів за діапазон: з цього списку складається селект. */
export function fetchEventProjects(range: { from: string; to: string }): Promise<EventProjects> {
  return apiFetch<EventProjects>(`/api/admin/events/projects?${rangeQuery(range)}`);
}

/** Люди проєкту й останнє місце кожного — «зараз тут» чи «спинився». */
export function fetchEventPlaces(
  range: { from: string; to: string },
  tenant: string,
): Promise<EventPlaces> {
  return apiFetch<EventPlaces>(`/api/admin/events/places?${rangeQuery(range, tenant)}`);
}

export function fetchEvents(params: {
  from: string;
  to: string;
  userId?: number | null;
  limit?: number;
  offset?: number;
  tenant?: string | null;
}): Promise<EventList> {
  const query = new URLSearchParams({
    from: params.from,
    to: params.to,
    limit: String(params.limit ?? 100),
    offset: String(params.offset ?? 0),
  });
  if (params.userId !== undefined && params.userId !== null) {
    query.set("userId", String(params.userId));
  }
  if (params.tenant) query.set("tenant", params.tenant);
  return apiFetch<EventList>(`/api/admin/events?${query.toString()}`);
}

/** Люди з журналу — джерело списку у виборі користувача для прибирання. */
export function fetchEventUsers(
  search: string,
  tenant?: string | null,
  range?: { from: string; to: string } | null,
): Promise<EventUserSummary[]> {
  const query = new URLSearchParams({ limit: "50" });
  if (search.trim()) query.set("search", search.trim());
  if (tenant) query.set("tenant", tenant);
  if (range) {
    query.set("from", range.from);
    query.set("to", range.to);
  }
  return apiFetch<EventUserSummary[]>(`/api/admin/events/users?${query.toString()}`);
}

/**
 * Прибирання журналу: `dryRun` повертає `matched`, інакше — `deleted`.
 * Обидва — у тій самій відповіді, бо це той самий відбір, лише без запису.
 */
export function cleanupEvents(
  body: EventCleanupRequest,
): Promise<{ matched?: number; deleted?: number }> {
  return apiFetch(`/api/admin/events/delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
