/**
 * Перемикачі фіч з адмінки: стан проєкту читається, зміна пише один рядок.
 *
 * @module api-dev/src/controllers/features-admin.test
 */

import { describe, expect, it } from "vitest";
import { FEATURES } from "@wwwuabot/shared/features";
import { handleFeaturesList, handleFeatureUpdate } from "./features-admin.controller";
import type { Env } from "../shared/types";

const MAIN = { id: 1, key: "main", name: "Головний", status: "active" };
const SHOP = { id: 2, key: "shop-a", name: "Магазин", status: "active" };
const TENANTS = [MAIN, SHOP];
const COLUMNS = ["tenant_id", "feature_key", "enabled", "updated_at"];

interface Call {
  sql: string;
  args: unknown[];
}

function makeDb(disabled: string[] = []) {
  const calls: Call[] = [];
  const db = {
    prepare(sql: string) {
      const call: Call = { sql, args: [] };
      calls.push(call);
      const stmt = {
        bind(...args: unknown[]) {
          call.args = args;
          return stmt;
        },
        all: async () => {
          if (/PRAGMA/i.test(sql)) return { results: COLUMNS.map((name) => ({ name })) };
          if (/FROM tenant_features/.test(sql)) {
            return { results: disabled.map((feature_key) => ({ feature_key })) };
          }
          return { results: [] };
        },
        first: async () => {
          if (/FROM tenants WHERE key/.test(sql)) {
            return TENANTS.find((tenant) => tenant.key === call.args[0]) ?? null;
          }
          if (/FROM tenants WHERE id/.test(sql)) {
            return TENANTS.find((tenant) => tenant.id === call.args[0]) ?? null;
          }
          return null;
        },
        run: async () => ({ meta: { changes: 1 } }),
      };
      return stmt;
    },
  } as unknown as D1Database;
  return { env: { DB: db } as unknown as Env, calls };
}

const listRequest = (query: string): Request =>
  new Request(`https://api.example.com/api/admin/features${query}`);

const updateRequest = (query: string, body: unknown): Request =>
  new Request(`https://api.example.com/api/admin/features${query}`, {
    method: "POST",
    body: JSON.stringify(body),
  });

describe("перемикачі фіч в адмінці", () => {
  it("список віддає всі фічі проєкту зі станом", async () => {
    const { env } = makeDb(["shops"]);

    const res = await handleFeaturesList(listRequest("?tenant=shop-a"), env);

    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      tenant: { key: string };
      features: Array<{ key: string; title: string; enabled: boolean }>;
    };
    expect(data.tenant.key).toBe("shop-a");
    // Реєстр — джерело правди: новий розділ не має ламати цей тест числом, але
    // й не має права випасти зі списку.
    expect(data.features).toHaveLength(FEATURES.length);
    expect(data.features.find((feature) => feature.key === "shops")).toMatchObject({
      title: "Крамниці",
      enabled: false,
    });
    expect(data.features.find((feature) => feature.key === "trackers")?.enabled).toBe(true);
  });

  it("без ключа показує головний проєкт", async () => {
    const { env, calls } = makeDb();

    const res = await handleFeaturesList(listRequest(""), env);

    expect(res.status).toBe(200);
    const read = calls.find((call) => /FROM tenant_features/.test(call.sql));
    expect(read?.args[0]).toBe(MAIN.id);
  });

  it("⛔ невідомий проєкт — 404, а не тихий головний", async () => {
    const { env } = makeDb();

    const res = await handleFeaturesList(listRequest("?tenant=ghost"), env);

    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: "tenant_not_found" });
  });

  it("вимкнення пише рядок-виняток у проєкт", async () => {
    const { env, calls } = makeDb();

    const res = await handleFeatureUpdate(
      updateRequest("?tenant=shop-a", { feature: "shops", enabled: false }),
      env,
    );

    expect(res.status).toBe(200);
    const insert = calls.find((call) => /INSERT INTO tenant_features/.test(call.sql));
    expect(insert?.args).toEqual([SHOP.id, "shops"]);
  });

  it("увімкнення прибирає рядок, а не пише `enabled = 1`", async () => {
    const { env, calls } = makeDb();

    const res = await handleFeatureUpdate(
      updateRequest("?tenant=shop-a", { feature: "shops", enabled: true }),
      env,
    );

    expect(res.status).toBe(200);
    expect(calls.some((call) => /DELETE FROM tenant_features/.test(call.sql))).toBe(true);
    expect(calls.some((call) => /INSERT INTO tenant_features/.test(call.sql))).toBe(false);
  });

  it("⛔ невідома фіча не пише нічого", async () => {
    const { env, calls } = makeDb();

    const res = await handleFeatureUpdate(
      updateRequest("", { feature: "ghost", enabled: false }),
      env,
    );

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "unknown_feature" });
    expect(calls.some((call) => /tenant_features \(/.test(call.sql))).toBe(false);
  });

  it("⛔ тіло без `enabled` — 400", async () => {
    const { env } = makeDb();

    const res = await handleFeatureUpdate(updateRequest("", { feature: "shops" }), env);

    expect(res.status).toBe(400);
  });
});
