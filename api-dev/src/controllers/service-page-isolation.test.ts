/**
 * Службовий рядок `community-home` не протікає: публічний маршрут віддає
 * фолбек, пошук його не індексує, списки сторінок його не показують.
 *
 * @module api-dev/src/controllers/service-page-isolation.test
 */

import { describe, expect, it } from "vitest";
import { INIT_DATA_HEADER } from "@wwwuabot/shared/security/telegram";
import { buildPageConfig, pageTemplate } from "@wwwuabot/shared/pages";
import type { Env } from "../shared/types";
import { handleScenario } from "./scenarios.controller";
import { handleUserPages } from "./pages.controller";
import { handlePlatformPagesList } from "./scenarios-admin.controller";
import { buildSearchIndex } from "../services/search/index";

const BOT_TOKEN = "123456:TEST-BOT-TOKEN";
const OWNER_ID = 500;
/** Текст, який не має права виїхати назовні жодним із шляхів. */
const SECRET_TEXT = "Перше заняття лише для учасників";

const ANNOUNCEMENT = JSON.stringify(
  buildPageConfig(pageTemplate("article"), { title: "Вітаю", body: SECRET_TEXT }),
);

const row = (slug: string, overrides: Record<string, unknown> = {}) => ({
  id: 1,
  tenant_id: 1,
  slug,
  title: "Вітаю",
  photo_url: null,
  page_data: ANNOUNCEMENT,
  template_key: "article",
  is_active: 1,
  owner_id: String(OWNER_ID),
  admin_ids: "[]",
  is_public: 1,
  viewer_ids: null,
  search_terms: "[]",
  updated_at: "2026-12-01",
  ...overrides,
});

/** Скільки б рядків не спитали — службовий рядок лежить у кожній відповіді. */
function makeDb(extraRows: Array<Record<string, unknown>> = []) {
  const rows = [row("community-home"), ...extraRows];
  const db = {
    prepare: (sql: string) => {
      const statement = {
        bind: () => statement,
        first: async () => {
          if (/PRAGMA/i.test(sql)) return null;
          if (/SELECT id FROM tenants WHERE key/.test(sql)) return { id: 1 };
          if (/FROM tenants WHERE id/.test(sql)) {
            return { id: 1, key: "main", name: "Простір", status: "active", join_mode: "open" };
          }
          return null;
        },
        all: async () => {
          // Товарів у фікстурі немає: індекс має складатися лише зі сторінок.
          if (/FROM shop_products/.test(sql)) return { results: [] };
          return { results: rows };
        },
        run: async () => ({ meta: { changes: 1 } }),
      };
      return statement;
    },
  };
  return { DB: db, BOT_TOKEN, ADMIN_TELEGRAM_ID: String(OWNER_ID) } as unknown as Env;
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

async function request(path: string, userId = OWNER_ID): Promise<Request> {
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
  return new Request(`https://api.example.com${path}`, {
    headers: { [INIT_DATA_HEADER]: params.toString() },
  });
}

describe("службовий рядок не стає сторінкою", () => {
  it("публічний маршрут за адресою оголошення віддає фолбек, а не текст", async () => {
    // Головна сторінка проєкту — єдине, що може відкритись замість нього.
    const env = makeDb([row("", { title: "Простір", page_data: null, owner_id: null })]);

    const response = await handleScenario(
      await request("/api/scenario/community-home"),
      env,
      "community-home",
    );

    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(SECRET_TEXT);
    expect(JSON.parse(text).scenario.slug).not.toBe("community-home");
  });

  it("список «мої сторінки» його не показує навіть власнику", async () => {
    const env = makeDb([row("pro-mene", { title: "Про мене", template_key: "card" })]);

    const response = await handleUserPages(await request("/api/user/pages"), env);
    const body = (await response.json()) as { pages: Array<{ slug: string }> };

    expect(body.pages.map((page) => page.slug)).toEqual(["pro-mene"]);
  });

  it("адмінський список сторінок його не показує", async () => {
    const env = makeDb([row("pro-mene", { title: "Про мене" })]);

    const response = await handlePlatformPagesList(await request("/api/admin/platform-pages"), env);
    const body = (await response.json()) as { items: Array<{ slug: string }> };

    expect(body.items.map((item) => item.slug)).toEqual(["pro-mene"]);
  });

  it("пошук його не індексує", async () => {
    const env = makeDb([
      row("pro-mene", { title: "Про мене", template_key: "card", page_data: null }),
    ]);

    const index = await buildSearchIndex(env, 1, "https://example.com");

    expect(index.entries.map((entry) => entry.slug)).toEqual(["pro-mene"]);
    expect(JSON.stringify(index)).not.toContain(SECRET_TEXT);
  });
});
