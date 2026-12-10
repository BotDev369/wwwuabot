import { describe, it, expect } from "vitest";
import { handleRequest } from "./router";
import { ADMIN_PATH_PREFIXES } from "./shared/admin-gate";
import { ADMIN_COOKIE_NAME, signSessionToken } from "@wwwuabot/shared/security/session";
import type { Env } from "./shared/types";

/**
 * Регресійні тести адмін-гейта — хребта безпеки api-dev.
 *
 * Гейт — це єдина річ, що відділяє адмін-дії від публічного URL `api-dev`.
 * Межа, яку він тримає (docs/PROJECT_RULES.md §5 і §7): авторизує **тільки** cookie
 * `admin_session`. Секрети в заголовках (`X-Admin-Secret` / `X-Bot-Token`),
 * `/db-proxy` і легасі вебхук-ендпоїнти не існують — вони авторизували б
 * адмін-дію в обхід сесії. Ці тести фіксують межу, щоб вона не протекла знову.
 *
 * @module api-dev/src/router.test
 */

const ADMIN_SECRET = "test-admin-secret";

/** Реальний маршрут під кожним адмін-префіксом. */
const ADMIN_ROUTES: Record<(typeof ADMIN_PATH_PREFIXES)[number], string> = {
  "/api/admin/": "/api/admin/users/list",
  "/api/portal/": "/api/portal/scenarios/list",
  "/api/bot/": "/api/bot/webhook-info",
};

// ── Fixtures ──────────────────────────────────────────────────────

/**
 * Заглушка D1: відповідає на будь-який SQL порожнім результатом.
 * Гейт перевіряється до звернення до БД, тому цього досить.
 */
function fakeStatement(): D1PreparedStatement {
  const statement = {
    bind: () => statement,
    first: async () => null,
    all: async () => ({ results: [] }),
    run: async () => ({ meta: { changes: 0 } }),
  } as unknown as D1PreparedStatement;
  return statement;
}

function makeEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: { prepare: () => fakeStatement() } as unknown as D1Database,
    CONTENT_KV: {
      get: async () => null,
      put: async () => undefined,
      delete: async () => undefined,
    } as unknown as KVNamespace,
    ADMIN_SECRET,
    // Налаштований, щоб відмова в ідентичності була саме 401 (немає підпису),
    // а не 503 (воркер не сконфігурований) — інакше тест не розрізняє причин.
    BOT_TOKEN: "123456:TEST-BOT-TOKEN",
    ...overrides,
  };
}

async function call(
  method: string,
  path: string,
  env: Env = makeEnv(),
  headers: Record<string, string> = {},
): Promise<Response> {
  return handleRequest(
    new Request(`https://api.example.com${path}`, {
      method,
      headers: new Headers(headers),
    }),
    env,
  );
}

function cookieHeader(token: string): Record<string, string> {
  return { Cookie: `${ADMIN_COOKIE_NAME}=${token}` };
}

/** Підписує сесію тим самим секретом, що бачить воркер. */
async function validToken(secret = ADMIN_SECRET): Promise<string> {
  return signSessionToken(`admin:${Date.now() + 60_000}`, secret);
}

// ── Адмін-гейт ────────────────────────────────────────────────────

describe("адмін-гейт", () => {
  it("кожен адмін-префікс віддає 401 без сесії", async () => {
    for (const prefix of ADMIN_PATH_PREFIXES) {
      const res = await call("GET", ADMIN_ROUTES[prefix]);
      expect(res.status, `${prefix} мусить вимагати сесію`).toBe(401);
    }
  });

  it("⛔ НЕ пропускає підроблену cookie (підпис іншим секретом)", async () => {
    const forged = await validToken("wrong-secret");
    for (const prefix of ADMIN_PATH_PREFIXES) {
      const res = await call("GET", ADMIN_ROUTES[prefix], makeEnv(), cookieHeader(forged));
      expect(res.status, `${prefix} з підробленою cookie`).toBe(401);
    }
  });

  it("⛔ НЕ пропускає протерміновану cookie", async () => {
    const expired = await signSessionToken("admin:1", ADMIN_SECRET);
    const res = await call("GET", "/api/admin/users/list", makeEnv(), cookieHeader(expired));
    expect(res.status).toBe(401);
  });

  it("⛔ НЕ пропускає сміттєвий токен", async () => {
    // Саме ASCII: HTTP-заголовки — ByteString, кирилиця там неможлива.
    const res = await call("GET", "/api/admin/users/list", makeEnv(), cookieHeader("garbage"));
    expect(res.status).toBe(401);
  });

  it("⛔ закритий, а не відкритий, якщо ADMIN_SECRET не налаштований", async () => {
    const env = makeEnv({ ADMIN_SECRET: undefined });
    const res = await call("GET", "/api/admin/users/list", env, cookieHeader(await validToken()));
    expect(res.status).toBe(401);
  });

  it("⛔ НЕ приймає секрет у заголовку (docs/PROJECT_RULES.md §5)", async () => {
    const res = await call("GET", "/api/admin/users/list", makeEnv(), {
      "X-Admin-Secret": ADMIN_SECRET,
      "X-Bot-Token": "anything",
    });
    expect(res.status).toBe(401);
  });

  it("пропускає далі з валідною cookie", async () => {
    const res = await call(
      "GET",
      "/api/admin/users/list",
      makeEnv(),
      cookieHeader(await validToken()),
    );
    expect(res.status).not.toBe(401);
  });
});

// ── Легасі-поверхні, яких не існує (docs/PROJECT_RULES.md §7) ────────────────

describe("видалені легасі-ендпоїнти", () => {
  const removed: Array<[string, string]> = [
    ["POST", "/db-proxy"],
    ["GET", "/setup-webhook"],
    ["GET", "/webhook-info"],
  ];

  it.each(removed)("⛔ %s %s лишається 404 (навіть із валідною cookie)", async (method, path) => {
    const res = await call(method, path, makeEnv(), cookieHeader(await validToken()));
    expect(res.status).toBe(404);
  });

  it("⛔ легасі-ендпоїнти недосяжні з секретом у заголовку", async () => {
    const res = await call("POST", "/db-proxy", makeEnv(), {
      "X-Admin-Secret": ADMIN_SECRET,
    });
    expect(res.status).toBe(404);
  });
});

// ── Публічні та користувацькі маршрути ────────────────────────────

describe("публічні маршрути не зачеплені гейтом", () => {
  it("GET /health відкритий", async () => {
    expect((await call("GET", "/health")).status).toBe(200);
  });

  it("реєстр систем астрології тепер під гейтом допуску", async () => {
    // Раніше цей маршрут був публічним, бо правило допуску жило лише в боті.
    // Тепер він такий самий платформенний контент, як решта (див. гейт у
    // `shared/access.test.ts`), тож без підпису — 401.
    expect((await call("GET", "/api/mydate/systems")).status).toBe(401);
  });
});

describe("користувацькі маршрути вимагають initData", () => {
  it("⛔ GET /api/my-dates — 401 без підписаного initData", async () => {
    expect((await call("GET", "/api/my-dates")).status).toBe(401);
  });
});

// ── Другий вхід: стіл ────────────────────────────────────────────

describe("сесія Buffy", () => {
  async function buffyCookie(): Promise<Record<string, string>> {
    const token = await signSessionToken(`buffy:${Date.now() + 60_000}`, ADMIN_SECRET);
    return { Cookie: `desk_session=${token}` };
  }

  it("пускає адмінку, як і адмінська сесія", async () => {
    const cookie = await buffyCookie();
    const desk = await call("GET", "/api/admin/desk/thread?id=abc", makeEnv(), cookie);
    expect(desk.status).not.toBe(401);

    // Межа спільна; виняток — незворотні дії (`ADMIN_ONLY_ACTIONS`).
    const access = await call("GET", "/api/admin/access-requests", makeEnv(), cookie);
    expect(access.status).not.toBe(401);
  });

  it("⛔ стільна сесія не прибирає журнал — 403, а не 401", async () => {
    const res = await call("POST", "/api/admin/events/delete", makeEnv(), await buffyCookie());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Forbidden" });
  });

  it("адмінська сесія до прибирання доходить", async () => {
    const res = await call(
      "POST",
      "/api/admin/events/delete",
      makeEnv(),
      cookieHeader(await validToken()),
    );
    expect(res.status).not.toBe(403);
  });

  it("⛔ стільна сесія не видаляє людей і не заводить проєкт", async () => {
    const cookie = await buffyCookie();
    const actions: Array<[string, string]> = [
      ["POST", "/api/admin/users/delete"],
      ["POST", "/api/admin/users/bulk"],
      ["POST", "/api/admin/tenants"],
    ];
    for (const [method, path] of actions) {
      const res = await call(method, path, makeEnv(), cookie);
      expect(res.status, path).toBe(403);
      expect(await res.json()).toEqual({ error: "Forbidden" });
    }
  });

  it("стіл читає список проєктів — заборона лише на запис", async () => {
    // Читання доходить до сервісу, тож заглушка віддає наявний головний проєкт.
    const statement = {
      bind: () => statement,
      first: async () => ({ id: 1 }),
      all: async () => ({ results: [] }),
      run: async () => ({ meta: { changes: 0 } }),
    };
    const db = { prepare: () => statement } as unknown as D1Database;
    const res = await call("GET", "/api/admin/tenants", makeEnv({ DB: db }), await buffyCookie());
    expect(res.status).not.toBe(403);
  });

  it("адмінська сесія доходить до незворотних дій", async () => {
    const cookie = cookieHeader(await validToken());
    const paths = ["/api/admin/users/delete", "/api/admin/users/bulk", "/api/admin/tenants"];
    for (const path of paths) {
      const res = await call("POST", path, makeEnv(), cookie);
      expect(res.status, path).not.toBe(403);
    }
  });

  it("⛔ адмінський токен у cookie столу не робить її стільною", async () => {
    const cookie = { Cookie: `desk_session=${await validToken()}` };
    const res = await call("GET", "/api/admin/desk/thread?id=abc", makeEnv(), cookie);
    expect(res.status).toBe(401);
  });
});
