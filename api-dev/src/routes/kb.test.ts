import { describe, expect, it } from "vitest";
import { matchKbRoute } from "./kb";
import type { Env } from "../shared/types";

const env = {} as Env;

describe("matchKbRoute", () => {
  it("пізнає списки й фасети", async () => {
    const req = new Request("https://x/api/admin/kb/knowledge", { method: "GET" });
    expect(await matchKbRoute(req, env, "/api/admin/kb/knowledge")).not.toBeNull();
    const facets = new Request("https://x/api/admin/kb/knowledge/facets", { method: "GET" });
    expect(await matchKbRoute(facets, env, "/api/admin/kb/knowledge/facets")).not.toBeNull();
    const all = new Request("https://x/api/admin/kb/knowledge/all", { method: "GET" });
    expect(await matchKbRoute(all, env, "/api/admin/kb/knowledge/all")).not.toBeNull();
  });

  it("пізнає запис за id", async () => {
    const req = new Request("https://x/api/admin/kb/knowledge/abc", { method: "GET" });
    expect(await matchKbRoute(req, env, "/api/admin/kb/knowledge/abc")).not.toBeNull();
  });

  it("пізнає старі шляхи", async () => {
    const env2 = env;
    const paths = [
      "/api/admin/kb/docs",
      "/api/admin/kb/tree",
      "/api/admin/kb/tree/search",
      "/api/admin/kb/search",
      "/api/admin/kb/node/x",
      "/api/admin/kb/section/GATE-01",
    ];
    for (const p of paths) {
      const req = new Request(`https://x${p}`, { method: "GET" });
      expect(await matchKbRoute(req, env2, p)).not.toBeNull();
    }
  });

  it("невідомий шлях — null", async () => {
    const req = new Request("https://x/api/admin/kb/nope", { method: "GET" });
    expect(await matchKbRoute(req, env, "/api/admin/kb/nope")).toBeNull();
  });
});
