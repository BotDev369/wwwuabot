/**
 * Членство: вихід і відкликання. Гейт власника, заборона чіпати власника,
 * скидання вибору в боті й рядок у журналі — усе це ламається мовчки.
 *
 * @module api-dev/src/controllers/tenant-membership.controller.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "../shared/types";
import { INIT_DATA_HEADER } from "@wwwuabot/shared/security/telegram";
import {
  handleTenantLeave,
  handleTenantMemberRemove,
  handleTenantOwnerTransfer,
} from "./tenant-membership.controller";

const BOT_TOKEN = "123456:TEST-BOT-TOKEN";
const TENANT_KEY = "shop";
const OWNER_ID = 500;
const MEMBER_ID = 777;
const ADMIN_ID = 999;

interface Fixture {
  /** Роль кожного: `owner` / `member`; кого немає — той не член. */
  roles?: Record<number, "owner" | "member">;
  /** Проєкт за посиланням; `key: "main"` перевіряє головний. */
  key?: string;
}

interface Captured {
  sql: string;
  binds: unknown[];
}

function makeDb(overrides: Fixture = {}) {
  const fixture: Fixture = {
    roles: { [OWNER_ID]: "owner", [MEMBER_ID]: "member" },
    key: TENANT_KEY,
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
          if (/FROM tenants WHERE key/.test(sql))
            return { id: 7, key: fixture.key, name: "Shop", status: "active", join_mode: "open" };
          if (/FROM tenants WHERE id/.test(sql))
            return { id: 1, key: "main", name: "main", status: "active", join_mode: null };
          if (/SELECT role FROM tenant_members/.test(sql)) {
            const [, userId] = record.binds as number[];
            const role = fixture.roles?.[userId];
            return role ? { role } : null;
          }
          if (/role = 'owner'/.test(sql)) {
            const [, userId] = record.binds as number[];
            return fixture.roles?.[userId] === "owner" ? { present: 1 } : null;
          }
          if (/FROM tenant_members WHERE tenant_id/.test(sql)) {
            const [, userId] = record.binds as number[];
            return fixture.roles?.[userId] ? { present: 1 } : null;
          }
          return null;
        },
        all: async () => ({ results: [] }),
        // Передавання міняє рівно два рядки — інакше сервіс вважає це гонкою.
        run: async () => ({ meta: { changes: /CASE WHEN/.test(sql) ? 2 : 1 } }),
      };
      return statement;
    },
  };

  return {
    env: { DB: db, BOT_TOKEN, ADMIN_TELEGRAM_ID: String(ADMIN_ID) } as unknown as Env,
    statements,
  };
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

async function signedInitData(userId: number, startParam?: string | null): Promise<string> {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id: userId, first_name: "Тест" }),
  });
  if (startParam !== null) params.set("start_param", startParam ?? `p_${TENANT_KEY}`);
  const checkString = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");
  const secret = await hmac(new TextEncoder().encode("WebAppData"), BOT_TOKEN);
  params.set("hash", toHex(await hmac(secret, checkString)));
  return params.toString();
}

function request(
  path: string,
  userId: number,
  options: {
    body?: unknown;
    initData?: string | null;
    startParam?: string | null;
    method?: string;
  } = {},
): Promise<Request> {
  const headers = new Headers({ "Content-Type": "application/json" });
  const signed =
    options.initData === undefined
      ? signedInitData(userId, options.startParam)
      : Promise.resolve(options.initData);
  return signed.then((value) => {
    if (value) headers.set(INIT_DATA_HEADER, value);
    return new Request(`https://api.example.com${path}`, {
      method: options.method ?? "DELETE",
      headers,
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    });
  });
}

const deleteCalls = (statements: Captured[]) =>
  statements.filter((item) => /DELETE FROM tenant_members/.test(item.sql));
const journalCalls = (statements: Captured[]) =>
  statements.filter((item) => item.sql.startsWith("INSERT INTO user_events"));
const swaps = (statements: Captured[]) =>
  statements.filter((item) => /UPDATE tenant_members/.test(item.sql) && /CASE WHEN/.test(item.sql));

describe("вихід із проєкту", () => {
  it("член виходить: рядок зникає, вибір у боті скидається, журнал пише", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantLeave(
      await request("/api/user/tenant/leave", MEMBER_ID),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, left: true });
    expect(deleteCalls(statements)[0].binds).toEqual([7, MEMBER_ID]);

    const reset = statements.find((item) => /UPDATE users SET tenant_id/.test(item.sql));
    expect(reset?.binds).toEqual([1, MEMBER_ID, 7]);

    const entry = journalCalls(statements)[0];
    expect(entry?.binds).toContain("DELETE /api/user/tenant/leave");
    expect(entry?.binds).toContain(MEMBER_ID);
  });

  it("не-член дістає 404 і жодного DELETE", async () => {
    const { env, statements } = makeDb({ roles: { [OWNER_ID]: "owner" } });

    const response = await handleTenantLeave(
      await request("/api/user/tenant/leave", MEMBER_ID),
      env,
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_a_member" });
    expect(deleteCalls(statements)).toHaveLength(0);
  });

  it("власник вийти не може — 409, проєкт не лишається без керівника", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantLeave(
      await request("/api/user/tenant/leave", OWNER_ID),
      env,
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "owner_cannot_leave" });
    expect(deleteCalls(statements)).toHaveLength(0);
  });

  it("з головного проєкту вийти не можна — 409", async () => {
    const { env, statements } = makeDb({ key: "main" });

    const response = await handleTenantLeave(
      await request("/api/user/tenant/leave", MEMBER_ID, { startParam: null }),
      env,
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "cannot_leave_main" });
    expect(deleteCalls(statements)).toHaveLength(0);
  });

  it("без підпису — 401", async () => {
    const { env } = makeDb();

    const response = await handleTenantLeave(
      await request("/api/user/tenant/leave", MEMBER_ID, { initData: null }),
      env,
    );

    expect(response.status).toBe(401);
  });
});

describe("відкликання членства власником", () => {
  it("власник прибирає учасника: видалення і два рядки журналу", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantMemberRemove(
      await request("/api/user/tenant/members", OWNER_ID, { body: { user_id: MEMBER_ID } }),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, removed: true, user_id: MEMBER_ID });
    expect(deleteCalls(statements)[0].binds).toEqual([7, MEMBER_ID]);
    expect(journalCalls(statements)).toHaveLength(2);
  });

  it("звичайний член прибрати нікого не може — 403 і без DELETE", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantMemberRemove(
      await request("/api/user/tenant/members", MEMBER_ID, { body: { user_id: OWNER_ID } }),
      env,
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "tenant_owner_required" });
    expect(deleteCalls(statements)).toHaveLength(0);
  });

  it("власника не прибирають — 409", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantMemberRemove(
      await request("/api/user/tenant/members", ADMIN_ID, { body: { user_id: OWNER_ID } }),
      env,
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "owner_cannot_remove" });
    expect(deleteCalls(statements)).toHaveLength(0);
  });

  it("прибрати себе — це вихід, а не видалення: 409 use_leave", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantMemberRemove(
      await request("/api/user/tenant/members", OWNER_ID, { body: { user_id: OWNER_ID } }),
      env,
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "use_leave" });
    expect(deleteCalls(statements)).toHaveLength(0);
  });

  it("ціль не член проєкту — 404", async () => {
    const { env, statements } = makeDb({ roles: { [OWNER_ID]: "owner" } });

    const response = await handleTenantMemberRemove(
      await request("/api/user/tenant/members", OWNER_ID, { body: { user_id: MEMBER_ID } }),
      env,
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_a_member" });
    expect(deleteCalls(statements)).toHaveLength(0);
  });
});

describe("передавання власності", () => {
  const transfer = (userId: number, body: unknown, options: { initData?: string | null } = {}) =>
    request("/api/user/tenant/owner", userId, { method: "PUT", body, ...options });

  it("власник передає власність: один атомарний обмін ролями і два рядки журналу", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantOwnerTransfer(
      await transfer(OWNER_ID, { user_id: MEMBER_ID }),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, owner: MEMBER_ID, previous: OWNER_ID });
    expect(swaps(statements)).toHaveLength(1);
    expect(swaps(statements)[0].binds).toEqual([MEMBER_ID, 7, OWNER_ID, MEMBER_ID]);

    const entries = journalCalls(statements);
    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.binds)).toEqual([
      expect.arrayContaining([OWNER_ID, "PUT /api/user/tenant/owner"]),
      expect.arrayContaining([MEMBER_ID, "tenant_owner_transferred"]),
    ]);
    expect(entries[1].binds).toContain(`from user:${OWNER_ID} @ ${TENANT_KEY}`);
  });

  it("не-власник передати не може — 403 і жодного UPDATE ролей", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantOwnerTransfer(
      await transfer(MEMBER_ID, { user_id: OWNER_ID }),
      env,
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "tenant_owner_required" });
    expect(swaps(statements)).toHaveLength(0);
    expect(journalCalls(statements)).toHaveLength(0);
  });

  it("ціль не член проєкту — 404", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantOwnerTransfer(
      await transfer(OWNER_ID, { user_id: 4242 }),
      env,
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "target_not_a_member" });
    expect(swaps(statements)).toHaveLength(0);
  });

  it("ціль уже власник — 409", async () => {
    const { env, statements } = makeDb({ roles: { [OWNER_ID]: "owner", [ADMIN_ID]: "owner" } });

    const response = await handleTenantOwnerTransfer(
      await transfer(OWNER_ID, { user_id: ADMIN_ID }),
      env,
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "target_is_owner" });
    expect(swaps(statements)).toHaveLength(0);
  });

  it("передати собі — 409, а не мовчазний успіх", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantOwnerTransfer(
      await transfer(OWNER_ID, { user_id: OWNER_ID }),
      env,
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "same_user" });
    expect(swaps(statements)).toHaveLength(0);
  });

  it("у головному проєкті власності немає — 409", async () => {
    const { env, statements } = makeDb({ key: "main" });

    const response = await handleTenantOwnerTransfer(
      await request("/api/user/tenant/owner", OWNER_ID, {
        method: "PUT",
        body: { user_id: MEMBER_ID },
        startParam: null,
      }),
      env,
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "cannot_transfer_main" });
    expect(swaps(statements)).toHaveLength(0);
  });

  it("без підпису — 401", async () => {
    const { env } = makeDb();

    const response = await handleTenantOwnerTransfer(
      await transfer(OWNER_ID, { user_id: MEMBER_ID }, { initData: null }),
      env,
    );

    expect(response.status).toBe(401);
  });
});
