/**
 * Відгуки спільноти (P6): читає будь-хто з підписом, пише лише учасник — і
 * жодного відгуку ззовні спільноти.
 *
 * @module api-dev/src/controllers/community-reviews.controller.test
 */

import { describe, expect, it, vi } from "vitest";
import { INIT_DATA_HEADER } from "@wwwuabot/shared/security/telegram";
import type { Env } from "../shared/types";

vi.mock("../shared/bot-identity", () => ({ readBotUsername: async () => "wwwuabot" }));

const { handleCommunityReviewSave, handleCommunityReviews } =
  await import("./community-reviews.controller");

const BOT_TOKEN = "123456:TEST-BOT-TOKEN";
const USER_ID = 777;
const TENANT_ID = 7;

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
  options: { userId?: number | null; body?: unknown } = {},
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
    method: options.body === undefined ? "GET" : "POST",
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
}

function makeEnv(overrides: { tenant?: boolean; member?: boolean } = {}) {
  const fixture = { tenant: true, member: true, ...overrides };
  const captured: { sql: string; binds: unknown[] }[] = [];
  const db = {
    prepare: (sql: string) => {
      const record = { sql, binds: [] as unknown[] };
      captured.push(record);
      const statement = {
        bind: (...args: unknown[]) => {
          record.binds = args;
          return statement;
        },
        first: async () => {
          if (/PRAGMA|table_info/i.test(sql)) return null;
          if (/FROM tenants WHERE key/.test(sql)) {
            if (!fixture.tenant) return null;
            return {
              id: TENANT_ID,
              key: "mandry",
              name: "Мандрівники",
              status: "active",
              join_mode: "open",
            };
          }
          if (/FROM tenant_members WHERE tenant_id/.test(sql)) {
            return fixture.member ? { present: 1 } : null;
          }
          if (/AVG\(rating\)/.test(sql)) return { average: 4.5, count: 2 };
          return null;
        },
        all: async () => {
          if (/FROM community_reviews/.test(sql)) {
            return {
              results: [
                {
                  id: 1,
                  rating: 5,
                  body: "Добре",
                  created_at: "2026-11-02 09:00:00",
                  first_name: "Оксана",
                  last_name: null,
                  username: null,
                  platform_username: null,
                  photo_url: null,
                },
              ],
            };
          }
          return { results: [] };
        },
        run: async () => ({ success: true }),
      };
      return statement;
    },
  };
  return { env: { DB: db, BOT_TOKEN, ADMIN_TELEGRAM_ID: "999" } as unknown as Env, captured };
}

describe("відгуки спільноти", () => {
  it("без підпису — 401", async () => {
    const { env } = makeEnv();

    const response = await handleCommunityReviews(
      await request("/api/user/communities/reviews?key=mandry", { userId: null }),
      env,
    );

    expect(response.status).toBe(401);
  });

  it("невідома спільнота — 404, а не порожні зірки", async () => {
    const { env } = makeEnv({ tenant: false });

    const response = await handleCommunityReviews(
      await request("/api/user/communities/reviews?key=mandry"),
      env,
    );

    expect(response.status).toBe(404);
  });

  it("віддає середнє й відгуки", async () => {
    const { env } = makeEnv();

    const response = await handleCommunityReviews(
      await request("/api/user/communities/reviews?key=mandry"),
      env,
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { average: number; count: number; reviews: unknown[] };
    expect(body.average).toBe(4.5);
    expect(body.count).toBe(2);
    expect(body.reviews).toHaveLength(1);
  });

  it("оцінка ззовні спільноти — 403", async () => {
    const { env } = makeEnv({ member: false });

    const response = await handleCommunityReviewSave(
      await request("/api/user/communities/reviews", { body: { key: "mandry", rating: 5 } }),
      env,
    );

    expect(response.status).toBe(403);
  });

  it("оцінка поза 1–5 — 400", async () => {
    const { env } = makeEnv();

    const response = await handleCommunityReviewSave(
      await request("/api/user/communities/reviews", { body: { key: "mandry", rating: 9 } }),
      env,
    );

    expect(response.status).toBe(400);
  });

  it("учасник пише відгук, і той зберігається", async () => {
    const { env, captured } = makeEnv();

    const response = await handleCommunityReviewSave(
      await request("/api/user/communities/reviews", {
        body: { key: "mandry", rating: 5, body: "  Найкращі маршрути  " },
      }),
      env,
    );

    expect(response.status).toBe(200);
    const upsert = captured.find((item) => /INSERT INTO community_reviews/.test(item.sql));
    expect(upsert?.binds).toEqual([TENANT_ID, USER_ID, 5, "Найкращі маршрути"]);
  });
});
