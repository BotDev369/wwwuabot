/**
 * Дерево екранів нової спільноти: копія головної, лише в порожню й рівно раз.
 *
 * @module api-dev/src/services/screens-seed.test
 */

import { describe, expect, it } from "vitest";
import { seedTenantScreens } from "./screens-seed.service";

interface Captured {
  sql: string;
  binds: unknown[];
}

function makeDb(existingRows: number) {
  const statements: Captured[] = [];
  const db = {
    prepare: (sql: string) => {
      const record: Captured = { sql, binds: [] };
      statements.push(record);
      const statement = {
        bind: (...args: unknown[]) => {
          record.binds = args;
          return statement;
        },
        first: async () => (/COUNT\(\*\)/.test(sql) ? { total: existingRows } : null),
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 42 } }),
      };
      return statement;
    },
  };
  return { db: db as unknown as D1Database, statements };
}

describe("дерево екранів спільноти", () => {
  it("копіює дерево головної: слова, порядок і меню, без `id`", async () => {
    const { db, statements } = makeDb(0);

    const copied = await seedTenantScreens(db, 2, 1);

    expect(copied).toBe(42);
    const insert = statements.find((item) => /INSERT INTO platform_screens/.test(item.sql));
    expect(insert).toBeDefined();
    expect(insert?.sql).toContain("SELECT ?, key, parent_key, title, icon, sort_order, in_menu");
    expect(insert?.sql).toContain("page_data, search_terms");
    expect(insert?.binds).toEqual([2, 1]);
  });

  it("у спільноту з деревом не пише нічого — налаштування не перезаписуються", async () => {
    const { db, statements } = makeDb(3);

    expect(await seedTenantScreens(db, 2, 1)).toBe(0);
    expect(statements.some((item) => /INSERT INTO platform_screens/.test(item.sql))).toBe(false);
  });

  it("головна сама собі джерело не потрібна", async () => {
    const { db, statements } = makeDb(0);

    expect(await seedTenantScreens(db, 1, 1)).toBe(0);
    expect(statements).toHaveLength(0);
  });
});
