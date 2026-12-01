/**
 * Клієнт спільноти: транспорт, `403` як стан і жодного другого правила.
 *
 * @module web-platform-dev/src/shared/api/community.api.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const client = { apiFetchRaw: vi.fn() };

vi.mock("./client", () => ({
  apiFetchRaw: (...args: unknown[]) => client.apiFetchRaw(...args),
}));

const { fetchCommunityHome, fetchOwnerFeatures, saveCommunityAnnouncement, setOwnerFeature } =
  await import("./community.api");
const { TenantOwnerRequiredError } = await import("./tenant-project.api");

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("головна спільноти", () => {
  it("читає оголошення й стелю полів", async () => {
    client.apiFetchRaw.mockResolvedValue(
      reply(200, {
        member: true,
        owner: false,
        tenant: { key: "shop", name: "Крамниця" },
        announcement: { title: "Вітаю", body: "Текст", updatedAt: "2026-12-01" },
        limits: { title: 90, body: 4000 },
      }),
    );

    const home = await fetchCommunityHome();

    expect(home.member).toBe(true);
    expect(home.announcement?.title).toBe("Вітаю");
    expect(home.limits.body).toBe(4000);
  });

  it("стара відповідь без полів не ламає екран", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(200, {}));

    const home = await fetchCommunityHome();

    expect(home).toEqual({
      member: false,
      owner: false,
      tenant: null,
      announcement: null,
      limits: { title: 90, body: 4000 },
    });
  });

  it("збій мережі — виняток, а не порожній екран", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(500, { error: "boom" }));

    await expect(fetchCommunityHome()).rejects.toThrow("HTTP 500");
  });
});

describe("оголошення власника", () => {
  it("зберігає текст і повертає збережене", async () => {
    client.apiFetchRaw.mockResolvedValue(
      reply(200, { announcement: { title: "Так", body: "Є", updatedAt: null } }),
    );

    const saved = await saveCommunityAnnouncement("Так", "Є");

    expect(saved.title).toBe("Так");
    expect(client.apiFetchRaw.mock.calls[0][1]).toMatchObject({ method: "PUT" });
  });

  it("403 — це стан «керує власник», а не збій", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(403, { error: "tenant_owner_required" }));

    await expect(saveCommunityAnnouncement("Так", "")).rejects.toBeInstanceOf(
      TenantOwnerRequiredError,
    );
  });

  it("задовгий текст сервер називає кодом", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(400, { error: "announcement_too_long" }));

    await expect(saveCommunityAnnouncement("Так", "…")).rejects.toThrow("announcement_too_long");
  });
});

describe("фічі власника", () => {
  it("читає перелік", async () => {
    client.apiFetchRaw.mockResolvedValue(
      reply(200, { features: [{ key: "shops", title: "Крамниці", enabled: true }] }),
    );

    const features = await fetchOwnerFeatures();

    expect(features).toHaveLength(1);
    expect(features[0].key).toBe("shops");
  });

  it("не-власник дістає стан, а не список", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(403, { error: "tenant_owner_required" }));

    await expect(fetchOwnerFeatures()).rejects.toBeInstanceOf(TenantOwnerRequiredError);
  });

  it("перемикач шле саме цю фічу", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(200, { ok: true }));

    await setOwnerFeature("shops", false);

    expect(JSON.parse(String(client.apiFetchRaw.mock.calls[0][1]?.body))).toEqual({
      feature: "shops",
      enabled: false,
    });
  });

  it("закріплена фіча — теж 403", async () => {
    client.apiFetchRaw.mockResolvedValue(reply(403, { error: "feature_locked" }));

    await expect(setOwnerFeature("project", false)).rejects.toBeInstanceOf(
      TenantOwnerRequiredError,
    );
  });
});
