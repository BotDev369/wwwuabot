/**
 * Прохання вступити в проєкт — одне правило для чату й Mini App: повтор не
 * плодить рядків, а рішення фіксується одним умовним UPDATE.
 *
 * @module @wwwuabot/shared/access-requests/project.test
 */

import { describe, expect, it } from "vitest";
import { claimAccessRequestDecision, requestProjectAccess } from "./project";

interface Captured {
  sql: string;
  binds: unknown[];
}

interface Fixture {
  existing?: { id: number; status: string } | null;
  decisionChanges?: number;
  rowAfter?: boolean;
}

function fakeDb(overrides: Fixture = {}) {
  const fixture: Fixture = {
    existing: null,
    decisionChanges: 1,
    rowAfter: true,
    ...overrides,
  };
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
        first: async () => {
          if (/FROM access_requests WHERE user_id/.test(sql)) return fixture.existing;
          if (/FROM access_requests WHERE id/.test(sql)) return fixture.rowAfter ? { id: 3 } : null;
          return null;
        },
        all: async () => ({ results: [] }),
        run: async () => ({
          meta: {
            changes: /^UPDATE access_requests SET status/.test(sql.trim())
              ? (fixture.decisionChanges ?? 1)
              : 1,
          },
        }),
      };
      return statement;
    },
  };
  return { db: db as unknown as D1Database, statements };
}

const inserts = (statements: Captured[]) =>
  statements.filter((item) => /^INSERT INTO access_requests/.test(item.sql.trim()));

const reopens = (statements: Captured[]) =>
  statements.filter((item) =>
    /^UPDATE access_requests SET status = 'pending'/.test(item.sql.trim()),
  );

describe("requestProjectAccess", () => {
  it("створює прохання з проєктом — та сама таблиця, що й у Mini App", async () => {
    const { db, statements } = fakeDb();

    expect(await requestProjectAccess(db, 555, 7)).toEqual({ created: true, id: null });
    expect(inserts(statements)[0].binds).toEqual([555, 7]);
  });

  it("прохання в черзі не дублюється", async () => {
    const { db, statements } = fakeDb({ existing: { id: 3, status: "pending" } });

    expect(await requestProjectAccess(db, 555, 7)).toEqual({ created: false, id: 3 });
    expect(inserts(statements)).toHaveLength(0);
    expect(reopens(statements)).toHaveLength(0);
  });

  it("після відмови можна попросити ще раз — той самий рядок повертається в чергу", async () => {
    const { db, statements } = fakeDb({ existing: { id: 3, status: "rejected" } });

    expect(await requestProjectAccess(db, 555, 7)).toEqual({ created: true, id: 3 });
    expect(inserts(statements)).toHaveLength(0);
    expect(reopens(statements)).toHaveLength(1);
    expect(reopens(statements)[0].binds).toEqual([3]);
  });
});

describe("claimAccessRequestDecision", () => {
  it("фіксує рішення одним UPDATE — статус і номер", async () => {
    const { db, statements } = fakeDb();

    expect(await claimAccessRequestDecision(db, 3, "approved")).toEqual({ ok: true });
    const update = statements.find((item) =>
      /^UPDATE access_requests SET status = \?/.test(item.sql.trim()),
    );
    expect(update?.binds[0]).toBe("approved");
    expect(update?.binds[2]).toBe(3);
    expect(String(update?.binds[1])).toMatch(/^\d{4}-\d{2}-\d{2} /);

    // Незмінний слід: той самий час і статус іде окремим рядком історії.
    const history = statements.find((item) =>
      /^INSERT INTO access_request_decisions/.test(item.sql.trim()),
    );
    expect(history?.binds).toEqual(["approved", update?.binds[1], null, 3]);
  });

  it("уже вирішене прохання не дає другого рішення", async () => {
    const { db } = fakeDb({ decisionChanges: 0 });

    expect(await claimAccessRequestDecision(db, 3, "rejected")).toEqual({
      ok: false,
      reason: "already_decided",
    });
  });

  it("неіснуюче прохання — `not_found`", async () => {
    const { db } = fakeDb({ decisionChanges: 0, rowAfter: false });

    expect(await claimAccessRequestDecision(db, 9, "rejected")).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});
