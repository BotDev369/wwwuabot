/**
 * Проєкти: режим входу в списку й у зміні — одна нормалізація, один `UPDATE`.
 *
 * @module api-dev/src/services/tenants.service.test
 */

import { describe, expect, it } from "vitest";
import { listTenants, listUserTenants, setTenantJoinMode } from "./tenants.service";

interface Captured {
  sql: string;
  binds: unknown[];
}

const TENANT_ROW = {
  id: 7,
  key: "shop",
  name: "Shop",
  status: "active",
  join_mode: "open",
};

function fakeDb(
  fixture: {
    rows?: unknown[];
    userRows?: unknown[];
    tenantRow?: unknown;
  } = {},
) {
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
          const row = "tenantRow" in fixture ? fixture.tenantRow : TENANT_ROW;
          if (/FROM tenants WHERE key/.test(sql)) return row;
          if (/FROM tenants WHERE id/.test(sql)) return row;
          return null;
        },
        all: async () => {
          if (/AS members/.test(sql)) return { results: fixture.rows ?? [] };
          if (/JOIN tenant_members/.test(sql)) return { results: fixture.userRows ?? [] };
          return { results: [] };
        },
        run: async () => ({ meta: { changes: 1 } }),
      };
      return statement;
    },
  };
  return { db: db as unknown as D1Database, statements };
}

const modeUpdate = (statements: Captured[]) =>
  statements.filter((item) => /^UPDATE tenants SET join_mode/.test(item.sql.trim()));

describe("список проєктів", () => {
  it("віддає режим і рахує членів; старий рядок без режиму читається як `request`", async () => {
    const { db } = fakeDb({
      rows: [
        { ...TENANT_ROW, members: 2 },
        { ...TENANT_ROW, id: 8, key: "old", name: "Old", join_mode: null, members: 0 },
      ],
    });

    expect(await listTenants(db)).toEqual([
      { id: 7, key: "shop", name: "Shop", status: "active", join_mode: "open", members: 2 },
      { id: 8, key: "old", name: "Old", status: "active", join_mode: "request", members: 0 },
    ]);
  });

  it("проєкти людини не несуть зайвого поля", async () => {
    const { db } = fakeDb({
      userRows: [{ id: 7, key: "shop", name: "Shop", status: "active" }],
    });

    expect(await listUserTenants(db, 42)).toEqual([
      { id: 7, key: "shop", name: "Shop", status: "active" },
    ]);
  });
});

describe("режим входу", () => {
  it("пише рівно колонку режиму й повертає нормалізований рядок", async () => {
    const { db, statements } = fakeDb();

    const result = await setTenantJoinMode(db, 7, "request");

    expect(modeUpdate(statements)).toHaveLength(1);
    expect(modeUpdate(statements)[0].binds).toEqual(["request", 7]);
    expect(result).toEqual({
      ok: true,
      tenant: { id: 7, key: "shop", name: "Shop", status: "active", join_mode: "request" },
    });
  });

  it("невідомий проєкт — відмова без жодного запису", async () => {
    const { db, statements } = fakeDb({ tenantRow: null });

    expect(await setTenantJoinMode(db, 999, "open")).toEqual({
      ok: false,
      reason: "not-found",
    });
    expect(modeUpdate(statements)).toHaveLength(0);
  });
});
