/**
 * Вхід у проєкт через API: без підпису — відмова, `request` — прохання без
 * членства, `open` — членство, повторний вступ нічого не дублює.
 *
 * @module api-dev/src/controllers/tenant-entry.controller.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "../shared/types";
import { INIT_DATA_HEADER } from "@wwwuabot/shared/security/telegram";
import { handleTenantEntry, handleTenantJoin } from "./tenant-entry.controller";

const BOT_TOKEN = "123456:TEST-BOT-TOKEN";
const USER_ID = 777;
const TENANT_KEY = "shop";

interface Captured {
  sql: string;
  binds: unknown[];
}

interface Fixture {
  tenant?: {
    id: number;
    key: string;
    name: string;
    status: string;
    join_mode: string | null;
  } | null;
  member?: boolean;
  /** Роль людини в проєкті — `owner` (D42). */
  owner?: boolean;
  existingRequest?: boolean;
}

function makeDb(overrides: Fixture = {}) {
  const fixture: Fixture = {
    tenant: { id: 7, key: TENANT_KEY, name: "Shop", status: "active", join_mode: "open" },
    member: false,
    existingRequest: false,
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
          if (/PRAGMA/i.test(sql)) return null;
          if (/SELECT id FROM tenants WHERE key/.test(sql)) return { id: 1 };
          if (/FROM tenants WHERE key/.test(sql)) return fixture.tenant;
          if (/role = 'owner'/.test(sql)) return fixture.owner ? { present: 1 } : null;
          if (/FROM tenant_members WHERE tenant_id/.test(sql))
            return fixture.member ? { present: 1 } : null;
          if (/FROM access_requests WHERE user_id/.test(sql))
            return fixture.existingRequest ? { id: 3 } : null;
          return null;
        },
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 1 } }),
      };
      return statement;
    },
  };

  return { env: { DB: db, BOT_TOKEN, ADMIN_TELEGRAM_ID: "999" } as unknown as Env, statements };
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

async function signedInitData(startParam = `p_${TENANT_KEY}`, userId = USER_ID): Promise<string> {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    start_param: startParam,
    user: JSON.stringify({ id: userId, first_name: "Тест" }),
  });
  const checkString = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");
  const secret = await hmac(new TextEncoder().encode("WebAppData"), BOT_TOKEN);
  params.set("hash", toHex(await hmac(secret, checkString)));
  return params.toString();
}

function request(path: string, method: "GET" | "POST", initData?: string): Request {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (initData) headers.set(INIT_DATA_HEADER, initData);
  return new Request(`https://api.example.com${path}`, { method, headers });
}

const membershipInserts = (statements: Captured[]) =>
  statements.filter((item) => /^INSERT (OR IGNORE )?INTO tenant_members/.test(item.sql.trim()));

const requestInserts = (statements: Captured[]) =>
  statements.filter((item) => /^INSERT INTO access_requests/.test(item.sql.trim()));

describe("стан входу", () => {
  it("без підписаного initData не каже нічого", async () => {
    const { env } = makeDb();

    const response = await handleTenantEntry(request("/api/user/tenant/entry", "GET"), env);

    expect(response.status).toBe(401);
  });

  it("учасник бачить, що він уже в проєкті", async () => {
    const { env } = makeDb({ member: true });

    const response = await handleTenantEntry(
      request("/api/user/tenant/entry", "GET", await signedInitData()),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      tenant: { id: 7, key: TENANT_KEY, name: "Shop" },
      mode: "open",
      member: true,
      owner: false,
    });
  });

  it("не учасник бачить режим проєкту, а не відмову", async () => {
    const { env } = makeDb({
      tenant: { id: 7, key: TENANT_KEY, name: "Shop", status: "active", join_mode: null },
    });

    const response = await handleTenantEntry(
      request("/api/user/tenant/entry", "GET", await signedInitData()),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      tenant: { id: 7, key: TENANT_KEY, name: "Shop" },
      mode: "request",
      member: false,
      owner: false,
    });
  });

  it("власник проєкту бачить owner: true у стані входу (D42)", async () => {
    const { env } = makeDb({ owner: true });

    const response = await handleTenantEntry(
      request("/api/user/tenant/entry", "GET", await signedInitData(`p_${TENANT_KEY}`, USER_ID)),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ owner: true });
  });

  it("вимкнений проєкт — той самий 404, а не членство", async () => {
    const { env } = makeDb({
      tenant: { id: 7, key: TENANT_KEY, name: "Shop", status: "archived", join_mode: "open" },
    });

    const response = await handleTenantJoin(
      request("/api/user/tenant/join", "POST", await signedInitData()),
      env,
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "tenant_not_found" });
  });

  it("неіснуючий проєкт — 404, а не порожній стан", async () => {
    const { env } = makeDb({ tenant: null });

    const response = await handleTenantEntry(
      request("/api/user/tenant/entry", "GET", await signedInitData()),
      env,
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "tenant_not_found" });
  });
});

describe("вступ", () => {
  it("open: членство створюється зразу", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantJoin(
      request("/api/user/tenant/join", "POST", await signedInitData()),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      status: "member",
      created: true,
      tenant: { id: 7, key: TENANT_KEY, name: "Shop" },
    });
    expect(membershipInserts(statements)).toHaveLength(1);
    expect(membershipInserts(statements)[0].binds).toEqual([7, USER_ID]);
  });

  it("request: прохання з проєктом, членства немає", async () => {
    const { env, statements } = makeDb({
      tenant: { id: 7, key: TENANT_KEY, name: "Shop", status: "active", join_mode: "request" },
    });

    const response = await handleTenantJoin(
      request("/api/user/tenant/join", "POST", await signedInitData()),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      status: "requested",
      created: true,
      tenant: { id: 7, key: TENANT_KEY, name: "Shop" },
    });
    expect(membershipInserts(statements)).toHaveLength(0);
    expect(requestInserts(statements)).toHaveLength(1);
    expect(requestInserts(statements)[0].binds).toEqual([USER_ID, 7]);
  });

  it("повторний вступ члена нічого не пише", async () => {
    const { env, statements } = makeDb({ member: true });

    const response = await handleTenantJoin(
      request("/api/user/tenant/join", "POST", await signedInitData()),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "member", created: false });
    expect(membershipInserts(statements)).toHaveLength(0);
    expect(requestInserts(statements)).toHaveLength(0);
  });

  it("без підпису вступ не проходить", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantJoin(request("/api/user/tenant/join", "POST"), env);

    expect(response.status).toBe(401);
    expect(membershipInserts(statements)).toHaveLength(0);
    expect(requestInserts(statements)).toHaveLength(0);
  });
});
