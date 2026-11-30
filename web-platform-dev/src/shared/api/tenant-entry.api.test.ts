/**
 * Клієнт входу в проєкт: який стан показувати й що приходить на вступ.
 *
 * @module web-platform-dev/src/shared/api/tenant-entry.api.test
 */

import { describe, expect, it, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({ raw: vi.fn(), request: vi.fn() }));
vi.mock("./client", () => ({ apiFetchRaw: mocks.raw, apiFetch: mocks.request }));

const { fetchTenantEntry, joinTenant } = await import("./tenant-entry.api");

const ENTRY = { tenant: { id: 7, key: "shop", name: "Shop" }, mode: "open", member: false };

function response(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  mocks.raw.mockReset();
  mocks.request.mockReset();
});

describe("стан входу", () => {
  it("200 — стан проєкту за посиланням", async () => {
    mocks.raw.mockResolvedValue(response(200, ENTRY));

    expect(await fetchTenantEntry()).toEqual(ENTRY);
    expect(mocks.raw).toHaveBeenCalledWith("/api/user/tenant/entry");
  });

  it("404 — проєкту немає або він закритий: стан невідомий", async () => {
    mocks.raw.mockResolvedValue(response(404, { error: "tenant_not_found" }));

    expect(await fetchTenantEntry()).toBeNull();
  });

  it("500 — це збій, а не «проєкту немає»", async () => {
    mocks.raw.mockResolvedValue(response(500, { error: "Internal error" }));

    await expect(fetchTenantEntry()).rejects.toThrow("HTTP 500");
  });
});

describe("вступ", () => {
  it("open — одразу член", async () => {
    mocks.request.mockResolvedValue({ ok: true, status: "member" });

    expect(await joinTenant()).toBe("member");
    expect(mocks.request).toHaveBeenCalledWith("/api/user/tenant/join", { method: "POST" });
  });

  it("request — прохання, а не членство", async () => {
    mocks.request.mockResolvedValue({ ok: true, status: "requested" });

    expect(await joinTenant()).toBe("requested");
  });

  it("відмова сервера піднімається нагору, а не стає «вступив»", async () => {
    mocks.request.mockRejectedValue(new Error("HTTP 401"));

    await expect(joinTenant()).rejects.toThrow("HTTP 401");
  });
});
