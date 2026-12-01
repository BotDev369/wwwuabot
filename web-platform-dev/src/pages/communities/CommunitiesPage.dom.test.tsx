// @vitest-environment jsdom
/**
 * Каталог: картки, один дотик до вступу й відмова ліміту словами.
 *
 * @module web-platform-dev/src/pages/communities/CommunitiesPage.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = { fetchCatalog: vi.fn(), joinCommunity: vi.fn() };
const limited = class JoinRateLimitedError extends Error {
  constructor(
    readonly scope: "user" | "community",
    readonly retryAfterSeconds: number,
  ) {
    super("join_rate_limited");
  }
};

vi.mock("@/shared/api/communities.api", () => ({
  fetchCatalog: (...args: unknown[]) => api.fetchCatalog(...args),
  joinCommunity: (...args: unknown[]) => api.joinCommunity(...args),
  JoinRateLimitedError: limited,
}));
vi.mock("@wwwuabot/ui/nav", () => ({ useScreenChrome: () => {} }));

const { CommunitiesPage } = await import("./CommunitiesPage");

const shop = {
  key: "shop",
  name: "Крамниця",
  mode: "open" as const,
  members: 3,
  features: ["Трекери", "Нотатки"],
  member: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchCatalog.mockResolvedValue([shop]);
});

describe("екран каталогу", () => {
  it("показує назву, кількість людей і підключені фічі", async () => {
    render(<CommunitiesPage />);

    await waitFor(() => expect(screen.getByText("Крамниця")).toBeTruthy());
    expect(screen.getByText("3 людини")).toBeTruthy();
    expect(screen.getByText("Трекери · Нотатки")).toBeTruthy();
    expect(screen.getByText("Вступити")).toBeTruthy();
  });

  it("режим прохання змінює слово на кнопці", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...shop, mode: "request" }]);

    render(<CommunitiesPage />);

    await waitFor(() => expect(screen.getByText("Запросити доступ")).toBeTruthy());
  });

  it("дотик вступає саме в цю спільноту й показує результат", async () => {
    api.joinCommunity.mockResolvedValue({ status: "member", created: true });

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Вступити")).toBeTruthy());

    fireEvent.click(screen.getByText("Вступити"));

    await waitFor(() => expect(screen.getByText(/Ви в спільноті «Крамниця»/)).toBeTruthy());
    expect(api.joinCommunity).toHaveBeenCalledWith("shop");
  });

  it("ліміт людини пояснюється словами, а не «помилка»", async () => {
    api.joinCommunity.mockRejectedValue(new limited("user", 3600));

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Вступити")).toBeTruthy());

    fireEvent.click(screen.getByText("Вступити"));

    await waitFor(() => expect(screen.getByText(/Забагато спроб за годину/)).toBeTruthy());
  });

  it("порожній каталог каже це прямо", async () => {
    api.fetchCatalog.mockResolvedValue([]);

    render(<CommunitiesPage />);

    await waitFor(() =>
      expect(screen.getByText("Поки що немає спільнот, до яких можна доєднатися.")).toBeTruthy(),
    );
  });

  it("уже член — без кнопки вступу", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...shop, member: true }]);

    render(<CommunitiesPage />);

    await waitFor(() => expect(screen.getByText("Ви вже тут")).toBeTruthy());
    expect(screen.queryByText("Вступити")).toBeNull();
  });
});
