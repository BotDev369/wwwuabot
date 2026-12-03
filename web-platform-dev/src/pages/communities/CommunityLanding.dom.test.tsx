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
  saveReview: vi.fn(),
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
  saveReview: (...args: unknown[]) => api.saveReview(...args),
  REVIEW_BODY_MAX: 600,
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
  localStorage.clear();
  api.fetchCatalog.mockResolvedValue([mandry]);
  api.fetchReviews.mockResolvedValue({ average: 4.9, count: 332, reviews: [] });
});

describe("головна спільноти", () => {
  it("називає спільноту, показує зірки, режим, людей, ціну й власника", async () => {
    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Мандрівники" })).toBeTruthy());
    // Та сама цифра стоїть у шапці відгуків: рядок оцінки й заголовок збігаються.
    expect(screen.getAllByText("4,9 · відгуків: 332").length).toBeGreaterThan(0);
    expect(screen.getByText("Приватна")).toBeTruthy();
    expect(screen.getByText("63 учасників")).toBeTruthy();
    expect(screen.getByText("490 ₴/міс")).toBeTruthy();
    expect(screen.getByText(/Ігор/)).toBeTruthy();
    // Опис стоїть і в аркуші, і в правій колонці — як у Skool.
    expect(screen.getAllByText("Маршрути, яких немає в путівниках.").length).toBeGreaterThan(0);
  });

  it("не тримає закріпленої кнопки, а серце ставить на лінію назви", async () => {
    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Мандрівники" })).toBeTruthy());
    // У Skool на сторінці спільноти немає жодної закріпленої кнопки.
    expect(document.querySelector(".wb-comm-dock")).toBeNull();
    const heart = document.querySelector(".wb-comm-heart");
    expect(heart).toBeTruthy();
    // Серце стоїть у блоці назви, а не в рядку рейтингу.
    expect(heart?.parentElement?.className).toBe("wb-comm-head");
    expect(document.querySelector(".wb-comm-rating .wb-comm-heart")).toBeNull();
    expect(screen.getByRole("button", { name: "Додати в обране" })).toBeTruthy();
  });

  it("гостю в смузі пише «Увійти», а не «Відкрити»", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...mandry, member: false }]);

    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByRole("button", { name: "Увійти" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Відкрити" })).toBeNull();
  });

  it("веде члена в спільноту, а не в каталог", async () => {
    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() =>
      expect(screen.getAllByText("Відкрити спільноту").length).toBeGreaterThan(0),
    );
    fireEvent.click(screen.getAllByText("Відкрити спільноту")[0]);

    // Вибір сесії ставить саме вхід — дотик по картці ще не вхід.
    expect(localStorage.getItem("wb.platform.tenant")).toBe("mandry");
    expect(screens.reload).toHaveBeenCalled();
    expect(nav.navigate).toHaveBeenCalledWith("/day");
  });

  it("назад веде на головну платформи, а не в каталог", async () => {
    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Мандрівники" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "На головну" }));

    expect(nav.navigate).toHaveBeenCalledWith("/");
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

    await waitFor(() => expect(screen.getAllByText(/Приєднатися/).length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByText(/Приєднатися/)[0]);

    await waitFor(() => expect(api.joinCommunity).toHaveBeenCalledWith("mandry"));
    expect(screens.reload).toHaveBeenCalled();
    await waitFor(() => expect(nav.navigate).toHaveBeenCalledWith("/day"));
  });

  it("збій каталогу дає спробувати ще", async () => {
    api.fetchCatalog.mockRejectedValueOnce(new Error("down"));

    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByText("Спробувати ще")).toBeTruthy());
    fireEvent.click(screen.getByText("Спробувати ще"));

    await waitFor(() => expect(screen.getByRole("heading", { name: "Мандрівники" })).toBeTruthy());
  });

  it("учасник ставить зірки й зберігає свій відгук", async () => {
    api.saveReview.mockResolvedValue(undefined);

    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByText("Ваш відгук")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Оцінка 4 із 5" }));
    fireEvent.change(screen.getByLabelText("Відгук"), { target: { value: "  Гарно  " } });
    fireEvent.click(screen.getByText("Зберегти відгук"));

    await waitFor(() => expect(api.saveReview).toHaveBeenCalledWith("mandry", 4, "Гарно"));
    await waitFor(() => expect(screen.getByText("Дякуємо! Відгук збережено.")).toBeTruthy());
  });

  it("без оцінки кнопка мовчить, а збій каже про себе", async () => {
    api.saveReview.mockRejectedValue(new Error("down"));

    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByText("Ваш відгук")).toBeTruthy());
    expect(screen.getByText("Зберегти відгук").closest("button")?.disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Оцінка 5 із 5" }));
    fireEvent.click(screen.getByText("Зберегти відгук"));

    await waitFor(() =>
      expect(screen.getByText("Не вдалося зберегти відгук. Спробуйте ще раз.")).toBeTruthy(),
    );
  });

  it("не член форми відгуку не бачить", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...mandry, member: false }]);

    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getAllByText(/Приєднатися/).length).toBeGreaterThan(0));
    expect(screen.queryByText("Ваш відгук")).toBeNull();
  });

  it("без відгуків не малює зірок і каже це словами", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...mandry, rating: null, reviews: 0 }]);
    api.fetchReviews.mockResolvedValue({ average: null, count: 0, reviews: [] });

    render(<CommunityLanding communityKey="mandry" />);

    await waitFor(() => expect(screen.getByText(/ще не писали відгуків/)).toBeTruthy());
    // Зірок немає, але рядок оцінки лишається: у ньому серце й слова замість цифр.
    expect(screen.getByText("Ще без оцінки")).toBeTruthy();
    expect(document.querySelectorAll(".wb-comm-star.is-on")).toHaveLength(0);
  });
});
