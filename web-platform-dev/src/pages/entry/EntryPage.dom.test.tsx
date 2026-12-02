// @vitest-environment jsdom
/**
 * Головна — вітрина Skool Discover: назва, посилання створення, пошук і сітка
 * карток, і жодної брендової обкладинки першим блоком (вона відсувала Discover).
 *
 * @module web-platform-dev/src/pages/entry/EntryPage.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const api = {
  fetchCatalog: vi.fn(),
  fetchReviews: vi.fn(),
  joinCommunity: vi.fn(),
  saveReview: vi.fn(),
};
const nav = { navigate: vi.fn() };

vi.mock("react-router-dom", () => ({ useNavigate: () => nav.navigate }));
vi.mock("@wwwuabot/ui/nav", () => ({
  useScreenChrome: () => {},
  MENU_LABEL: "Меню",
}));
vi.mock("@/layout/menu-open", () => ({ useMenuOpen: () => vi.fn() }));
vi.mock("@/shared/api/communities.api", () => ({
  fetchCatalog: (...args: unknown[]) => api.fetchCatalog(...args),
  fetchReviews: (...args: unknown[]) => api.fetchReviews(...args),
  joinCommunity: (...args: unknown[]) => api.joinCommunity(...args),
  saveReview: (...args: unknown[]) => api.saveReview(...args),
  REVIEW_BODY_MAX: 600,
}));

const { EntryPage } = await import("./EntryPage");

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.fetchCatalog.mockResolvedValue([
    {
      key: "mandry",
      name: "Мандрівники",
      description: "",
      price: 0,
      cover: "",
      mode: "open" as const,
      members: 8,
      features: [],
      member: false,
      invited: 0,
      rating: null,
      reviews: 0,
      owner: "",
    },
  ]);
});

describe("головна", () => {
  it("починається з вітрини, а не з брендової обкладинки", async () => {
    render(<EntryPage />);

    expect(screen.getByRole("heading", { name: "Відкрийте спільноти" })).toBeTruthy();
    // «або» — звичайним кольором, саме посилання — синє, як у Skool.
    expect(screen.getByText("або")).toBeTruthy();
    expect(screen.getByText("створіть власну")).toBeTruthy();
    // Перший блок — шапка вітрини, обкладинки «ПАЛЯНИЦЯ» на ній немає.
    expect(document.querySelector(".wb-showcase-hero")).toBeNull();
    expect(screen.queryByRole("heading", { name: "ПАЛЯНИЦЯ" })).toBeNull();
  });

  it("має смугу зі знаком продукту й пошук над сіткою", async () => {
    render(<EntryPage />);

    expect(document.querySelector(".wb-disc-top")).toBeTruthy();
    expect(screen.getByPlaceholderText(/Пошук/)).toBeTruthy();
    await waitFor(() =>
      expect(document.querySelectorAll(".wb-disc-card").length).toBeGreaterThan(0),
    );
  });
});
