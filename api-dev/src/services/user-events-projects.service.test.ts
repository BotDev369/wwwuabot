/**
 * Зріз «Проєкти» й «хто де спинився»: рахунок по проєктах, підписи головного
 * проєкту для `NULL`-рядків і остання подія людини за діапазон.
 *
 * @module api-dev/src/services/user-events-projects.service.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "../shared/types";
import { readEventPlaces, readEventProjects } from "./user-events-projects.service";

/** Мінімальна D1: `ensureTables` бачить порожню схему, читання — готові рядки. */
function database(rows: unknown[]) {
  const calls: { sql: string; values: unknown[] }[] = [];
  const db = {
    prepare(sql: string) {
      const call = { sql, values: [] as unknown[] };
      calls.push(call);
      const statement = {
        bind(...values: unknown[]) {
          call.values = values;
          return statement;
        },
        all: async () => (sql.startsWith("PRAGMA") ? { results: [] } : { results: rows }),
        first: async () => (sql.includes("COUNT(DISTINCT") ? { total: rows.length } : null),
        run: async () => ({ meta: { changes: 0 } }),
      };
      return statement;
    },
  };
  return { calls, env: { DB: db } as unknown as Env };
}

const RANGE = { from: "2026-10-01 00:00:00", to: "2026-10-02 00:00:00" };
const MAIN = { id: 1, key: "main", name: "Головний", status: "active" };
const SHOP = { id: 7, key: "shop", name: "Крамниця", status: "active" };

describe("зріз проєктів", () => {
  it("рахує людей і останню подію, а NULL-рядки підписує головним", async () => {
    const db = database([
      {
        tenant_id: 1,
        key: "main",
        name: "Головний",
        total: 9,
        users: 3,
        last_at: "2026-10-01 12:00:00",
      },
      {
        tenant_id: 7,
        key: "shop",
        name: "Крамниця",
        total: 4,
        users: 2,
        last_at: "2026-10-01 11:00:00",
      },
    ]);

    const result = await readEventProjects(db.env, RANGE, MAIN);

    expect(result.projects).toEqual([
      {
        tenantId: 1,
        key: "main",
        name: "Головний",
        total: 9,
        users: 3,
        lastAt: "2026-10-01 12:00:00",
      },
      {
        tenantId: 7,
        key: "shop",
        name: "Крамниця",
        total: 4,
        users: 2,
        lastAt: "2026-10-01 11:00:00",
      },
    ]);
    // Головний підписує NULL: без нього старі рядки мали б ключ `null`.
    const select = db.calls.find((call) => call.sql.includes("COUNT(DISTINCT e.user_id)"));
    expect(select?.values).toEqual([RANGE.from, RANGE.to, 1, RANGE.from, RANGE.to]);
    // Проєкт без подій лишається рядком: фільтр по датах стоїть у `ON`, а не в
    // `WHERE`, інакше LEFT JOIN вироджувався б у INNER.
    expect(select?.sql).toContain("FROM tenants");
    expect(select?.sql).toContain("LEFT JOIN user_events");
    expect(select?.sql).not.toContain("WHERE e.created_at");
    expect(select?.sql).toContain("t.status = 'active'");
    // `COALESCE` по колонці не бере індексу й перечитує діапазон на кожен проєкт.
    expect(select?.sql).toContain("e.tenant_id IS NULL");
    expect(select?.sql).not.toContain("COALESCE(e.tenant_id");
  });

  it("останнє місце людини береться в межах проєкту й діапазону", async () => {
    const db = database([
      {
        user_id: 5,
        first_name: "Сергій",
        last_name: null,
        username: "diskant",
        surface: "platform",
        kind: "view",
        node: "platform.trackers",
        action: "Трекери",
        details: null,
        created_at: "2026-10-01 12:00:00",
      },
    ]);

    const result = await readEventPlaces(db.env, RANGE, SHOP, { tenantId: 7, mainId: 1 });

    expect(result.tenant).toEqual({ id: 7, key: "shop", name: "Крамниця" });
    // Список коротший за проєкт — і каже це числом, а не мовчанням.
    expect(result.placesTotal).toBe(1);
    expect(result.places[0]).toMatchObject({
      userId: 5,
      firstName: "Сергій",
      username: "diskant",
      surface: "platform",
      node: "platform.trackers",
      lastAt: "2026-10-01 12:00:00",
    });
    const select = db.calls.find((call) => call.sql.includes("SELECT e2.id"));
    expect(select?.sql).toContain("e2.tenant_id = ?");
    expect(select?.values).toEqual([RANGE.from, RANGE.to, 7, RANGE.from, RANGE.to, 7, 500]);
  });
});
