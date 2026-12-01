/**
 * Домен шляхів каталогу: кожен метод веде до свого контролера, а чуже — `null`.
 *
 * Без цього тесту новий шлях (`/invite`) жив би в контролері, але не в роутері:
 * екран дістав би 404, а тести контролера лишались би зеленими.
 *
 * @module api-dev/src/routes/communities.test
 */

import { describe, expect, it, vi } from "vitest";
import type { Env } from "../shared/types";

const controllers = vi.hoisted(() => ({
  catalog: vi.fn(async () => new Response("catalog")),
  join: vi.fn(async () => new Response("join")),
  invite: vi.fn(async () => new Response("invite")),
}));

vi.mock("../controllers/communities.controller", () => ({
  handleCommunitiesCatalog: controllers.catalog,
  handleCommunityJoin: controllers.join,
  handleCommunityInvite: controllers.invite,
}));

const { matchCommunitiesRoute } = await import("./communities");

const env = {} as Env;
const call = (path: string, method = "GET") =>
  matchCommunitiesRoute(new Request(`https://api.example.com${path}`, { method }), env, path);

describe("шляхи каталогу", () => {
  it("каталог — GET, вступ — POST, запрошення — POST", async () => {
    await matchCommunitiesRoute(
      new Request("https://api.example.com/api/user/communities"),
      env,
      "/api/user/communities",
    );
    expect(controllers.catalog).toHaveBeenCalledTimes(1);

    await matchCommunitiesRoute(
      new Request("https://api.example.com/api/user/communities/join", { method: "POST" }),
      env,
      "/api/user/communities/join",
    );
    expect(controllers.join).toHaveBeenCalledTimes(1);

    await matchCommunitiesRoute(
      new Request("https://api.example.com/api/user/communities/invite", { method: "POST" }),
      env,
      "/api/user/communities/invite",
    );
    expect(controllers.invite).toHaveBeenCalledTimes(1);
  });

  it("чужий метод і чужий шлях лишаються іншим доменам", () => {
    expect(call("/api/user/communities", "POST")).toBeNull();
    expect(call("/api/user/communities/join")).toBeNull();
    expect(call("/api/user/communities/invite")).toBeNull();
    expect(call("/api/user/community")).toBeNull();
  });
});
