// @vitest-environment jsdom
/**
 * Стан панелі власника: чернетка стартує з написаного, збереження — явна дія,
 * `403` — стан, а не збій.
 *
 * @module web-platform-dev/src/pages/project/useCommunityAdmin.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

const api = {
  fetchOwnerFeatures: vi.fn(),
  fetchCommunityHome: vi.fn(),
  saveCommunityAnnouncement: vi.fn(),
  setOwnerFeature: vi.fn(),
};
const ownerRequired = class TenantOwnerRequiredError extends Error {};

vi.mock("@/shared/api/community.api", () => ({
  fetchOwnerFeatures: (...args: unknown[]) => api.fetchOwnerFeatures(...args),
  fetchCommunityHome: (...args: unknown[]) => api.fetchCommunityHome(...args),
  saveCommunityAnnouncement: (...args: unknown[]) => api.saveCommunityAnnouncement(...args),
  setOwnerFeature: (...args: unknown[]) => api.setOwnerFeature(...args),
}));
vi.mock("@/shared/api/tenant-project.api", () => ({
  TenantOwnerRequiredError: ownerRequired,
}));

const { useCommunityAdmin } = await import("./useCommunityAdmin");

const labels = { failed: "Не вдалося", saved: "Збережено" };

const home = (announcement: { title: string; body: string } | null) => ({
  member: true,
  owner: true,
  tenant: { key: "shop", name: "Крамниця" },
  announcement: announcement ? { ...announcement, updatedAt: null } : null,
  limits: { title: 90, body: 4000 },
});

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchOwnerFeatures.mockResolvedValue([{ key: "shops", title: "Крамниці", enabled: true }]);
  api.fetchCommunityHome.mockResolvedValue(home(null));
});

describe("панель власника", () => {
  it("чернетка стартує з уже написаного оголошення", async () => {
    api.fetchCommunityHome.mockResolvedValue(home({ title: "Вітаю", body: "Текст" }));

    const { result } = renderHook(() => useCommunityAdmin(labels));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.title).toBe("Вітаю");
    expect(result.current.body).toBe("Текст");
    expect(result.current.features).toHaveLength(1);
  });

  it("збереження підтверджує себе і не бреше наступного кадру", async () => {
    api.saveCommunityAnnouncement.mockResolvedValue({
      title: "Нове",
      body: "Тіло",
      updatedAt: null,
    });

    const { result } = renderHook(() => useCommunityAdmin(labels));
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.setTitle("Нове"));
    await act(async () => {
      await result.current.save();
    });

    expect(api.saveCommunityAnnouncement).toHaveBeenCalledWith("Нове", "");
    expect(result.current.saved).toBe(true);
    expect(result.current.title).toBe("Нове");
  });

  it("перемикач фічі оновлює рядок, а не весь перелік", async () => {
    api.setOwnerFeature.mockResolvedValue(undefined);

    const { result } = renderHook(() => useCommunityAdmin(labels));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.toggleFeature("shops", false);
    });

    expect(api.setOwnerFeature).toHaveBeenCalledWith("shops", false);
    expect(result.current.features[0].enabled).toBe(false);
    expect(result.current.busyFeature).toBeNull();
  });

  it("403 під час завантаження — стан «керує власник», а не помилка", async () => {
    api.fetchOwnerFeatures.mockRejectedValue(new ownerRequired());

    const { result } = renderHook(() => useCommunityAdmin(labels));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.forbidden).toBe(true);
    expect(result.current.error).toBeNull();
  });

  it("збій збереження показує причину й не вдає успіх", async () => {
    api.saveCommunityAnnouncement.mockRejectedValue(new Error("boom"));

    const { result } = renderHook(() => useCommunityAdmin(labels));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.save();
    });

    expect(result.current.saved).toBe(false);
    expect(result.current.error).toBe(labels.failed);
  });
});
