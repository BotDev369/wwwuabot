/**
 * web-platform Worker — оболонка TWA.
 *
 * `/api/*` проксує в `api-dev` через service binding, решту віддає ASSETS.
 * Уся бізнес-логіка — в api-dev; тут лише транспорт і заголовки асетів.
 */
import { secureResponse } from "@wwwuabot/shared/security/headers";

export interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  API: { fetch: (request: Request) => Promise<Response> };
  /** Ідентифікатор версії воркера: новий деплой — нове значення. */
  CF_VERSION_METADATA?: { id?: string };
}

/**
 * Заголовки асетів.
 *
 * **Чому `no-store` для всього, а не лише для HTML.** Telegram WebView
 * тримає старий JS-бандл у своєму кеші довше, ніж хотілося б: після деплою
 * людина бачить попередню версію — а в нас це означало «гейт допуску не
 * спрацював», хоча насправді працювала **стара** версія без гейта. Тому
 * асети не кешуються ніде; це платформа, яку часто перезапускають, а не
 * бібліотека з далеко розставлених версій.
 */
/**
 * `no-store` на будь-яку відповідь API: джерело правди — сервер, а не кеш.
 *
 * Заголовок ставимо **тут**, а не лише в контролерах: один забутий ендпоінт
 * конфігу повертав би старий стан після деплою, і побачити це можна було б лише
 * в Telegram WebView.
 */
function withNoStore(res: Response): Response {
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  headers.set("CDN-Cache-Control", "no-store");
  headers.set("Cloudflare-CDN-Cache-Control", "no-store");
  headers.set("Pragma", "no-cache");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

function fixAssetHeaders(res: Response, url: string): Response {
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  headers.set("CDN-Cache-Control", "no-store");
  headers.set("Cloudflare-CDN-Cache-Control", "no-store");
  headers.set("Pragma", "no-cache");
  headers.set("Expires", "0");
  return secureResponse(
    new Response(res.body, { status: res.status, statusText: res.statusText, headers }),
    {
      url,
      csp: true,
    },
  );
}

/**
 * Сторінковий перехід: `GET`, без розширення файла, не `/api/`.
 *
 * **Не перевіряємо `Accept`.** Telegram WebView і частина навігацій
 * надсилають не `text/html`, а широкий `Accept`; через це редирект на версію
 * не спрацьовував і назовні повертався закешований старий документ. Асети й
 * `/api/` виключені, щоб файли збірки та запити даних не робили зайвий похід.
 */
function isPageRequest(request: Request, url: URL): boolean {
  if (request.method !== "GET") return false;
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return false;
  if (/\.[a-z0-9]+$/i.test(url.pathname)) return false;
  return true;
}

/**
 * Документ відкривається за адресою з версією деплою.
 *
 * `index.html` без версії в адресі може лишитися в кеші WebView після
 * деплою — тоді сторінка тягне старий JS. Новий `id` версії дає нову адресу,
 * а разом з нею — гарантовано свіжий документ; хеш Telegram при переході
 * зберігається браузером.
 */
function versionRedirect(request: Request, url: URL, version: string): Response | null {
  if (!isPageRequest(request, url)) return null;
  if (url.searchParams.get("v") === version) return null;

  const target = new URL(url);
  target.searchParams.set("v", version);
  return new Response(null, {
    status: 302,
    headers: {
      Location: target.toString(),
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "CDN-Cache-Control": "no-store",
    },
  });
}

/**
 * Старі адреси аналізу, які ще могли лишитися в повідомленнях бота або
 * закладках. Вони показували попередні екрани («Варіанти головної», помилку
 * наборів), тому ведуть у нові розділи, а не в порожнечу.
 */
const LEGACY_PAGES: Record<string, string> = {
  "/analysis/variants": "/analysis",
  "/analysis/sets": "/analysis/people",
};

function legacyRedirect(url: URL): Response | null {
  const to = LEGACY_PAGES[url.pathname];
  if (!to) return null;
  return Response.redirect(`${url.origin}${to}${url.search}`, 302);
}

/**
 * 301, якщо ця адреса — стара адреса існуючої сторінки (`slug_aliases`).
 *
 * Бази в цього воркера немає, тож адресу питає `api-dev` через service
 * binding. Невдача (мережа, 500, дивна відповідь) не ламає сторінку: тоді
 * віддаємо застосунок, як раніше.
 */
async function pageRedirect(request: Request, env: Env, url: URL): Promise<Response | null> {
  if (!isPageRequest(request, url)) return null;

  const probe = new URL("/api/public/redirect", url.origin);
  probe.searchParams.set("path", url.pathname);

  try {
    const response = await env.API.fetch(
      new Request(probe, { headers: { Accept: "application/json" } }),
    );
    if (!response.ok) return null;
    const body = (await response.json()) as { to?: unknown };
    if (typeof body.to !== "string" || body.to === url.pathname) return null;
    return Response.redirect(`${url.origin}${body.to}${url.search}`, 301);
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // Проксі теж отримує заголовки: JSON безпеки не потребує, але
    // `X-Content-Type-Options` має бути й на ньому.
    if (url.pathname.startsWith("/api/")) {
      // Дані людини й **конфіг меню** не кешуються ніде: `/api/screens` вирішує,
      // які пункти існують, і застаріла відповідь у WebView означала б меню без
      // змін назавжди — саме так «новий екран» ставав невидимим.
      return secureResponse(withNoStore(await env.API.fetch(request)), { url: url.toString() });
    }

    // Адреса — контракт: переїзд сторінки лишає за собою 301, а не 404
    // (`docs/URL.md`). Перевірка коштує один виклик у `api-dev` і лише на
    // переходах по документу.
    const legacy = legacyRedirect(url);
    if (legacy) return legacy;

    const redirect = await pageRedirect(request, env, url);
    if (redirect) return redirect;

    const version = env.CF_VERSION_METADATA?.id;
    if (version) {
      const fresh = versionRedirect(request, url, version);
      if (fresh) return fresh;
    }

    return fixAssetHeaders(await env.ASSETS.fetch(request), url.toString());
  },
};
