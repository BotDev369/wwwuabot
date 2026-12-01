/**
 * Перемикач спільнот: список своїх, вибір своєї й відмова на чужу.
 *
 * Головне, що тут ламається мовчки, — запис `users.tenant_id` без членства і
 * список, у який потрапляє чужий проєкт.
 *
 * @module api-dev/src/controllers/tenant-switch.controller.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "../shared/types";
import { INIT_DATA_HEADER } from "@wwwuabot/shared/security/telegram";
import { handleMyTenants, handleTenantSelect } from "./tenants.controller";

const BOT_TOKEN = "123456:TEST-BOT-TOKEN";
const USER_ID = 42;
const MAIN = { id: 1, key: "main", name: "main", status: "active", join_mode: null };
const HERBS = { id: 7, key: "herbs", name: "Лікарські рослини", status: "active" };
const PLANS = { id: 8, key: "plans", name: "Планування", status: "active" };

interface Captured {
  sql: string;
  binds: unknown[];
}

/** D1, який знає рівно ті запити, які роблять список і вибір. */
function makeDb(membership: number[]) {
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
          if (/PRAGMA/i.test(sql)) return null;
          if (/SELECT id FROM tenants WHERE key/.test(sql)) return { id: MAIN.id };
          if (/FROM tenants WHERE key/.test(sql)) return HERBS;
          if (/FROM tenants WHERE id/.test(sql)) return MAIN;
          if (/SELECT tenant_id FROM users/.test(sql)) return { tenant_id: null };
          if (/FROM tenant_members/.test(sql)) return { present: 1 };
          return null;
        },
        all: async () => ({
          results: membership
            .map((id) => [HERBS, PLANS].find((tenant) => tenant.id === id))
            .filter((tenant): tenant is typeof HERBS => Boolean(tenant))
            .map((tenant) => ({ ...tenant, role: "member" })),
        }),
        run: async () => ({ meta: { changes: 1 } }),
      };
      return statement;
    },
  } as unknown as D1Database;
  return { env: { DB: db, BOT_TOKEN } as unknown as Env, statements };
}

async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(data));
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function signedInitData(): Promise<string> {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id: USER_ID, first_name: "Тест" }),
  });
  const checkString = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");
  const secret = await hmac(new TextEncoder().encode("WebAppData"), BOT_TOKEN);
  params.set("hash", toHex(await hmac(secret, checkString)));
  return params.toString();
}

async function request(
  path: string,
  options: { method?: string; body?: unknown; tenantKey?: string; initData?: string } = {},
): Promise<Request> {
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.set(INIT_DATA_HEADER, options.initData ?? (await signedInitData()));
  if (options.tenantKey) headers.set("X-Tenant-Key", options.tenantKey);
  return new Request(`https://api.example.com${path}`, {
    method: options.method ?? "GET",
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
}

const writes = (statements: Captured[]) =>
  statements.filter((item) => /UPDATE users SET tenant_id|INSERT INTO users/.test(item.sql));

describe("список моїх спільнот", () => {
  it("віддає спільноти за членством і поточну", async () => {
    const { env } = makeDb([HERBS.id]);

    const response = await handleMyTenants(
      await request("/api/user/tenants", { tenantKey: "herbs" }),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      tenants: [{ id: HERBS.id, key: HERBS.key, name: HERBS.name, role: "member" }],
      current: "herbs",
    });
  });

  it("без членства — порожній список, а не чужий проєкт", async () => {
    const { env } = makeDb([]);

    const response = await handleMyTenants(await request("/api/user/tenants"), env);

    expect(await response.json()).toEqual({ tenants: [], current: "main" });
  });

  it("⛔ без підпису — 401", async () => {
    const { env } = makeDb([HERBS.id]);
    const requestNoAuth = new Request("https://api.example.com/api/user/tenants");

    const response = await handleMyTenants(requestNoAuth, env);

    expect(response.status).toBe(401);
  });
});

describe("вибір спільноти", () => {
  it("своя спільнота зберігається в users.tenant_id", async () => {
    const { env, statements } = makeDb([HERBS.id]);

    const response = await handleTenantSelect(
      await request("/api/user/tenant/select", { method: "POST", body: { key: "herbs" } }),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      tenant: { id: HERBS.id, key: HERBS.key, name: HERBS.name },
    });
    expect(writes(statements)[0].binds).toEqual([USER_ID, HERBS.id]);
  });

  it("простір — теж вибір, і він пише головний проєкт", async () => {
    const { env, statements } = makeDb([]);

    const response = await handleTenantSelect(
      await request("/api/user/tenant/select", { method: "POST", body: { key: "main" } }),
      env,
    );

    expect(response.status).toBe(200);
    expect(writes(statements)[0].binds).toEqual([USER_ID, MAIN.id]);
  });

  it("⛔ невідомий ключ — 400 без запису", async () => {
    const { env, statements } = makeDb([]);

    const response = await handleTenantSelect(
      await request("/api/user/tenant/select", { method: "POST", body: { key: "P Shop!" } }),
      env,
    );

    expect(response.status).toBe(400);
    expect(writes(statements)).toHaveLength(0);
  });

  it("⛔ без підпису — 401 без запису", async () => {
    const { env, statements } = makeDb([]);
    const requestNoAuth = new Request("https://api.example.com/api/user/tenant/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: "herbs" }),
    });

    const response = await handleTenantSelect(requestNoAuth, env);

    expect(response.status).toBe(401);
    expect(writes(statements)).toHaveLength(0);
  });
});
