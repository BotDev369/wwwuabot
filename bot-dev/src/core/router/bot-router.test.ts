/**
 * Роутер бота: `/start` і payload, callback як ключ, текст як ключ, відмова.
 *
 * @module bot-dev/src/core/router/bot-router.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppContext } from "../../shared/types/env";

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  render: vi.fn(),
  hasAccess: vi.fn(),
  denied: vi.fn(),
  invite: vi.fn(),
  contactFlow: vi.fn(),
  contactCallback: vi.fn(),
  deleteIncoming: vi.fn(),
  words: vi.fn(),
  cart: vi.fn(),
  featureEnabled: vi.fn(),
  pickTenant: vi.fn(),
  rememberTenant: vi.fn(),
  contactApply: vi.fn(),
  tenantRequest: vi.fn(),
}));

vi.mock("../../repositories/scenario.repository", () => ({
  ScenarioRepository: class {
    findByLookup = mocks.find;
  },
}));
vi.mock("../../shared/utils/scenario-screen", () => ({ renderScenario: mocks.render }));
vi.mock("@wwwuabot/shared/security/access", () => ({ hasAccess: mocks.hasAccess }));
vi.mock("../../modules/access/denied", () => ({ showAccessDenied: mocks.denied }));
vi.mock("../../modules/contacts/invite-screen", () => ({ showInviteScreen: mocks.invite }));
vi.mock("../../modules/contacts/contact-link", () => ({
  applyContactPayload: (...args: unknown[]) => mocks.contactApply(...args),
}));
vi.mock("../../modules/access/tenant-request", () => ({
  TENANT_REQUEST_PREFIX: "tenant:request:",
  handleTenantRequestCallback: vi.fn(async () => false),
  showTenantRequest: (...args: unknown[]) => mocks.tenantRequest(...args),
}));
vi.mock("../../modules/access/contact/reply", () => ({ handleContactFlow: mocks.contactFlow }));
vi.mock("../../modules/access/contact/panel", () => ({
  handleContactCallback: mocks.contactCallback,
}));
vi.mock("../../shared/utils/message", () => ({
  deleteIncomingMessage: mocks.deleteIncoming,
}));
vi.mock("../../modules/search/words.handler", () => ({ handleWords: mocks.words }));
vi.mock("../../modules/search/cart.handler", () => ({ handleCartCallback: mocks.cart }));
vi.mock("@wwwuabot/shared/features", () => ({ isFeatureEnabled: mocks.featureEnabled }));

const { botRouter } = await import("./bot-router");

const SCENARIO = { id: 1, lookup: "/start", kind: "widget" };

function context(overrides: Record<string, unknown> = {}): AppContext {
  return {
    env: { DB: {}, ADMIN_TELEGRAM_ID: "1" },
    user: { user_id: 7 },
    ...overrides,
  } as unknown as AppContext;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.hasAccess.mockReturnValue(true);
  mocks.find.mockResolvedValue(SCENARIO);
  mocks.render.mockResolvedValue(true);
  mocks.invite.mockResolvedValue(true);
  mocks.denied.mockResolvedValue(true);
  mocks.contactFlow.mockResolvedValue(false);
  mocks.contactCallback.mockResolvedValue(false);
  mocks.words.mockResolvedValue(true);
  mocks.cart.mockResolvedValue(true);
  mocks.featureEnabled.mockResolvedValue(true);
  mocks.pickTenant.mockResolvedValue(null);
  mocks.rememberTenant.mockResolvedValue(undefined);
  mocks.contactApply.mockResolvedValue({ kind: "unknown" });
  mocks.tenantRequest.mockResolvedValue(true);
});

vi.mock("../../shared/tenant-context", () => ({
  tenantForUser: async () => ({ id: 1, key: "main", name: "main" }),
  defaultTenant: async () => ({ id: 1, key: "main", name: "main" }),
  rememberTenant: mocks.rememberTenant,
  pickTenant: mocks.pickTenant,
}));
describe("botRouter", () => {
  it("/start без payload відкриває `/start`", async () => {
    await botRouter(context({ message: { text: "/start", message_id: 3 } }));

    expect(mocks.find).toHaveBeenCalledWith("/start", 1);
    expect(mocks.render).toHaveBeenCalledWith(expect.anything(), SCENARIO, undefined);
  });

  it("/start з payload відкриває вид документа", async () => {
    await botRouter(context({ message: { text: "/start about", message_id: 3 } }));

    // `about` — не окремий сценарій, а вид головного віджета.
    expect(mocks.find).toHaveBeenCalledWith("/start", 1);
    expect(mocks.render).toHaveBeenCalledWith(expect.anything(), SCENARIO, "about");
  });

  it("тап кошика — дія, а не ключ сценарію", async () => {
    await botRouter(
      context({
        callbackQuery: { data: "cart:add:12", message: { message_id: 9 } },
      }),
    );

    expect(mocks.cart).toHaveBeenCalled();
    expect(mocks.find).not.toHaveBeenCalled();
    // Головний проєкт не платить за перемикачі: рядка `tenant_id` немає.
    expect(mocks.featureEnabled).not.toHaveBeenCalled();
  });

  it("вимкнені «Крамниці» забирають і кошик у боті", async () => {
    mocks.featureEnabled.mockResolvedValue(false);

    await botRouter(
      context({
        callbackQuery: { data: "cart:add:12", message: { message_id: 9 } },
        user: { user_id: 7, tenant_id: 7 },
      }),
    );

    expect(mocks.featureEnabled).toHaveBeenCalledWith(expect.anything(), 7, "shops");
    expect(mocks.cart).not.toHaveBeenCalled();
    expect(mocks.find).not.toHaveBeenCalled();
  });

  it("callback_data виду теж веде в головний документ", async () => {
    await botRouter(context({ callbackQuery: { data: "about" } }));
    expect(mocks.find).toHaveBeenCalledWith("/start", 1);
    expect(mocks.render).toHaveBeenCalledWith(expect.anything(), SCENARIO, "about");
  });

  it("довільний ключ лишається окремим сценарієм", async () => {
    await botRouter(context({ callbackQuery: { data: "secret" } }));
    expect(mocks.find).toHaveBeenCalledWith("secret", 1);
    expect(mocks.render).toHaveBeenCalledWith(expect.anything(), SCENARIO, undefined);
  });

  it("текст шукається як є", async () => {
    await botRouter(context({ message: { text: "Сервіси", message_id: 3 } }));
    expect(mocks.find).toHaveBeenCalledWith("Сервіси", 1);
  });

  it("невідомий ключ зносить повідомлення", async () => {
    mocks.find.mockResolvedValue(null);
    await botRouter(context({ message: { text: "нема", message_id: 3 } }));

    expect(mocks.render).not.toHaveBeenCalled();
    expect(mocks.deleteIncoming).toHaveBeenCalled();
  });

  it("без допуску показує відмову", async () => {
    mocks.hasAccess.mockReturnValue(false);
    await botRouter(context({ message: { text: "/start", message_id: 3 } }));

    expect(mocks.denied).toHaveBeenCalled();
    expect(mocks.render).not.toHaveBeenCalled();
  });

  it("чужа команда зникає", async () => {
    await botRouter(context({ message: { text: "/help", message_id: 3 } }));
    expect(mocks.deleteIncoming).toHaveBeenCalled();
    expect(mocks.find).not.toHaveBeenCalled();
  });

  it("/admin показує власнику кнопку Mini App", async () => {
    const sendMessage = vi.fn(async () => ({ message_id: 11 }));
    await botRouter(
      context({
        message: { text: "/admin", message_id: 3 },
        from: { id: 1 },
        chat: { id: 1, type: "private" },
        api: { sendMessage },
        env: {
          DB: {},
          ADMIN_TELEGRAM_ID: "1",
          WEB_ADMIN_URL: "https://admin.example",
        },
      }),
    );

    expect(sendMessage).toHaveBeenCalledWith(
      1,
      expect.any(String),
      expect.objectContaining({
        reply_markup: {
          inline_keyboard: [
            [{ text: expect.any(String), web_app: { url: "https://admin.example" } }],
          ],
        },
      }),
    );
    expect(mocks.find).not.toHaveBeenCalled();
  });

  it("/admin чужому не показує нічого", async () => {
    const sendMessage = vi.fn(async () => ({ message_id: 11 }));
    await botRouter(
      context({
        message: { text: "/admin", message_id: 3 },
        from: { id: 2 },
        chat: { id: 2, type: "private" },
        api: { sendMessage },
        env: {
          DB: {},
          ADMIN_TELEGRAM_ID: "1",
          WEB_ADMIN_URL: "https://admin.example",
        },
      }),
    );

    expect(sendMessage).not.toHaveBeenCalled();
    expect(mocks.deleteIncoming).toHaveBeenCalled();
    expect(mocks.find).not.toHaveBeenCalled();
  });

  it("/admin у групі не показує нічого — там кнопка Mini App не працює", async () => {
    const sendMessage = vi.fn(async () => ({ message_id: 11 }));
    await botRouter(
      context({
        message: { text: "/admin", message_id: 3 },
        from: { id: 1 },
        chat: { id: -100123, type: "supergroup" },
        api: { sendMessage },
        env: {
          DB: {},
          ADMIN_TELEGRAM_ID: "1",
          WEB_ADMIN_URL: "https://admin.example",
        },
      }),
    );

    expect(sendMessage).not.toHaveBeenCalled();
    expect(mocks.deleteIncoming).toHaveBeenCalled();
    expect(mocks.find).not.toHaveBeenCalled();
  });

  it("перемикання проєкту належить новому проєкту вже в цьому апдейті", async () => {
    const shop = { id: 7, key: "shop", name: "Крамниця" };
    mocks.pickTenant.mockResolvedValue({ ok: true, tenant: shop });
    const ctx = context({
      message: { text: "/start p_shop", message_id: 3 },
      user: { user_id: 7, tenant_id: 1 },
    });

    await botRouter(ctx);

    expect(mocks.rememberTenant).toHaveBeenCalledWith(expect.anything(), 7, 7);
    // Логер читає `ctx.user` після обробки: старе значення віднесло б подію
    // перемикання до проєкту, з якого людина пішла.
    expect((ctx.user as { tenant_id?: number } | undefined)?.tenant_id).toBe(7);
  });

  it("/words показує довідник слів, а не сценарій", async () => {
    await botRouter(context({ message: { text: "/words", message_id: 3 } }));

    expect(mocks.words).toHaveBeenCalled();
    expect(mocks.find).not.toHaveBeenCalled();
    expect(mocks.deleteIncoming).not.toHaveBeenCalled();
  });

  it("/words без індексу зникає, як інші службові команди", async () => {
    mocks.words.mockResolvedValue(false);
    await botRouter(context({ message: { text: "/words@bot", message_id: 3 } }));

    expect(mocks.words).toHaveBeenCalled();
    expect(mocks.deleteIncoming).toHaveBeenCalled();
  });

  it("лінк із каталогу заводить у спільноту, а не в головну", async () => {
    const shop = { id: 7, key: "shop", name: "Крамниця" };
    mocks.contactApply.mockResolvedValue({ kind: "invited", ownerId: 111 });
    // Весь payload ключем не є: спільнота розпізнається лише без коду.
    mocks.pickTenant.mockImplementation(async (_env: unknown, _id: number, raw: string) =>
      raw === "p_shop" ? { ok: true, tenant: shop } : null,
    );
    const ctx = context({
      message: { text: "/start p_shop_inv-8f3k2q", message_id: 3 },
      user: { user_id: 7 },
    });

    await botRouter(ctx);

    // Ключ спільноти — окремо від коду: `pickTenant` бачить `p_shop`, а не весь
    // payload із кодом (той не пройшов би перевірку ключа).
    expect(mocks.pickTenant).toHaveBeenCalledWith(expect.anything(), 7, "p_shop");
    expect(mocks.rememberTenant).toHaveBeenCalledWith(expect.anything(), 7, 7);
    expect((ctx.user as { tenant_id?: number } | undefined)?.tenant_id).toBe(7);
    // Вітання не заступає екран спільноти: людина бачить те, куди її запросили.
    expect(mocks.invite).not.toHaveBeenCalled();
  });

  it("закрита спільнота за запрошенням показує прохання, а не відмову", async () => {
    mocks.contactApply.mockResolvedValue({ kind: "invited", ownerId: 111 });
    mocks.pickTenant.mockImplementation(async (_env: unknown, _id: number, raw: string) =>
      raw === "p_shop"
        ? { ok: false, reason: "request", tenant: { id: 7, key: "shop", name: "Крамниця" } }
        : null,
    );

    await botRouter(
      context({
        message: { text: "/start p_shop_inv-8f3k2q", message_id: 3 },
        user: { user_id: 7 },
      }),
    );

    expect(mocks.tenantRequest).toHaveBeenCalled();
    expect(mocks.denied).not.toHaveBeenCalled();
    expect(mocks.invite).not.toHaveBeenCalled();
  });

  it("лінк без спільноти лишається звичайним запрошенням", async () => {
    mocks.contactApply.mockResolvedValue({ kind: "invited", ownerId: 111 });

    await botRouter(
      context({ message: { text: "/start inv-8f3k2q", message_id: 3 }, user: { user_id: 7 } }),
    );

    // Ключа спільноти в payload немає: `pickTenant` його не визнає, і вибір не
    // змінюється, а людина бачить вітання від того, хто запросив.
    expect(mocks.pickTenant).toHaveBeenCalledWith(expect.anything(), 7, "inv-8f3k2q");
    expect(mocks.rememberTenant).not.toHaveBeenCalled();
    expect(mocks.invite).toHaveBeenCalledWith(expect.anything(), 111);
  });

  it("без тексту й callback нічого не робить", async () => {
    await botRouter(context({ message: { photo: [] } }));
    expect(mocks.find).not.toHaveBeenCalled();
  });
});
