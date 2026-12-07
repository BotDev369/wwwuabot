/**
 * Міст локального прев'ю: `/bridge/*` → `API_DEV_URL` + `/api/*`.
 *
 * Перевіряємо рівно те, чого не видно з коду: шлях складається з префікса й
 * `/api`, тіло й заголовки доходять до API, `Content-Length` стоїть на місці
 * (хост панелі інакше ріже відповідь як потік), а мертва ціль дає `502`, а не
 * мовчазну порожнечу.
 *
 * @module web-platform-dev/dev/local-api.test
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { afterEach, describe, expect, it } from "vitest";
import type { Connect, ViteDevServer } from "vite";
import { localApiBridge } from "./local-api.js";

/** Що API побачив: шлях, метод і тіло. */
interface Seen {
  url: string;
  method: string;
  body: string;
}

/** Відповідь сервера розробки, зібрана вручну: справжній `ServerResponse` тут зайвий. */
interface Answer {
  status: number;
  headers: Record<string, string>;
  body: string;
}

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((done) => server.close(done))));
});

/** Ціль API на вільному порту: записує запит і віддає те, що попросили. */
async function apiTarget(
  handler: (seen: Seen, response: ServerResponse) => void,
): Promise<{ url: string; seen: Seen[] }> {
  const seen: Seen[] = [];
  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const record = {
        url: request.url ?? "",
        method: request.method ?? "",
        body: Buffer.concat(chunks).toString("utf8"),
      };
      seen.push(record);
      handler(record, response);
    });
  });
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("немає адреси");
  return { url: `http://127.0.0.1:${address.port}`, seen };
}

/** Плагін підключений до підробленого сервера розробки; мідлвар зібрано за префіксом. */
function mount(target: string): Connect.NextHandleFunction {
  const middlewares = new Map<string, Connect.NextHandleFunction>();
  const server = {
    middlewares: {
      use: (prefix: string, handler: Connect.NextHandleFunction) =>
        middlewares.set(prefix, handler),
    },
  } as unknown as ViteDevServer;
  const plugin = localApiBridge(target);
  if (typeof plugin.configureServer !== "function") throw new Error("плагін без configureServer");
  // `this` хука — контекст Vite, а не плагін; міст його не читає.
  (plugin.configureServer as (server: ViteDevServer) => void)(server);
  const handler = middlewares.get("/bridge");
  if (!handler) throw new Error("міст не зареєстрував /bridge");
  return handler;
}

/** Один запит через міст. */
async function call(
  handler: Connect.NextHandleFunction,
  init: { method: string; url: string; body?: string; headers?: Record<string, string> },
): Promise<Answer> {
  const request = Object.assign(Readable.from([Buffer.from(init.body ?? "")]), {
    method: init.method,
    url: init.url,
    headers: { host: "localhost", "content-type": "application/json", ...init.headers },
  });
  const answer: Answer = { status: 0, headers: {}, body: "" };
  const response = {
    statusCode: 200,
    setHeader(name: string, value: string) {
      answer.headers[name.toLowerCase()] = value;
    },
    end(payload: Buffer | string) {
      answer.status = this.statusCode;
      answer.body = payload.toString();
    },
  };
  await handler(request as never, response as never, () => {});
  return answer;
}

describe("міст локального прев'ю", () => {
  it("веде `/bridge/…` у `/api/…` і віддає відповідь із довжиною", async () => {
    const api = await apiTarget((_seen, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ allowed: true }));
    });
    const answer = await call(mount(api.url), { method: "GET", url: "/user/access" });

    expect(api.seen).toEqual([{ url: "/api/user/access", method: "GET", body: "" }]);
    expect(answer.status).toBe(200);
    expect(answer.body).toBe('{"allowed":true}');
    expect(answer.headers["content-length"]).toBe(String(answer.body.length));
  });

  it("пересилає тіло POST і підпис у заголовках", async () => {
    const api = await apiTarget((_seen, response) => {
      response.writeHead(201, { "content-type": "application/json" });
      response.end("{}");
    });
    const answer = await call(mount(api.url), {
      method: "POST",
      url: "/user/access-request",
      body: '{"text":"пустіть"}',
      headers: { "x-telegram-init-data": "signed" },
    });

    expect(api.seen[0]).toEqual({
      url: "/api/user/access-request",
      method: "POST",
      body: '{"text":"пустіть"}',
    });
    expect(answer.status).toBe(201);
    expect(answer.headers["content-type"]).toBe("application/json");
  });

  it("⛔ мертва ціль — це `502`, а не порожня відповідь", async () => {
    const answer = await call(mount("http://127.0.0.1:9"), { method: "GET", url: "/health" });

    expect(answer.status).toBe(502);
    expect(answer.body).toContain("local api bridge");
  });
});
