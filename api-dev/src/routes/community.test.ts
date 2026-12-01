/**
 * Маршрути спільноти: чотири шляхи й нічого зайвого.
 *
 * @module api-dev/src/routes/community.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "../shared/types";
import { matchCommunityRoute } from "./community";

const env = {
  DB: {
    prepare: () => ({
      bind: () => ({
        first: async () => null,
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 0 } }),
      }),
    }),
  },
  BOT_TOKEN: "123456:TEST",
} as unknown as Env;

function call(path: string, method: string) {
  return matchCommunityRoute(new Request(`https://api.example.com${path}`, { method }), env, path);
}

describe("шляхи спільноти", () => {
  it("кожен свій шлях обробляється", () => {
    expect(call("/api/user/community", "GET")).not.toBeNull();
    expect(call("/api/user/community/announcement", "PUT")).not.toBeNull();
    expect(call("/api/user/community/features", "GET")).not.toBeNull();
    expect(call("/api/user/community/features", "PUT")).not.toBeNull();
  });

  it("чужий метод і чужий шлях — не наші", () => {
    expect(call("/api/user/community", "POST")).toBeNull();
    expect(call("/api/user/community/announcement", "GET")).toBeNull();
    expect(call("/api/user/communities", "GET")).toBeNull();
    expect(call("/api/screens", "GET")).toBeNull();
  });

  it("без підпису шлях відповідає 401, а не падає", async () => {
    const result = call("/api/user/community", "GET");
    expect(result).not.toBeNull();
    const response = await Promise.resolve(result as Response | Promise<Response>);
    expect(response.status).toBe(401);
  });
});
