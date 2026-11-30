/**
 * Спільні дії з членством: вступ не переписує наявне, а «запам'ятати проєкт»
 * працює навіть тоді, коли рядка людини ще немає.
 *
 * @module @wwwuabot/shared/database/tenants.test
 */

import { describe, expect, it } from "vitest";
import { addTenantMember, rememberTenantForUser } from "./tenants";

interface Captured {
  sql: string;
  binds: unknown[];
}

function fakeDb(changes = 1) {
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
        first: async () => null,
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes } }),
      };
      return statement;
    },
  };
  return { db: db as unknown as D1Database, statements };
}

describe("addTenantMember", () => {
  it("вступає роллю `member`, а не тією, що прийшла ззовні", async () => {
    const { db, statements } = fakeDb();

    expect(await addTenantMember(db, 7, 555)).toBe(true);
    const insert = statements.find((item) => /INTO tenant_members/.test(item.sql));
    expect(insert?.sql).toContain("'member'");
    expect(insert?.binds).toEqual([7, 555]);
  });

  it("повторний вступ каже «уже було», а не «додано»", async () => {
    const { db } = fakeDb(0);

    expect(await addTenantMember(db, 7, 555)).toBe(false);
  });
});

describe("rememberTenantForUser", () => {
  it("пишеться апсертом, тож рядка людини може ще не бути", async () => {
    const { db, statements } = fakeDb();

    await rememberTenantForUser(db, 555, 7);

    const upsert = statements.find((item) => /INTO users \(user_id, tenant_id/.test(item.sql));
    expect(upsert?.sql).toContain("ON CONFLICT(user_id)");
    expect(upsert?.binds).toEqual([555, 7]);
  });
});
