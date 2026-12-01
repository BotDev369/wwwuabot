/**
 * Тариф як дозвіл власника (D42): власник і наглядач проходять, член — `403`.
 *
 * @module api-dev/src/controllers/tenant-tariff.controller.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "../shared/types";
import { INIT_DATA_HEADER } from "@wwwuabot/shared/security/telegram";
import { handleTenantMembersList, handleTenantTariffUpdate } from "./tenant-tariff.controller";

const BOT_TOKEN = "123456:TEST-BOT-TOKEN";
const TENANT_KEY = "shop";
const OWNER_ID = 500;
const MEMBER_ID = 777;
const ADMIN_ID = 999;

interface Fixture {
  /** Хто робить запит: власник проєкту? */
  owner?: boolean;
  /** Чи автор запиту взагалі є членом проєкту. */
  actorMember?: boolean;
  /** Чи ціль тарифу є членом проєкту. */
  targetMember?: boolean;
  /** Учасники для списку власника. */
  members?: Array<{
    user_id: number;
    role: string;
    first_name: string;
    last_name: string;
    username: string | null;
    tariff: string;
  }>;
  tenant?: {
    id: number;
    key: string;
    name: string;
    status: string;
    join_mode: string | null;
  } | null;
}

interface Captured {
  sql: string;
  binds: unknown[];
}

function makeDb(overrides: Fixture = {}) {
  const fixture: Fixture = {
    owner: true,
    actorMember: true,
    targetMember: true,
    tenant: { id: 7, key: TENANT_KEY, name: "Shop", status: "active", join_mode: "open" },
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
          // Роль запитує лише гейт — саме її відсутність/наявність міняє вирок.
          if (/role = 'owner'/.test(sql)) return fixture.owner ? { present: 1 } : null;
          if (/FROM tenant_members WHERE tenant_id/.test(sql)) {
            const [, userId] = record.binds as number[];
            const member = userId === OWNER_ID ? fixture.actorMember : fixture.targetMember;
            return member ? { present: 1 } : null;
          }
          return null;
        },
        all: async () => ({ results: fixture.members ?? [] }),
        run: async () => ({ meta: { changes: 1 } }),
      };
      return statement;
    },
  };

  return {
    env: {
      DB: db,
      BOT_TOKEN,
      ADMIN_TELEGRAM_ID: String(ADMIN_ID),
    } as unknown as Env,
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

async function signedInitData(userId: number): Promise<string> {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    start_param: `p_${TENANT_KEY}`,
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

async function request(userId: number, body: unknown, initData?: string): Promise<Request> {
  const headers = new Headers({ "Content-Type": "application/json" });
  const signed = initData ?? (await signedInitData(userId));
  if (signed !== "none") headers.set(INIT_DATA_HEADER, signed);
  return new Request("https://api.example.com/api/user/tenant/tariff", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

const tariffWrites = (statements: Captured[]) =>
  statements.filter((item) => /^UPDATE users SET tariff/.test(item.sql.trim()));

describe("тариф учасника проєкту", () => {
  it("власник проєкту міняє тариф члену", async () => {
    const { env, statements } = makeDb({ owner: true });

    const response = await handleTenantTariffUpdate(
      await request(OWNER_ID, { user_id: MEMBER_ID, tariff: "pro" }),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      tenant_id: 7,
      user_id: MEMBER_ID,
      tariff: "pro",
    });
    expect(tariffWrites(statements)).toHaveLength(1);
    expect(tariffWrites(statements)[0].binds).toEqual(["pro", MEMBER_ID]);
    // Дозвіл питали саме в ролі — джерело істини одне.
    expect(statements.some((item) => /role = 'owner'/.test(item.sql))).toBe(true);
  });

  it("звичайний член проєкту дістає 403 і нічого не пише", async () => {
    const { env, statements } = makeDb({ owner: false, actorMember: true });

    const response = await handleTenantTariffUpdate(
      await request(MEMBER_ID, { user_id: MEMBER_ID, tariff: "pro" }),
      env,
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "tenant_owner_required" });
    expect(tariffWrites(statements)).toHaveLength(0);
  });

  it("чужа людина поза проєктом дістає 403", async () => {
    const { env, statements } = makeDb({ owner: false, actorMember: false });

    const response = await handleTenantTariffUpdate(
      await request(1234, { user_id: MEMBER_ID, tariff: "pro" }),
      env,
    );

    expect(response.status).toBe(403);
    expect(tariffWrites(statements)).toHaveLength(0);
  });

  it("наглядач платформи проходить навіть без рядка owner (безпечний дефолт)", async () => {
    const { env, statements } = makeDb({ owner: false, actorMember: false });

    const response = await handleTenantTariffUpdate(
      await request(ADMIN_ID, { user_id: MEMBER_ID, tariff: "free" }),
      env,
    );

    expect(response.status).toBe(200);
    expect(tariffWrites(statements)).toHaveLength(1);
  });

  it("ціль поза проєктом — 404, а не тихий UPDATE", async () => {
    const { env, statements } = makeDb({ targetMember: false });

    const response = await handleTenantTariffUpdate(
      await request(OWNER_ID, { user_id: 4242, tariff: "pro" }),
      env,
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_a_member" });
    expect(tariffWrites(statements)).toHaveLength(0);
  });

  it("невідомий тариф не пишеться", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantTariffUpdate(
      await request(OWNER_ID, { user_id: MEMBER_ID, tariff: "gold" }),
      env,
    );

    expect(response.status).toBe(400);
    expect(tariffWrites(statements)).toHaveLength(0);
  });

  it("без підпису — 401, навіть для власника", async () => {
    const { env, statements } = makeDb();

    const response = await handleTenantTariffUpdate(
      await request(OWNER_ID, { user_id: MEMBER_ID, tariff: "pro" }, "none"),
      env,
    );

    expect(response.status).toBe(401);
    expect(tariffWrites(statements)).toHaveLength(0);
  });
});

describe("список учасників проєкту", () => {
  const members = [
    {
      user_id: OWNER_ID,
      role: "owner",
      first_name: "Власник",
      last_name: "",
      username: "owner",
      tariff: "pro",
    },
    {
      user_id: MEMBER_ID,
      role: "member",
      first_name: "Член",
      last_name: "",
      username: null,
      tariff: "free",
    },
  ];

  async function getMembers(userId: number) {
    const headers = new Headers();
    if (userId > 0) headers.set(INIT_DATA_HEADER, await signedInitData(userId));
    return new Request("https://api.example.com/api/user/tenant/members", { headers });
  }

  it("власник бачить учасників із тарифами", async () => {
    const { env } = makeDb({ owner: true, members });

    const response = await handleTenantMembersList(await getMembers(OWNER_ID), env);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      tenant: { id: 7, name: "Shop" },
      members,
    });
  });

  it("звичайний член не бачить списку — 403 без даних", async () => {
    const { env, statements } = makeDb({ owner: false, members });

    const response = await handleTenantMembersList(await getMembers(MEMBER_ID), env);

    expect(response.status).toBe(403);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toEqual({ error: "tenant_owner_required" });
    expect(body.members).toBeUndefined();
    // Гейт стоїть до читання списку: жодного SELECT по учасниках.
    expect(statements.some((item) => /FROM tenant_members m/.test(item.sql))).toBe(false);
  });

  it("без підпису список не віддається", async () => {
    const { env } = makeDb({ owner: true, members });

    const response = await handleTenantMembersList(await getMembers(-1), env);

    expect(response.status).toBe(401);
  });
});
