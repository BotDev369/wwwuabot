/**
 * Webhook: перевірка секрету, перехоплення `widget_query` і шлях grammY.
 *
 * @module bot-dev/src/api/controllers/telegram.controller.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../../shared/types/env";

const mocks = vi.hoisted(() => ({ widget: vi.fn(), handler: vi.fn() }));

vi.mock("../../core/widget-query", () => ({ handleWidgetQuery: mocks.widget }));
vi.mock("../../core/bot", () => ({ createBot: () => ({}) }));
// Схема журналу — окрема тема (`tables.test.ts`); тут перевіряється лише повтор.
vi.mock("@wwwuabot/shared/database/ensure-tables", () => ({
  ensureTables: async () => undefined,
}));
vi.mock("grammy", () => ({
  webhookCallback: () => mocks.handler,
}));

const { handleTelegramWebhook } = await import("./telegram.controller");

function request(body: unknown, secret = "s3"): Request {
  return new Request("https://bot.example.com/webhook", {
    method: "POST",
    headers: { "X-Telegram-Bot-Api-Secret-Token": secret },
    body: JSON.stringify(body),
  });
}

/** D1-двійник журналу: `INSERT OR IGNORE` / `DELETE` за `update_id`, чистка — порожня. */
function journalDb(): D1Database {
  const seen = new Set<number>();
  return {
    prepare(sql: string) {
      let updateId = 0;
      const statement = {
        bind(value: number) {
          updateId = value;
          return statement;
        },
        run: async () => {
          if (sql.startsWith("DELETE")) {
            seen.delete(updateId);
            return { meta: { changes: 0 } };
          }
          if (!sql.startsWith("INSERT")) return { meta: { changes: 0 } };
          if (seen.has(updateId)) return { meta: { changes: 0 } };
          seen.add(updateId);
          return { meta: { changes: 1 } };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.handler.mockResolvedValue(new Response("ok", { status: 200 }));
});

describe("handleTelegramWebhook", () => {
  it("⛔ чужий секрет — 401", async () => {
    const env = { SECRET_TOKEN: "s3" } as Env;
    const res = await handleTelegramWebhook(request({ update_id: 1 }, "wrong"), env);
    expect(res.status).toBe(401);
  });

  it("тап у віджеті обробляється до grammY", async () => {
    const env = { SECRET_TOKEN: "s3" } as Env;
    const res = await handleTelegramWebhook(
      request({ update_id: 2, widget_query: { id: "q", data: "about" } }),
      env,
    );

    expect(mocks.widget).toHaveBeenCalledWith(env, { id: "q", data: "about" });
    expect(mocks.handler).not.toHaveBeenCalled();
    expect(res.status).toBe(200);
  });

  it("звичайний апдейт іде в grammY", async () => {
    const env = { SECRET_TOKEN: "s3" } as Env;
    const res = await handleTelegramWebhook(request({ update_id: 3, message: {} }), env);

    expect(mocks.handler).toHaveBeenCalled();
    expect(res.status).toBe(200);
  });

  it("повторний апдейт із тим самим update_id обробляється один раз", async () => {
    const env = { SECRET_TOKEN: "s3", DB: journalDb() } as unknown as Env;

    const first = await handleTelegramWebhook(request({ update_id: 10, message: {} }), env);
    const second = await handleTelegramWebhook(request({ update_id: 10, message: {} }), env);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(mocks.handler).toHaveBeenCalledTimes(1);
  });

  it("повторний тап у віджеті не надсилає другий віджет", async () => {
    const env = { SECRET_TOKEN: "s3", DB: journalDb() } as unknown as Env;
    const body = { update_id: 11, widget_query: { id: "q", data: "about" } };

    await handleTelegramWebhook(request(body), env);
    await handleTelegramWebhook(request(body), env);

    expect(mocks.widget).toHaveBeenCalledTimes(1);
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("різні update_id обробляються обидва", async () => {
    const env = { SECRET_TOKEN: "s3", DB: journalDb() } as unknown as Env;

    await handleTelegramWebhook(request({ update_id: 12, message: {} }), env);
    await handleTelegramWebhook(request({ update_id: 13, message: {} }), env);

    expect(mocks.handler).toHaveBeenCalledTimes(2);
  });

  it("⛔ збій grammY не робить retry у Telegram", async () => {
    mocks.handler.mockRejectedValue(new Error("boom"));
    const env = { SECRET_TOKEN: "s3" } as Env;
    const res = await handleTelegramWebhook(request({ update_id: 4 }), env);
    expect(res.status).toBe(200);
  });

  it("⛔ збій віджета відпускає update_id — повтор обробляється", async () => {
    mocks.widget.mockRejectedValueOnce(new Error("widget boom"));
    const env = { SECRET_TOKEN: "s3", DB: journalDb() } as unknown as Env;
    const body = { update_id: 20, widget_query: { id: "q", data: "about" } };

    // Перша спроба падає: помилка йде далі (не-200 → Telegram повторить).
    await expect(handleTelegramWebhook(request(body), env)).rejects.toThrow("widget boom");

    const retry = await handleTelegramWebhook(request(body), env);

    expect(retry.status).toBe(200);
    expect(mocks.widget).toHaveBeenCalledTimes(2);
  });

  it("⛔ збій grammY відпускає update_id — повтор доходить до обробника", async () => {
    mocks.handler.mockRejectedValueOnce(new Error("boom"));
    const env = { SECRET_TOKEN: "s3", DB: journalDb() } as unknown as Env;
    const body = { update_id: 21, message: {} };

    await handleTelegramWebhook(request(body), env);
    await handleTelegramWebhook(request(body), env);

    expect(mocks.handler).toHaveBeenCalledTimes(2);
  });
});
