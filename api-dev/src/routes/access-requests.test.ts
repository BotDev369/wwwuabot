import { describe, expect, it } from "vitest";
import { matchAccessRequestAdminRoute } from "./access-requests";
import type { Env } from "../shared/types";

const env = {} as Env;

describe("matchAccessRequestAdminRoute", () => {
  it("пізнає approve і reject", async () => {
    const approve = new Request("https://x/api/admin/access-requests/approve", { method: "POST" });
    expect(
      await matchAccessRequestAdminRoute(approve, env, "/api/admin/access-requests/approve"),
    ).not.toBeNull();
    const reject = new Request("https://x/api/admin/access-requests/reject", { method: "POST" });
    expect(
      await matchAccessRequestAdminRoute(reject, env, "/api/admin/access-requests/reject"),
    ).not.toBeNull();
  });

  it("невідомий шлях — null", async () => {
    const req = new Request("https://x/api/admin/access-requests/nope", { method: "POST" });
    expect(
      await matchAccessRequestAdminRoute(req, env, "/api/admin/access-requests/nope"),
    ).toBeNull();
  });
});
