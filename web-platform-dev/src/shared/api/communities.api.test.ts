/**
 * Клієнт каталогу: транспорт, `429` як окремий тип і жодного другого ліміту.
 *
 * @module web-platform-dev/src/shared/api/communities.api.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const client = { apiFetchRaw: vi.fn() };

vi.mock("./client", () => ({
  apiFetchRaw: (...args: unknown[]) => client.apiFetchRaw(...args),
}));

const { fetchCatalog, joinCommunity, createInvite, leaveCommunity, JoinRateLimitedError } =
  await import("./communities.api");

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("каталог", () => {
  it("читає список спільнот", async () => {
    client.apiFetchRaw.mockResolvedValue(
      reply(200, {
        communities: [
          { key: "shop", name: "Крамниця", mode: "open", members: 3, features: [], member: false },
        ],
      }),
    );

    const list = await fetchCatalog();

    expect(list).toHaveLength(1);
    expect(list[0].key).toBe("shop");
  });

  it("порожня відповідь — це порожній каталог, а не збій", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(200, {}));

    await expect(fetchCatalog()).resolves.toEqual([]);
  });

  it("збій сервера — виняток", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(500, { error: "boom" }));

    await expect(fetchCatalog()).rejects.toThrow("HTTP 500");
  });
});

describe("вступ", () => {
  it("відкрита спільнота — членство", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(200, { ok: true, status: "member", created: true }));

    const result = await joinCommunity("shop");

    expect(result).toEqual({ status: "member", created: true });
    expect(JSON.parse(String(client.apiFetchRaw.mock.calls[0][1]?.body))).toEqual({ key: "shop" });
  });

  it("прохання — окремий стан, а не членство", async () => {
    client.apiFetchRaw.mockResolvedValue(
      reply(200, { ok: true, status: "requested", created: true }),
    );

    await expect(joinCommunity("shop")).resolves.toEqual({ status: "requested", created: true });
  });

  it("429 несе, чия стеля вичерпана", async () => {
    client.apiFetchRaw.mockResolvedValue(
      reply(429, { error: "join_rate_limited", scope: "community", retry_after_seconds: 3600 }),
    );

    await expect(joinCommunity("shop")).rejects.toMatchObject({
      scope: "community",
      retryAfterSeconds: 3600,
    });
    await expect(joinCommunity("shop")).rejects.toBeInstanceOf(JoinRateLimitedError);
  });

  it("невідомий ключ — код сервера, не мовчазний успіх", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(404, { error: "tenant_not_found" }));

    await expect(joinCommunity("nope")).rejects.toThrow("tenant_not_found");
  });
});

describe("запрошення й вихід", () => {
  it("запрошення повертає готовий лінк, а не порожнє поле", async () => {
    client.apiFetchRaw.mockResolvedValue(
      reply(200, {
        ok: true,
        key: "shop",
        code: "inv-8f3k2q",
        deepLink: "https://t.me/wwwuabot?start=p_shop_inv-8f3k2q",
        invited: 2,
      }),
    );

    const invite = await createInvite("shop");

    expect(invite.deepLink).toContain("p_shop_");
    expect(invite.invited).toBe(2);
    expect(JSON.parse(String(client.apiFetchRaw.mock.calls[0][1]?.body))).toEqual({ key: "shop" });
  });

  it("лінк без адреси — це помилка, а не «скопіюйте пусте»", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(200, { ok: true, key: "shop", code: "inv-x" }));

    await expect(createInvite("shop")).rejects.toThrow("invite_link_unavailable");
  });

  it("вихід іде саме з тієї спільноти, на яку натиснули", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(200, { ok: true, left: true }));

    await leaveCommunity("shop");

    const [, init] = client.apiFetchRaw.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe("DELETE");
    expect((init.headers as Record<string, string>)["X-Tenant-Key"]).toBe("shop");
  });

  it("власник дістає причину, а не загальне «не вдалося»", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(409, { error: "owner_cannot_leave" }));

    await expect(leaveCommunity("shop")).rejects.toMatchObject({
      name: "CannotLeaveError",
      reason: "owner_cannot_leave",
    });
  });
});
