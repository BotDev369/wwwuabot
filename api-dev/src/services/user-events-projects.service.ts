/**
 * Зрізи журналу про проєкти: активність кожного й останнє місце людини — «де
 * зараз чи спинились» і «хто відвідував». Окремий сервіс, бо SQL інший.
 *
 * @module api-dev/src/services/user-events-projects.service
 */

import { ensureTables } from "@wwwuabot/shared/database/ensure-tables";
import type { TenantRow } from "@wwwuabot/shared/database/tenants";
import type {
  EventPlace,
  EventPlaces,
  EventProjectSummary,
  EventProjects,
  EventRange,
  EventSurface,
  UserEvent,
} from "@wwwuabot/shared/events";
import type { Env } from "../shared/types";
import { tenantClause, type TenantScope } from "./events-tenant";

/**
 * Скільки людей показуємо в проєкті: далі це вже не огляд, а вивантаження.
 * Скільки їх усього — каже `placesTotal`, тож число в шапці не бреше.
 */
const PLACES_LIMIT = 500;

interface ProjectRow {
  tenant_id: number;
  key: string;
  name: string;
  total: number;
  users: number;
  last_at: string | null;
}

interface PlaceRow {
  user_id: number;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
  surface: EventSurface;
  kind: UserEvent["kind"];
  node: string | null;
  action: string;
  details: string | null;
  created_at: string;
}

/**
 * Активність проєктів за діапазон: рядок на кожен активний проєкт, навіть з
 * нулями. Порожній проєкт — це відповідь «тут нічого не було», а не «такого
 * немає»: інакше селект показував би лише тих, кому пощастило з діапазоном.
 *
 * `OR` замість `COALESCE`: вираз по колонці не бере індексу, і SQLite
 * перечитує діапазон для кожного проєкту — ціна росте з їхньою кількістю.
 */
export async function readEventProjects(
  env: Env,
  range: EventRange,
  main: TenantRow,
): Promise<EventProjects> {
  await ensureTables(env.DB, ["tenants", "user_events"]);

  const rows = await env.DB.prepare(
    `SELECT t.id AS tenant_id, t.key AS key, t.name AS name,
            COUNT(e.id) AS total,
            COUNT(DISTINCT e.user_id) AS users,
            MAX(e.created_at) AS last_at
       FROM tenants t
       LEFT JOIN user_events e
         ON (e.tenant_id = t.id AND e.created_at BETWEEN ? AND ?)
         OR (e.tenant_id IS NULL AND t.id = ? AND e.created_at BETWEEN ? AND ?)
      WHERE t.status = 'active'
      GROUP BY t.id, t.key, t.name
      ORDER BY last_at DESC, t.name ASC`,
  )
    .bind(range.from, range.to, main.id, range.from, range.to)
    .all<ProjectRow>();

  const projects: EventProjectSummary[] = (rows.results ?? []).map((row) => ({
    tenantId: row.tenant_id,
    key: row.key,
    name: row.name,
    total: row.total,
    users: row.users,
    lastAt: row.last_at,
  }));

  return { ...range, projects };
}

/**
 * Остання подія кожної людини в проєкті — те, що каже «зараз тут» або
 * «спинилась тут». Рахується в межах діапазону: екран already каже, за який час
 * дивиться, і змішувати зі «все завжди» означало б показувати вчорашнє під
 * виглядом сьогоднішнього.
 */
export async function readEventPlaces(
  env: Env,
  range: EventRange,
  tenant: TenantRow,
  scope: TenantScope,
): Promise<EventPlaces> {
  await ensureTables(env.DB, ["user_events"]);

  const outer = tenantClause("e", scope);
  const inner = tenantClause("e2", scope);

  const totalRow = await env.DB.prepare(
    `SELECT COUNT(DISTINCT e.user_id) AS total
       FROM user_events e
      WHERE e.created_at BETWEEN ? AND ?${outer.sql ? ` AND ${outer.sql}` : ""}`,
  )
    .bind(range.from, range.to, ...outer.values)
    .first<{ total: number }>();

  const rows = await env.DB.prepare(
    `SELECT e.user_id AS user_id, e.surface AS surface, e.kind AS kind,
            e.node AS node, e.action AS action, e.details AS details,
            e.created_at AS created_at,
            u.first_name AS first_name, u.last_name AS last_name, u.username AS username
       FROM user_events e
       LEFT JOIN users u ON u.user_id = e.user_id
      WHERE e.created_at BETWEEN ? AND ?${outer.sql ? ` AND ${outer.sql}` : ""}
        AND e.id = (
          SELECT e2.id FROM user_events e2
           WHERE e2.user_id = e.user_id AND e2.created_at BETWEEN ? AND ?${
             inner.sql ? ` AND ${inner.sql}` : ""
           }
           ORDER BY e2.created_at DESC, e2.id DESC
           LIMIT 1
        )
      ORDER BY e.created_at DESC
      LIMIT ?`,
  )
    .bind(
      range.from,
      range.to,
      ...outer.values,
      range.from,
      range.to,
      ...inner.values,
      PLACES_LIMIT,
    )
    .all<PlaceRow>();

  const places: EventPlace[] = (rows.results ?? []).map((row) => ({
    userId: row.user_id,
    firstName: row.first_name,
    lastName: row.last_name,
    username: row.username,
    lastAt: row.created_at,
    surface: row.surface,
    kind: row.kind,
    node: row.node,
    action: row.action,
    details: row.details,
  }));

  return {
    ...range,
    tenant: { id: tenant.id, key: tenant.key, name: tenant.name },
    placesTotal: totalRow?.total ?? 0,
    places,
  };
}
