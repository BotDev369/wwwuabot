// @vitest-environment jsdom
/**
 * Головна спільноти: дотик по картці веде сюди, а не в каталог. Перевіряємо
 * те, що робить її головною, — назву, зірки, факти, вхід і самі відгуки.
 *
 * @module web-platform-dev/src/pages/communities/CommunityLanding.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = {
  fetchCatalog: vi.fn(),
  fetchReviews: vi.fn(),
  joinCommunity: vi.fn(),
};
const nav = { navigate: vi.fn() };
const screens = { reload: vi.fn() };

vi.mock("react-router-dom", () => ({ useNavigate: () => nav.navigate }));
vi.mock("@wwwuabot/ui/nav", () => ({
  useScreenChrome: () => {},
  MENU_LABEL: "Меню",
}));
vi.mock("@/layout/menu-open", () => ({ useMenuOpen: () => vi.fn() }));
vi.mock("@/layout/useScreens", () => ({ useScreens: () => screens }));
vi.mock("@/shared/api/communities.api", () => ({
  fetchCatalog: (...args: unknown[]) => api.fetchCatalog(...args),
  fetchReviews: (...args: unknown[]) => api.fetchReviews(...args),
  joinCommunity: (...args: unknown[]) => api.joinCommunity(...args),
}));

const { CommunityLanding } = await import("./CommunityLanding");

const mandry = {
  key: "mandry",
  name: "Мандрівники",
  description: "Маршрути, яких немає в путівниках.",
  price: 49000,
  cover: "",
  mode: "request" as const,
  members: 63,
  features: [],
  member: true,
  invited: 0,
  rating: 4.9,
  reviews: 332,
  owner: "Ігор",
};

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchCatalog.mockResolvedValue([mandry]);
  api.fetchReviews.mockResolvedValue({ average: 4.9, count: 332, reviews: [] });
});

describe("головна спільноти", () => {
  it("називає спільноту, показує зірки, режим, людей, ціну й власника", async () => {
    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Мандрівники" })).toBeTruthy());
    expect(screen.getByText("4,9 (332)")).toBeTruthy();
    expect(screen.getByText("Приватна")).toBeTruthy();
    expect(screen.getByText("63 учасників")).toBeTruthy();
    expect(screen.getByText("490 ₴/міс")).toBeTruthy();
    expect(screen.getByText(/Ігор/)).toBeTruthy();
    expect(screen.getByText("Маршрути, яких немає в путівниках.")).toBeTruthy();
  });

  it("веде члена в спільноту, а не в каталог", async () => {
    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByText("Відкрити спільноту")).toBeTruthy());
    fireEvent.click(screen.getByText("Відкрити спільноту"));

    expect(nav.navigate).toHaveBeenCalledWith("/day");
  });

  it("показує відгуки з іменем, зірками й текстом", async () => {
    api.fetchReviews.mockResolvedValue({
      average: 5,
      count: 1,
      reviews: [
        {
          id: 1,
          rating: 5,
          body: "Найкращі маршрути.",
          createdAt: "2026-10-02 10:00:00",
          author: { name: "Оксана", photo: "" },
        },
      ],
    });

    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByText("Найкращі маршрути.")).toBeTruthy());
    expect(screen.getByText("Оксана")).toBeTruthy();
    expect(document.querySelector(".wb-comm-review-date")?.textContent).toMatch(/жовт.*2026/);
  });

  it("не член вступає з головної й перечитує дерево екранів", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...mandry, member: false }]);
    api.joinCommunity.mockResolvedValue({ status: "member", created: true });

    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByText("Приєднатися")).toBeTruthy());
    fireEvent.click(screen.getByText("Приєднатися"));

    await waitFor(() => expect(api.joinCommunity).toHaveBeenCalledWith("mandry"));
    expect(screens.reload).toHaveBeenCalled();
  });

  it("збій каталогу дає спробувати ще", async () => {
    api.fetchCatalog.mockRejectedValueOnce(new Error("down"));

    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByText("Спробувати ще")).toBeTruthy());
    fireEvent.click(screen.getByText("Спробувати ще"));

    await waitFor(() => expect(screen.getByRole("heading", { name: "Мандрівники" })).toBeTruthy());
  });

  it("без відгуків не малює зірок і каже це словами", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...mandry, rating: null, reviews: 0 }]);
    api.fetchReviews.mockResolvedValue({ average: null, count: 0, reviews: [] });

    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByText(/ще не писали відгуків/)).toBeTruthy());
    expect(document.querySelector(".wb-comm-rating")).toBeNull();
  });
});
