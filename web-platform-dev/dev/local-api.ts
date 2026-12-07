/**
 * Міст до API для локального прев'ю — **тільки режим розробки**.
 *
 * Хост панелі прев'ю віддає свій 403 на `/api/*`, тож браузер не може стукати
 * туди напряму. Тут сервер розробки сам бере запит із `/bridge/*`, робить
 * звичайний `fetch` до `API_DEV_URL` і віддає відповідь із `Content-Length`
 * (буферизовану, як статичний файл). Це не послаблення безпеки: підпис
 * `initData` як і раніше перевіряє `api-dev`, міст лише пересилає заголовки
 * й тіло.
 *
 * @module web-platform-dev/dev/local-api
 */

import type { Connect, Plugin, ViteDevServer } from "vite";

/** Префікс, під яким браузер бачить API в прев'ю (його ж задає `VITE_API_BASE`). */
const LOCAL_API_PREFIX = "/bridge";

/** Заголовки, які не можна пересилати як є (їх рахує сам `fetch`). */
const HOP_BY_HOP = new Set([
  "host",
  "connection",
  "content-length",
  "content-encoding",
  "transfer-encoding",
]);

/** Тіло запиту як буфер: потоки Node і `fetch` не збігаються типами. */
async function readBody(request: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk as Buffer));
  return Buffer.concat(chunks);
}

/**
 * Плагін моста. `target` — адреса `api-dev` (задеплоєна або `localhost:8788`).
 */
export function localApiBridge(target: string): Plugin {
  const base = target.replace(/\/+$/, "");
  return {
    name: "local-api-bridge",
    apply: "serve",
    configureServer(server: ViteDevServer) {
      // `/bridge/*`, а не `/api/*`: хост прев'ю блокує шляхи з `api` своєю
      // сторінкою 403. Префікс обирає `VITE_API_BASE` у режимі
      // `WEB_PREVIEW_NO_WORKER`.
      const handler: Connect.NextHandleFunction = async (request, response) => {
        const url = `${base}/api${request.url ?? "/"}`;
        const headers = new Headers();
        for (const [name, value] of Object.entries(request.headers)) {
          if (!value || HOP_BY_HOP.has(name)) continue;
          headers.set(name, Array.isArray(value) ? value.join(", ") : value);
        }
        try {
          const body =
            request.method === "GET" || request.method === "HEAD"
              ? undefined
              : await readBody(request);
          const answer = await fetch(url, { method: request.method, headers, body });
          const payload = Buffer.from(await answer.arrayBuffer());
          response.statusCode = answer.status;
          answer.headers.forEach((value, name) => {
            if (HOP_BY_HOP.has(name)) return;
            response.setHeader(name, value);
          });
          response.setHeader("Content-Length", String(payload.length));
          response.end(payload);
        } catch (error: unknown) {
          response.statusCode = 502;
          response.setHeader("Content-Type", "application/json; charset=utf-8");
          response.end(JSON.stringify({ error: `local api bridge: ${String(error)}` }));
        }
      };
      server.middlewares.use(LOCAL_API_PREFIX, handler);
    },
  };
}
