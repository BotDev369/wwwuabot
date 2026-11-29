/**
 * Адмінська сторона журналу дій: зведення, список людей і подій, прибирання
 * (`docs/EVENTS.md`). Запис живе окремо — це інша сторона тієї самої таблиці,
 * і тримати їх в одному файлі означало б міняти одне, читаючи інше.
 *
 * @module api-dev/src/services/user-events-admin.service
 */

import {
  resolveEventRange,
  type EventList,
  type EventRange,
  type EventSurface,
  type EventSummary,
  type EventUserSummary,
  type UserEvent,
} from "@wwwuabot/shared/events";
import { ensureTables } from "@wwwuabot/shared/database/ensure-tables";
import type { Env } from "../shared/types";
import { tenantClause, type TenantScope } from "./events-tenant";

/**
 * Скільки людей показує зведення: більше — вже не «огляд», а список.
 * Число всього лишається в `usersTotal`, щоб «людей» на екрані не брехало.
 */
const SUMMARY_USERS_LIMIT = 200;

/** Що прибрати: кожна задана ознака звужує вибір, незадані не беруть участі. */
export interface EventCleanupFilter {
  userId?: number | null;
  from?: string | null;
  to?: string | null;
  surface?: EventSurface | null;
  kind?: UserEvent["kind"] | null;
}

/**
 * `WHERE` із заданих ознак; порожній — це «всі рядки», і його дозволяє
 * лише явне `all` у контролері, а не забутий фільтр.
 */
function cleanupWhere(
  filter: EventCleanupFilter,
  scope: TenantScope | null,
): {
  sql: string;
  values: (string | number)[];
} {
  const clauses: string[] = [];
  const values: (string | number)[] = [];

  const tenant = tenantClause("user_events", scope);
  if (tenant.sql) {
    clauses.push(tenant.sql);
    values.push(...tenant.values);
  }

  if (filter.userId) {
    clauses.push("user_id = ?");
    values.push(filter.userId);
  }
  if (filter.surface) {
    clauses.push("surface = ?");
    values.push(filter.surface);
  }
  if (filter.kind) {
    clauses.push("kind = ?");
    values.push(filter.kind);
  }
  if (filter.from || filter.to) {
    const range = resolveEventRange({ from: filter.from, to: filter.to });
    clauses.push("created_at BETWEEN ? AND ?");
    values.push(range.from, range.to);
  }

  return { sql: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "", values };
}

/**
 * Прибирання журналу: `dryRun` лише рахує, що підпадає під ознаки — людина
 * бачить кількість до того, як щось зникне.
 */
export async function cleanupEvents(
  env: Env,
  filter: EventCleanupFilter,
  dryRun: boolean,
  scope: TenantScope | null = null,
): Promise<number> {
  await ensureTables(env.DB, ["user_events"]);
  const where = cleanupWhere(filter, scope);
  const from = where.sql ? `FROM user_events ${where.sql}` : "FROM user_events";

  if (dryRun) {
    const row = await env.DB.prepare(`SELECT COUNT(*) AS total ${from}`)
      .bind(...where.values)
      .first<{ total: number }>();
    return row?.total ?? 0;
  }

  const result = await env.DB.prepare(`DELETE ${from}`)
    .bind(...where.values)
    .run();
  return result.meta?.changes ?? 0;
}

interface SummaryRow {
  user_id: number;
  count: number;
  last_at: string;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
}

/** Рядок вікна журналу: одна подія з іменем людини, без агрегатів SQL. */
interface SummaryEventRow {
  user_id: number;
  surface: EventSurface;
  created_at: string;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
}

/** Згортка по одній людині під час проходу. */
interface TallyRow {
  userId: number;
  count: number;
  lastAt: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
}

/**
 * Зведення за діапазон: один прохід і згортка в пам'яті.
 *
 * Раніше це були три запити по тому самому діапазону (`COUNT(*)`,
 * `GROUP BY surface`, `GROUP BY user_id` з `JOIN`) — кожен сканував добу
 * заново, тож екран «Аналітика» коштував найдорожче з усіх (`docs/EVENTS.md`).
 */
export async function readEventSummary(
  env: Env,
  range: EventRange,
  scope: TenantScope | null = null,
): Promise<EventSummary> {
  await ensureTables(env.DB, ["user_events"]);

  const tenant = tenantClause("e", scope);
  const rows = await env.DB.prepare(
    `SELECT e.user_id AS user_id, e.surface AS surface, e.created_at AS created_at,
            u.first_name AS first_name, u.last_name AS last_name, u.username AS username
       FROM user_events e
       LEFT JOIN users u ON u.user_id = e.user_id
      WHERE e.created_at BETWEEN ? AND ?${tenant.sql ? ` AND ${tenant.sql}` : ""}`,
  )
    .bind(range.from, range.to, ...tenant.values)
    .all<SummaryEventRow>();

  const bySurface: Record<EventSurface, number> = { bot: 0, platform: 0 };
  const byUser = new Map<number, TallyRow>();
  let total = 0;

  for (const row of rows.results ?? []) {
    total += 1;
    if (row.surface === "bot" || row.surface === "platform") bySurface[row.surface] += 1;
    const one = byUser.get(row.user_id);
    if (!one) {
      byUser.set(row.user_id, {
        userId: row.user_id,
        count: 1,
        lastAt: row.created_at,
        firstName: row.first_name,
        lastName: row.last_name,
        username: row.username,
      });
      continue;
    }
    one.count += 1;
    if (row.created_at > one.lastAt) one.lastAt = row.created_at;
  }

  const users = [...byUser.values()]
    .sort(
      (a, b) =>
        b.count - a.count ||
        (a.lastAt === b.lastAt ? a.userId - b.userId : a.lastAt < b.lastAt ? 1 : -1),
    )
    .slice(0, SUMMARY_USERS_LIMIT);

  return { ...range, total, bySurface, usersTotal: byUser.size, users };
}

/**
 * Люди, які вже є в журналі — для вибору в адмінці: номер ніхто не тримає в
 * голові, а список мусить бути з того самого журналу, а не з усіх `users`.
 *
 * `search` шукає за іменем, хендлом і номером: людина може знати будь-що з них.
 */
export async function readEventUsers(
  env: Env,
  search: string,
  limit = 50,
  scope: TenantScope | null = null,
): Promise<EventUserSummary[]> {
  await ensureTables(env.DB, ["user_events"]);

  const term = search.trim();
  const like = `%${term}%`;
  const tenant = tenantClause("e", scope);
  const parts: string[] = [];
  if (term) {
    parts.push(
      "(CAST(e.user_id AS TEXT) LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ? OR u.username LIKE ?)",
    );
  }
  if (tenant.sql) parts.push(tenant.sql);
  const where = parts.length > 0 ? `WHERE ${parts.join(" AND ")}` : "";
  const values: (string | number)[] = [...(term ? [like, like, like, like] : []), ...tenant.values];

  const rows = await env.DB.prepare(
    `SELECT e.user_id AS user_id, COUNT(*) AS count, MAX(e.created_at) AS last_at,
            u.first_name AS first_name, u.last_name AS last_name, u.username AS username
       FROM user_events e
       LEFT JOIN users u ON u.user_id = e.user_id
       ${where}
      GROUP BY e.user_id
      ORDER BY last_at DESC
      LIMIT ?`,
  )
    .bind(...values, limit)
    .all<SummaryRow>();

  return (rows.results ?? []).map((row) => ({
    userId: row.user_id,
    firstName: row.first_name,
    lastName: row.last_name,
    username: row.username,
    count: row.count,
    lastAt: row.last_at,
  }));
}

interface EventRow {
  id: number;
  user_id: number;
  tenant_id: number | null;
  surface: EventSurface;
  kind: UserEvent["kind"];
  action: string;
  details: string | null;
  node: string | null;
  status: UserEvent["status"];
  created_at: string;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
}

/** Список подій — усіх або однієї людини, найновіші першими. */
export async function readEvents(
  env: Env,
  range: EventRange,
  options: {
    userId?: number | null;
    limit: number;
    offset: number;
    tenant?: TenantScope | null;
  },
): Promise<EventList> {
  await ensureTables(env.DB, ["user_events"]);

  const byUser = options.userId !== undefined && options.userId !== null;
  const tenant = tenantClause("e", options.tenant ?? null);
  const where = `WHERE e.created_at BETWEEN ? AND ?${byUser ? " AND e.user_id = ?" : ""}${
    tenant.sql ? ` AND ${tenant.sql}` : ""
  }`;
  const values: (string | number)[] = [
    ...(byUser ? [range.from, range.to, options.userId as number] : [range.from, range.to]),
    ...tenant.values,
  ];

  const countWhere = `WHERE e.created_at BETWEEN ? AND ?${byUser ? " AND e.user_id = ?" : ""}${
    tenant.sql ? ` AND ${tenant.sql}` : ""
  }`;
  const totalRow = await env.DB.prepare(`SELECT COUNT(*) AS total FROM user_events e ${countWhere}`)
    .bind(...values)
    .first<{ total: number }>();

  const rows = await env.DB.prepare(
    `SELECT e.id AS id, e.user_id AS user_id, e.tenant_id AS tenant_id,
            e.surface AS surface, e.kind AS kind,
            e.action AS action, e.details AS details, e.node AS node, e.status AS status,
            e.created_at AS created_at,
            u.first_name AS first_name, u.last_name AS last_name, u.username AS username
       FROM user_events e
       LEFT JOIN users u ON u.user_id = e.user_id
       ${where}
      ORDER BY e.created_at DESC, e.id DESC
      LIMIT ? OFFSET ?`,
  )
    .bind(...values, options.limit, options.offset)
    .all<EventRow>();

  return {
    ...range,
    total: totalRow?.total ?? 0,
    items: (rows.results ?? []).map((row) => ({
      id: row.id,
      userId: row.user_id,
      tenantId: row.tenant_id,
      surface: row.surface,
      kind: row.kind,
      action: row.action,
      details: row.details,
      node: row.node,
      status: row.status,
      createdAt: row.created_at,
      firstName: row.first_name,
      lastName: row.last_name,
      username: row.username,
    })),
  };
}
