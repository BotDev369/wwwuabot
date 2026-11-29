/**
 * Таблиця динаміки журналу: проєкт → поверхня → екран → дія. Рахується з
 * `surface`/`kind`/`action`, тож показує й історію до появи `node`; бот іде через
 * ту саму карту (`botRowOf`), а порожні рядки не виводяться.
 *
 * @module api-dev/src/services/user-events-matrix.service
 */

import { ensureTables } from "@wwwuabot/shared/database/ensure-tables";
import type { TenantRow } from "@wwwuabot/shared/database/tenants";
import {
  EVENT_MATRIX_DAYS,
  SURFACE_LABELS,
  screenLabel,
  type EventMatrix,
  type EventMatrixRow,
  type EventRange,
  type EventSurface,
  type UserEvent,
} from "@wwwuabot/shared/events";
import type { Env } from "../shared/types";
import { botRowOf, checkpointRowOf } from "./events-checkpoints";
import { tenantClause, type TenantScope } from "./events-tenant";

/**
 * Дні діапазону за зростанням; довший за `EVENT_MATRIX_DAYS` — обрізається з
 * початку. Адмінка бачить перший показаний день і каже про це словами.
 */
function daysOf(range: EventRange, limit = EVENT_MATRIX_DAYS): string[] {
  const start = new Date(`${range.from.slice(0, 10)}T00:00:00Z`);
  const end = new Date(`${range.to.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];

  const days: string[] = [];
  for (let at = start.getTime(); at <= end.getTime(); at += 86_400_000) {
    days.push(new Date(at).toISOString().slice(0, 10));
  }
  return days.slice(-limit);
}

/** Вузол дерева: екран із діями під ним або поверхня з екранами. */
interface Tally {
  key: string;
  label: string;
  total: number;
  counts: number[];
  children: Map<string, Tally>;
}

/** Проєкт у таблиці: поверхні й загальна лічба. */
interface ProjectTally {
  key: string;
  name: string;
  counts: number[];
  surfaces: Map<EventSurface, Tally>;
}

const sum = (counts: readonly number[]): number => counts.reduce((total, one) => total + one, 0);

/** Вузол із нулями на всі дні. */
function blank(key: string, label: string, days: readonly string[]): Tally {
  return { key, label, total: 0, counts: days.map(() => 0), children: new Map() };
}

/** Подія потрапляє у власний рядок і поверхню; проєкт рахує лічбу сам. */
function add(tally: Tally, position: number, count: number): void {
  tally.total += count;
  tally.counts[position] = (tally.counts[position] ?? 0) + count;
}

/**
 * Таблиця динаміки за діапазон.
 *
 * `main` — головний проєкт: їм підписуються `NULL` у `tenant_id`, тобто і старі
 * рядки, і події без підписаного ключа.
 */
export async function readEventMatrix(
  env: Env,
  range: EventRange,
  scope: TenantScope | null,
  main: TenantRow,
): Promise<EventMatrix> {
  await ensureTables(env.DB, ["user_events"]);

  const days = daysOf(range);
  const index = new Map(days.map((day, position) => [day, position]));
  const tenant = tenantClause("e", scope);
  const zeros = (): number[] => days.map(() => 0);

  const rows = await env.DB.prepare(
    `SELECT COALESCE(e.tenant_id, ?) AS tenant_id,
            COALESCE(t.key, ?) AS tenant_key,
            COALESCE(t.name, ?) AS tenant_name,
            e.surface AS surface, e.kind AS kind, e.action AS action,
            substr(e.created_at, 1, 10) AS day, COUNT(*) AS count
       FROM user_events e
       LEFT JOIN tenants t ON t.id = COALESCE(e.tenant_id, ?)
      WHERE e.created_at BETWEEN ? AND ?${tenant.sql ? ` AND ${tenant.sql}` : ""}
      GROUP BY COALESCE(e.tenant_id, ?), e.surface, e.kind, e.action, day`,
  )
    .bind(main.id, main.key, main.name, main.id, range.from, range.to, ...tenant.values, main.id)
    .all<{
      tenant_id: number;
      tenant_key: string;
      tenant_name: string;
      surface: EventSurface;
      kind: UserEvent["kind"];
      action: string;
      day: string;
      count: number;
    }>();

  const projects = new Map<number, ProjectTally>();

  for (const row of rows.results ?? []) {
    const ref = row.surface === "platform" ? checkpointRowOf(row) : botRowOf(row);
    if (!ref) continue;
    const position = index.get(row.day);
    if (position === undefined) continue;

    let project = projects.get(row.tenant_id);
    if (!project) {
      project = {
        key: row.tenant_key || main.key,
        name: row.tenant_name || main.name,
        counts: zeros(),
        surfaces: new Map(),
      };
      projects.set(row.tenant_id, project);
    }

    let surface = project.surfaces.get(row.surface);
    if (!surface) {
      surface = blank(`surface:${row.surface}`, SURFACE_LABELS[row.surface], days);
      project.surfaces.set(row.surface, surface);
    }

    project.counts[position] = (project.counts[position] ?? 0) + row.count;
    add(surface, position, row.count);

    if (row.surface === "platform" && ref.parent !== null) {
      const screenKey = ref.parent;
      let screen = surface.children.get(screenKey);
      if (!screen) {
        screen = blank(screenKey, ref.parentLabel ?? screenLabel(screenKey), days);
        surface.children.set(screenKey, screen);
      }
      let action = screen.children.get(ref.key);
      if (!action) {
        action = blank(ref.key, ref.label, days);
        screen.children.set(ref.key, action);
      }
      add(action, position, row.count);
      continue;
    }

    let screen = surface.children.get(ref.key);
    if (!screen) {
      screen = blank(ref.key, ref.label, days);
      surface.children.set(ref.key, screen);
    }
    add(screen, position, row.count);
  }

  const result: EventMatrixRow[] = [];
  let total = 0;
  const sortedProjects = [...projects.values()].sort((a, b) => sum(b.counts) - sum(a.counts));

  for (const project of sortedProjects) {
    const projectTotal = sum(project.counts);
    total += projectTotal;
    result.push({
      key: `tenant:${project.key}`,
      label: project.name || project.key,
      depth: 0,
      kind: "project",
      total: projectTotal,
      counts: project.counts,
    });

    for (const surfaceKey of ["bot", "platform"] as const) {
      const surface = project.surfaces.get(surfaceKey);
      if (!surface) continue;
      result.push({
        key: surface.key,
        label: surface.label,
        depth: 1,
        kind: "surface",
        total: sum(surface.counts),
        counts: surface.counts,
      });

      const groupTotal = (screen: Tally): number =>
        screen.total + [...screen.children.values()].reduce((all, child) => all + child.total, 0);
      const screens = [...surface.children.values()].sort((a, b) => groupTotal(b) - groupTotal(a));
      for (const screen of screens) {
        result.push({
          key: screen.key,
          label: screen.label,
          depth: 2,
          kind: "screen",
          total: screen.total,
          counts: screen.counts,
        });
        for (const action of [...screen.children.values()].sort((a, b) => b.total - a.total)) {
          result.push({
            key: action.key,
            label: action.label,
            depth: 3,
            kind: "action",
            total: action.total,
            counts: action.counts,
          });
        }
      }
    }
  }

  return { from: range.from, to: range.to, days, rows: result, total };
}
