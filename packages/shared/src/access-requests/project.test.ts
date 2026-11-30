/**
 * Прохання вступити в проєкт — одне правило для чату й Mini App: повтор не
 * плодить рядків, а віддає наявне.
 *
 * @module @wwwuabot/shared/access-requests/project.test
 */

import { describe, expect, it } from "vitest";
import { requestProjectAccess } from "./project";

interface Captured {
  sql: string;
  binds: unknown[];
}

function fakeDb(existing: { id: number } | null) {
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
        first: async () => (/FROM access_requests WHERE user_id/.test(sql) ? existing : null),
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 1 } }),
      };
      return statement;
    },
  };
  return { db: db as unknown as D1Database, statements };
}

const inserts = (statements: Captured[]) =>
  statements.filter((item) => /^INSERT INTO access_requests/.test(item.sql.trim()));

describe("requestProjectAccess", () => {
  it("створює прохання з проєктом — та сама таблиця, що й у Mini App", async () => {
    const { db, statements } = fakeDb(null);

    expect(await requestProjectAccess(db, 555, 7)).toEqual({ created: true, id: null });
    expect(inserts(statements)[0].binds).toEqual([555, 7]);
  });

  it("наявне прохання не дублюється", async () => {
    const { db, statements } = fakeDb({ id: 3 });

    expect(await requestProjectAccess(db, 555, 7)).toEqual({ created: false, id: 3 });
    expect(inserts(statements)).toHaveLength(0);
  });
});
