/**
 * Головна спільноти: хто бачить оголошення й хто його пише (P2). Гість дістає
 * `403` від резолвера проєкту ще до контролера (`shared/tenant.ts`) — тут
 * перевіряємо, що контролер цю відмову не обходить.
 *
 * @module api-dev/src/controllers/community.controller.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "../shared/types";
import { buildPageConfig, pageTemplate } from "@wwwuabot/shared/pages";
import { INIT_DATA_HEADER } from "@wwwuabot/shared/security/telegram";
import {
  handleCommunityAnnouncementUpdate,
  handleCommunityFeatureUpdate,
  handleCommunityFeatures,
  handleCommunityHome,
} from "./community.controller";

const BOT_TOKEN = "123456:TEST-BOT-TOKEN";
const ADMIN_ID = 999;
const MEMBER_ID = 777;

interface Fixture {
  /** Чи автор запиту — власник спільноти. */
  owner?: boolean;
  /** Рядок оголошення в `platform_pages`. */
  page?: { page_data: string | null; updated_at: string | null } | null;
}

interface Captured {
  sql: string;
  binds: unknown[];
}

/**
 * Оголошення в тому вигляді, у якому його кладе сам сервіс: той самий шаблон,
 * той самий `buildPageConfig`, тож тест не тримає другої копії каркаса.
 */
const PAGE_DATA = JSON.stringify(
  buildPageConfig(pageTemplate("article"), {
    title: "Вітаю у спільноті",
    body: "Перше заняття в четвер.",
  }),
);

function makeDb(overrides: Fixture = {}) {
  const fixture: Fixture = { owner: false, page: null, ...overrides };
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
          if (/FROM tenants WHERE id/.test(sql)) {
            return { id: 1, key: "main", name: "Простір", status: "active", join_mode: "open" };
          }
          if (/role = 'owner'/.test(sql)) return fixture.owner ? { present: 1 } : null;
          if (/FROM platform_pages/.test(sql)) return fixture.page;
          return null;
        },
        all: async () => ({ results: [] }),
        run: async () => {
          if (/INSERT INTO platform_pages/.test(sql)) {
            fixture.page = { page_data: String(record.binds[3]), updated_at: "now" };
          }
          return { meta: { changes: 1 } };
        },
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

async function signedInitData(userId: number): Promise<string> {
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
  return params.toString();
}

async function request(
  userId: number | null,
  path: string,
  method: "GET" | "PUT",
  body?: unknown,
): Promise<Request> {
  const headers = new Headers();
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (userId !== null) headers.set(INIT_DATA_HEADER, await signedInitData(userId));
  return new Request(`https://api.example.com${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const pageWrites = (statements: Captured[]) =>
  statements.filter((item) => /INSERT INTO platform_pages/.test(item.sql));

describe("головна спільноти", () => {
  it("учасник бачить оголошення власника", async () => {
    const { env } = makeDb({ page: { page_data: PAGE_DATA, updated_at: "2026-12-01" } });

    const response = await handleCommunityHome(
      await request(MEMBER_ID, "/api/user/community", "GET"),
      env,
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      member: boolean;
      owner: boolean;
      announcement: { title: string; body: string } | null;
    };
    expect(body.member).toBe(true);
    expect(body.owner).toBe(false);
    expect(body.announcement).toEqual({
      title: "Вітаю у спільноті",
      body: "Перше заняття в четвер.",
      updatedAt: "2026-12-01",
    });
  });

  it("порожня таблиця — це «власник ще не писав», а не помилка", async () => {
    const { env } = makeDb({ page: null });

    const response = await handleCommunityHome(
      await request(MEMBER_ID, "/api/user/community", "GET"),
      env,
    );

    expect(response.status).toBe(200);
    expect(((await response.json()) as { announcement: unknown }).announcement).toBeNull();
  });

  it("без підпису — 401 і жодного читання сторінки", async () => {
    const { env, statements } = makeDb();

    const response = await handleCommunityHome(
      await request(null, "/api/user/community", "GET"),
      env,
    );

    expect(response.status).toBe(401);
    expect(statements.some((item) => /FROM platform_pages/.test(item.sql))).toBe(false);
  });
});

describe("оголошення пише лише власник", () => {
  it("власник платформи зберігає текст у platform_pages", async () => {
    const { env, statements } = makeDb({ owner: false });

    const response = await handleCommunityAnnouncementUpdate(
      await request(ADMIN_ID, "/api/user/community/announcement", "PUT", {
        title: "Вітаю у спільноті",
        body: "Перше заняття в четвер.",
      }),
      env,
    );

    expect(response.status).toBe(200);
    const writes = pageWrites(statements);
    expect(writes).toHaveLength(1);
    // Тенант і адреса — частина ключа: чуже оголошення не перезаписати.
    expect(writes[0].binds.slice(0, 2)).toEqual([1, "community-home"]);
    expect(String(writes[0].binds[3])).toContain("Перше заняття в четвер.");
  });

  it("власник спільноти за роллю теж проходить", async () => {
    const { env } = makeDb({ owner: true });

    const response = await handleCommunityAnnouncementUpdate(
      await request(MEMBER_ID, "/api/user/community/announcement", "PUT", {
        title: "Так",
        body: "",
      }),
      env,
    );

    expect(response.status).toBe(200);
  });

  it("звичайний учасник дістає 403 і нічого не пише", async () => {
    const { env, statements } = makeDb({ owner: false });

    const response = await handleCommunityAnnouncementUpdate(
      await request(MEMBER_ID, "/api/user/community/announcement", "PUT", { title: "Ні" }),
      env,
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "tenant_owner_required" });
    expect(pageWrites(statements)).toHaveLength(0);
  });

  it("текст довший за стелю шаблону не пишеться", async () => {
    const { env, statements } = makeDb({ owner: true });

    const response = await handleCommunityAnnouncementUpdate(
      await request(MEMBER_ID, "/api/user/community/announcement", "PUT", {
        title: "Заголовок",
        body: "я".repeat(4001),
      }),
      env,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "announcement_too_long" });
    expect(pageWrites(statements)).toHaveLength(0);
  });
});

/** Записи в `tenant_features`; `CREATE`/`SELECT` від `ensureTables` — не записи. */
const featureWrites = (statements: Captured[]) =>
  statements.filter(
    (item) => /tenant_features/.test(item.sql) && /^(INSERT|DELETE|UPDATE)/.test(item.sql.trim()),
  );

describe("фічі спільноти", () => {
  it("власник бачить перелік без закріплених розділів", async () => {
    const { env } = makeDb({ owner: true });

    const response = await handleCommunityFeatures(
      await request(MEMBER_ID, "/api/user/community/features", "GET"),
      env,
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { features: Array<{ key: string; enabled: boolean }> };
    const keys = body.features.map((feature) => feature.key);
    expect(keys).toContain("shops");
    expect(keys).not.toContain("project");
    expect(body.features.every((feature) => feature.enabled)).toBe(true);
  });

  it("звичайний учасник не бачить переліку", async () => {
    const { env } = makeDb({ owner: false });

    const response = await handleCommunityFeatures(
      await request(MEMBER_ID, "/api/user/community/features", "GET"),
      env,
    );

    expect(response.status).toBe(403);
  });

  it("вимкнення фічі заводить виняток, а не пише «так»", async () => {
    const { env, statements } = makeDb({ owner: true });

    const response = await handleCommunityFeatureUpdate(
      await request(MEMBER_ID, "/api/user/community/features", "PUT", {
        feature: "shops",
        enabled: false,
      }),
      env,
    );

    expect(response.status).toBe(200);
    const writes = featureWrites(statements);
    expect(writes).toHaveLength(1);
    expect(writes[0].binds).toEqual([1, "shops"]);
    // Нуль — у самому SQL, а не в параметрі: «вимкнено» не може приїхати ззовні.
    expect(writes[0].sql).toContain("VALUES (?, ?, 0)");
  });

  it("увімкнення прибирає рядок — типове «так» живе у відсутності", async () => {
    const { env, statements } = makeDb({ owner: true });

    const response = await handleCommunityFeatureUpdate(
      await request(MEMBER_ID, "/api/user/community/features", "PUT", {
        feature: "shops",
        enabled: true,
      }),
      env,
    );

    expect(response.status).toBe(200);
    expect(
      featureWrites(statements).some((item) => /^DELETE FROM tenant_features/.test(item.sql)),
    ).toBe(true);
  });

  it("закріплений розділ не вимикається навіть власником", async () => {
    const { env, statements } = makeDb({ owner: true });

    const response = await handleCommunityFeatureUpdate(
      await request(MEMBER_ID, "/api/user/community/features", "PUT", {
        feature: "project",
        enabled: false,
      }),
      env,
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "feature_locked" });
    expect(featureWrites(statements)).toHaveLength(0);
  });

  it("ключа поза реєстром не існує — 400, а не тихе створення", async () => {
    const { env, statements } = makeDb({ owner: true });

    const response = await handleCommunityFeatureUpdate(
      await request(MEMBER_ID, "/api/user/community/features", "PUT", {
        feature: "shops2",
        enabled: false,
      }),
      env,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "unknown_feature" });
    expect(featureWrites(statements)).toHaveLength(0);
  });
});
