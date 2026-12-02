/**
 * Каталог і вступ (P4): безпечні поля, вступ за ключем, ліміти на людину й
 * спільноту.
 *
 * @module api-dev/src/controllers/communities.controller.test
 */

import { describe, expect, it, vi } from "vitest";
import { INIT_DATA_HEADER } from "@wwwuabot/shared/security/telegram";
import type { Env } from "../shared/types";

vi.mock("../shared/bot-identity", () => ({ readBotUsername: async () => "wwwuabot" }));

const { handleCommunitiesCatalog, handleCommunityInvite, handleCommunityJoin } =
  await import("./communities.controller");

const BOT_TOKEN = "123456:TEST-BOT-TOKEN";
const USER_ID = 777;
const TENANT_ID = 7;
/** Текст оголошення: його не має бути ні в каталозі, ні у відмові. */
const SECRET_TEXT = "Перше заняття лише для учасників";

interface Fixture {
  mode?: "open" | "request";
  /** Спільнота існує й активна. */
  tenant?: boolean;
  /** Людина вже член. */
  member?: boolean;
  userAttempts?: number;
  tenantAttempts?: number;
}

interface Captured {
  sql: string;
  binds: unknown[];
}

function makeDb(overrides: Fixture = {}) {
  const fixture: Fixture = {
    mode: "open",
    tenant: true,
    member: false,
    userAttempts: 0,
    tenantAttempts: 0,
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
          if (/SELECT id FROM tenants WHERE key/.test(sql)) return { id: TENANT_ID };
          if (/FROM tenants WHERE key/.test(sql)) {
            if (!fixture.tenant) return null;
            return {
              id: TENANT_ID,
              key: "shop",
              name: "Крамниця",
              status: "active",
              join_mode: fixture.mode,
            };
          }
          if (/FROM tenant_members WHERE tenant_id = \?/.test(sql)) {
            return fixture.member ? { present: 1 } : null;
          }
          if (/AS attempts FROM join_attempts/.test(sql)) {
            return {
              attempts: /user_id = \?/.test(sql) ? fixture.userAttempts : fixture.tenantAttempts,
            };
          }
          if (/FROM access_requests/.test(sql)) return null;
          return null;
        },
        all: async () => {
          if (/FROM contacts c/.test(sql)) {
            return { results: [{ tenant_id: TENANT_ID, total: 2 }] };
          }
          if (/FROM tenant_features/.test(sql)) {
            return { results: [{ tenant_id: TENANT_ID, feature_key: "shops" }] };
          }
          if (/FROM tenants t/.test(sql)) {
            return {
              results: [
                {
                  id: TENANT_ID,
                  key: "shop",
                  name: "Крамниця",
                  join_mode: fixture.mode,
                  members: 3,
                  member: fixture.member ? 1 : 0,
                },
              ],
            };
          }
          return { results: [] };
        },
        run: async () => ({ meta: { changes: 1 } }),
      };
      return statement;
    },
  };

  return {
    env: { DB: db, BOT_TOKEN, ADMIN_TELEGRAM_ID: "999" } as unknown as Env,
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

async function request(
  path: string,
  options: { userId?: number | null; body?: unknown; method?: string } = {},
): Promise<Request> {
  const headers = new Headers();
  const userId = options.userId === undefined ? USER_ID : options.userId;
  if (userId !== null) {
    const params = new URLSearchParams({
      auth_date: String(Math.floor(Date.now() / 1000)),
      user: JSON.stringify({ id: userId, first_name: "Тест" }),
    });
    const checkString = [...params.entries()]
      .map(([k, v]) => `${k}=${v}`)
      .sort()
      .join("\n");
    const secret = await hmac(new TextEncoder().encode("WebAppData"), BOT_TOKEN);
    params.set("hash", toHex(await hmac(secret, checkString)));
    headers.set(INIT_DATA_HEADER, params.toString());
  }
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  return new Request(`https://api.example.com${path}`, {
    method: options.method ?? (options.body === undefined ? "GET" : "POST"),
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
}

const writes = (statements: Captured[], pattern: RegExp) =>
  statements.filter((item) => pattern.test(item.sql));

describe("каталог спільнот", () => {
  it("віддає назву, кількість людей і фічі — і жодного слова оголошення", async () => {
    const { env, statements } = makeDb({ member: true });

    const response = await handleCommunitiesCatalog(await request("/api/user/communities"), env);

    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(SECRET_TEXT);
    // Каталог не читає сторінок узагалі: протікання неможливе за побудовою.
    expect(statements.some((item) => /platform_pages/.test(item.sql))).toBe(false);

    const body = JSON.parse(text) as {
      communities: Array<Record<string, unknown> & { features: string[] }>;
    };
    const community = body.communities[0];
    expect(community.key).toBe("shop");
    expect(community.name).toBe("Крамниця");
    expect(community.mode).toBe("open");
    expect(community.members).toBe(3);
    expect(community.member).toBe(true);
    // Поля рівно ті, що дозволені: дані картки (опис, ціна, обкладинка) — так,
    // текст оголошення й дані людей — ні.
    expect(Object.keys(community).sort()).toEqual(
      [
        "cover",
        "description",
        "features",
        "invited",
        "key",
        "member",
        "members",
        "mode",
        "name",
        "owner",
        "price",
        "rating",
        "reviews",
      ].sort(),
    );
  });

  it("вимкнена власником фіча з каталогу зникає", async () => {
    const { env } = makeDb();

    const response = await handleCommunitiesCatalog(await request("/api/user/communities"), env);

    const body = (await response.json()) as { communities: Array<{ features: string[] }> };
    // Вимкнені «Крамниці» зникають, а решта лишається: тест падає, якщо фільтр
    // зняти (тоді «Крамниці» знову в списку).
    expect(body.communities[0].features).not.toContain("Крамниці");
    expect(body.communities[0].features).toContain("Трекери");
  });

  it("без підпису каталог не віддається", async () => {
    const { env, statements } = makeDb();

    const response = await handleCommunitiesCatalog(
      await request("/api/user/communities", { userId: null }),
      env,
    );

    expect(response.status).toBe(401);
    expect(statements).toHaveLength(0);
  });
});

describe("вступ одним дотиком", () => {
  it("відкрита спільнота впускає одразу й пише членство", async () => {
    const { env, statements } = makeDb({ mode: "open" });

    const response = await handleCommunityJoin(
      await request("/api/user/communities/join", { body: { key: "shop" } }),
      env,
    );

    expect(response.status).toBe(200);
    expect(((await response.json()) as { status: string }).status).toBe("member");
    expect(writes(statements, /INSERT OR IGNORE INTO tenant_members/)).toHaveLength(1);
    expect(writes(statements, /INSERT INTO join_attempts/)).toHaveLength(1);
  });

  it("спільнота в режимі прохання не дає членства", async () => {
    const { env, statements } = makeDb({ mode: "request" });

    const response = await handleCommunityJoin(
      await request("/api/user/communities/join", { body: { key: "shop" } }),
      env,
    );

    expect(response.status).toBe(200);
    expect(((await response.json()) as { status: string }).status).toBe("requested");
    expect(writes(statements, /INSERT OR IGNORE INTO tenant_members/)).toHaveLength(0);
    expect(writes(statements, /INSERT INTO access_requests/)).toHaveLength(1);
  });

  it("ліміт людини: шоста спроба — 429 і жодного запису", async () => {
    const { env, statements } = makeDb({ userAttempts: 5 });

    const response = await handleCommunityJoin(
      await request("/api/user/communities/join", { body: { key: "shop" } }),
      env,
    );

    expect(response.status).toBe(429);
    const body = (await response.json()) as { error: string; scope: string };
    expect(body.error).toBe("join_rate_limited");
    expect(body.scope).toBe("user");
    expect(writes(statements, /INSERT INTO join_attempts/)).toHaveLength(0);
    expect(writes(statements, /INSERT OR IGNORE INTO tenant_members/)).toHaveLength(0);
  });

  it("ліміт спільноти: 51-ша спроба — 429 із поясненням", async () => {
    const { env } = makeDb({ tenantAttempts: 50 });

    const response = await handleCommunityJoin(
      await request("/api/user/communities/join", { body: { key: "shop" } }),
      env,
    );

    expect(response.status).toBe(429);
    expect(((await response.json()) as { scope: string }).scope).toBe("community");
  });

  it("членство вже є — без спроби й без ліміту", async () => {
    const { env, statements } = makeDb({ member: true, userAttempts: 99 });

    const response = await handleCommunityJoin(
      await request("/api/user/communities/join", { body: { key: "shop" } }),
      env,
    );

    expect(response.status).toBe(200);
    expect(((await response.json()) as { created: boolean }).created).toBe(false);
    expect(writes(statements, /INSERT INTO join_attempts/)).toHaveLength(0);
  });

  it("невідомий ключ — 404, головний простір — 404", async () => {
    const missing = makeDb({ tenant: false });
    const notFound = await handleCommunityJoin(
      await request("/api/user/communities/join", { body: { key: "nope" } }),
      missing.env,
    );
    expect(notFound.status).toBe(404);

    const main = makeDb();
    const mainSpace = await handleCommunityJoin(
      await request("/api/user/communities/join", { body: { key: "main" } }),
      main.env,
    );
    expect(mainSpace.status).toBe(404);
  });

  it("запрошення дає лише учасник — зовнішній не водить людей у чужий простір", async () => {
    const { env, statements } = makeDb({ member: false });

    const response = await handleCommunityInvite(
      await request("/api/user/communities/invite", { body: { key: "shop" } }),
      env,
    );

    expect(response.status).toBe(403);
    expect(((await response.json()) as { error: string }).error).toBe("tenant_member_required");
    expect(writes(statements, /INSERT INTO contacts/)).toHaveLength(0);
  });

  it("учасник дістає лінк із ключем спільноти й кількістю запрошених", async () => {
    const { env } = makeDb({ member: true });

    const response = await handleCommunityInvite(
      await request("/api/user/communities/invite", { body: { key: "shop" } }),
      env,
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { deepLink: string; invited: number; key: string };
    expect(body.key).toBe("shop");
    expect(body.deepLink).toMatch(/^https:\/\/t\.me\/wwwuabot\?start=p_shop_inv-/);
    expect(body.invited).toBe(2);
  });

  it("запрошення в невідому спільноту — 404, а не порожній слот", async () => {
    const { env, statements } = makeDb({ member: true, tenant: false });

    const response = await handleCommunityInvite(
      await request("/api/user/communities/invite", { body: { key: "nope" } }),
      env,
    );

    expect(response.status).toBe(404);
    expect(writes(statements, /INSERT INTO contacts/)).toHaveLength(0);
  });

  it("без підпису — 401, навіть із правильним ключем", async () => {
    const { env } = makeDb();

    const response = await handleCommunityJoin(
      await request("/api/user/communities/join", { userId: null, body: { key: "shop" } }),
      env,
    );

    expect(response.status).toBe(401);
  });
});
