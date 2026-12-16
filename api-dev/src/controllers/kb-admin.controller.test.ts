/**
 * Читання бази знань: шляхи, які бачить адмінка, і форма відповіді.
 *
 * @module api-dev/src/controllers/kb-admin.controller.test
 */

import { describe, expect, it } from "vitest";
import { handleKbDocs, handleKbSection, handleKbSearch } from "./kb-admin.controller";
import type { Env } from "../shared/types";

interface Seen {
  url: string;
  authorization: string;
}

function envWith(payload: unknown, status = 200, seen: Seen[] = []): Env {
  return {
    KB: {
      fetch: async (url: string, init?: RequestInit) => {
        seen.push({
          url: String(url),
          authorization: new Headers(init?.headers).get("authorization") ?? "",
        });
        return new Response(JSON.stringify(payload), {
          status,
          headers: { "content-type": "application/json" },
        });
      },
    },
    KB_TOKEN: "secret",
  } as unknown as Env;
}

describe("kb-admin controller", () => {
  it("список іде в /docs із токеном бази", async () => {
    const seen: Seen[] = [];
    const env = envWith({ count: 1, docs: [] }, 200, seen);

    const response = await handleKbDocs(new Request("https://api.test/api/admin/kb/docs"), env);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ count: 1, docs: [] });
    expect(seen[0].url).toBe("https://kb.internal/docs");
    expect(seen[0].authorization).toBe("Bearer secret");
  });

  it("пошук передає запит і ліміт, а короткий запит не турбує базу", async () => {
    const seen: Seen[] = [];
    const env = envWith({ results: [] }, 200, seen);

    const ok = await handleKbSearch(
      new Request(
        "https://api.test/api/admin/kb/search?q=%D0%B4%D0%B5%D0%BF%D0%BB%D0%BE%D0%B9&limit=4",
      ),
      env,
    );
    expect(ok.status).toBe(200);
    expect(seen[0].url).toBe(
      "https://kb.internal/search?q=%D0%B4%D0%B5%D0%BF%D0%BB%D0%BE%D0%B9&limit=4",
    );

    const short = await handleKbSearch(
      new Request("https://api.test/api/admin/kb/search?q=d"),
      env,
    );
    expect(short.status).toBe(400);
    expect(seen).toHaveLength(1);
  });

  it("код розділу нормалізується, а сміття — 400", async () => {
    const seen: Seen[] = [];
    const env = envWith({ code: "GATE-01" }, 200, seen);

    const response = await handleKbSection(
      new Request("https://api.test/api/admin/kb/section/gate-01"),
      env,
      "gate-01",
    );
    expect(response.status).toBe(200);
    expect(seen[0].url).toBe("https://kb.internal/section/GATE-01");

    const bad = await handleKbSection(
      new Request("https://api.test/api/admin/kb/section/../users"),
      env,
      "../users",
    );
    expect(bad.status).toBe(400);
    expect(seen).toHaveLength(1);
  });

  it("статус бази приходить як є: 404 не стає 200", async () => {
    const env = envWith({ error: "not found" }, 404);
    const response = await handleKbSection(new Request("https://api.test/x"), env, "GATE-99");
    expect(response.status).toBe(404);
  });

  it("без біндингу або токена маршрут каже 503, а не падає", async () => {
    const noBinding = await handleKbDocs(new Request("https://api.test/x"), {} as Env);
    expect(noBinding.status).toBe(503);

    const noToken = await handleKbDocs(new Request("https://api.test/x"), {
      KB: { fetch: async () => new Response("{}") },
    } as unknown as Env);
    expect(noToken.status).toBe(503);
  });

  it("збій мережі бази — 502", async () => {
    const env = {
      KB: {
        fetch: async () => {
          throw new Error("boom");
        },
      },
      KB_TOKEN: "secret",
    } as unknown as Env;
    expect((await handleKbDocs(new Request("https://api.test/x"), env)).status).toBe(502);
  });
});

describe("kb-admin knowledge guards", () => {
  it("без біндингу повертає 503", async () => {
    const mod = await import("./kb-admin.controller");
    const env = {} as unknown as import("../shared/types").Env;
    const req = new Request("https://api.test/x?q=ab");
    expect((await mod.handleKbKnowledgeList(req, env)).status).toBe(503);
    expect((await mod.handleKbKnowledgeFacets(req, env)).status).toBe(503);
    expect((await mod.handleKbKnowledgeCreate(req, env)).status).toBe(503);
    expect((await mod.handleKbKnowledgeRecord(req, env, "abc")).status).toBe(503);
    expect((await mod.handleKbTree(req, env)).status).toBe(503);
    expect((await mod.handleKbTreeSearch(req, env)).status).toBe(503);
    expect((await mod.handleKbNode(req, env, "x")).status).toBe(503);
    expect((await mod.handleKbDocs(req, env)).status).toBe(503);
    expect((await mod.handleKbSearch(req, env)).status).toBe(503);
    expect((await mod.handleKbSection(req, env, "GATE-01")).status).toBe(503);
  });
});
