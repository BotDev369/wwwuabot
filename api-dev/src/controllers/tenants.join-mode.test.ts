/**
 * `PATCH /api/admin/tenants` — режим входу одного проєкту: `open` пише ту саму
 * колонку, невідомий проєкт — `404`, значення поза списком — `400`.
 *
 * @module api-dev/src/controllers/tenants.join-mode.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "../shared/types";
import { handleTenantJoinModeUpdate } from "./tenants.controller";

const TENANT_ROW = { id: 7, key: "shop", name: "Shop", status: "active", join_mode: "request" };

interface Captured {
  sql: string;
  binds: unknown[];
}

function makeDb(tenantRow: unknown = TENANT_ROW) {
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
        first: async () => (/FROM tenants WHERE id/.test(sql) ? tenantRow : null),
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 1 } }),
      };
      return statement;
    },
  };
  return { env: { DB: db } as unknown as Env, statements };
}

function patch(body: unknown): Request {
  return new Request("https://api.example.com/api/admin/tenants", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const modeUpdate = (statements: Captured[]) =>
  statements.filter((item) => /^UPDATE tenants SET join_mode/.test(item.sql.trim()));

describe("режим входу проєкту", () => {
  it("open пишеться в колонку проєкту й вертається в рядку", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantJoinModeUpdate(patch({ id: 7, join_mode: "open" }), env);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      tenant: { id: 7, key: "shop", name: "Shop", status: "active", join_mode: "open" },
    });
    expect(modeUpdate(statements)[0].binds).toEqual(["open", 7]);
  });

  it("request — це повернення до прохання, а не видалення проєкту", async () => {
    const { env, statements } = makeDb({ ...TENANT_ROW, join_mode: "open" });

    const response = await handleTenantJoinModeUpdate(patch({ id: 7, join_mode: "request" }), env);

    expect(response.status).toBe(200);
    expect(modeUpdate(statements)[0].binds).toEqual(["request", 7]);
  });

  it("невідомий проєкт — 404, а не мовчазний успіх", async () => {
    const { env, statements } = makeDb(null);

    const response = await handleTenantJoinModeUpdate(patch({ id: 999, join_mode: "open" }), env);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "tenant_not_found" });
    expect(modeUpdate(statements)).toHaveLength(0);
  });

  it("значення поза списком не доходить до бази", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantJoinModeUpdate(patch({ id: 7, join_mode: "paid" }), env);

    expect(response.status).toBe(400);
    expect(modeUpdate(statements)).toHaveLength(0);
  });

  it("без id змінювати нічого", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantJoinModeUpdate(patch({ join_mode: "open" }), env);

    expect(response.status).toBe(400);
    expect(modeUpdate(statements)).toHaveLength(0);
  });
});
