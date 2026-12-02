// @vitest-environment jsdom
/**
 * Головна — вітрина спільнот: картки без кнопок, теги-чіпи й фільтри.
 * Дотик по картці — єдина дія: член заходить у спільноту, відкрита впускає
 * одразу, приватна лишає прохання словами.
 *
 * @module web-platform-dev/src/pages/communities/CommunitiesPage.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const api = {
  fetchCatalog: vi.fn(),
  joinCommunity: vi.fn(),
  createInvite: vi.fn(),
  leaveCommunity: vi.fn(),
};
const nav = { navigate: vi.fn() };
const screens = { reload: vi.fn(), rows: [], ready: true };

vi.mock("react-router-dom", () => ({ useNavigate: () => nav.navigate }));

const limited = class JoinRateLimitedError extends Error {
  constructor(
    readonly scope: "user" | "community",
    readonly retryAfterSeconds: number,
  ) {
    super("join_rate_limited");
  }
};
const cannotLeave = class CannotLeaveError extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
};

vi.mock("@/shared/api/communities.api", () => ({
  fetchCatalog: (...args: unknown[]) => api.fetchCatalog(...args),
  joinCommunity: (...args: unknown[]) => api.joinCommunity(...args),
  createInvite: (...args: unknown[]) => api.createInvite(...args),
  leaveCommunity: (...args: unknown[]) => api.leaveCommunity(...args),
  JoinRateLimitedError: limited,
  CannotLeaveError: cannotLeave,
}));
vi.mock("@wwwuabot/ui/nav", () => ({ useScreenChrome: () => {} }));
vi.mock("@/layout/useScreens", () => ({ useScreens: () => screens }));

const { CommunitiesPage } = await import("./CommunitiesPage");

const shop = {
  key: "shop",
  name: "Крамниця",
  description: "Товари для дому та саду",
  price: 0,
  cover: "",
  mode: "open" as const,
  members: 3,
  features: ["Трекери", "Нотатки"],
  member: false,
  invited: 0,
  rating: null,
  reviews: 0,
  owner: "Оксана",
};

const garden = {
  key: "garden",
  name: "Сад",
  description: "Грядки й сезони",
  price: 49000,
  cover: "",
  mode: "request" as const,
  members: 8,
  features: ["Нотатки"],
  member: false,
  invited: 0,
  rating: 4.9,
  reviews: 332,
  owner: "Ігор",
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.fetchCatalog.mockResolvedValue([shop]);
});

describe("вітрина спільнот", () => {
  it("показує обкладинку, назву, опис, людей і ціну — без жодної кнопки дії", async () => {
    render(<CommunitiesPage />);

    await waitFor(() => expect(screen.getByText("Крамниця")).toBeTruthy());
    expect(screen.getByText("Товари для дому та саду")).toBeTruthy();
    // Люди — просто число, як у Skool; слово «людей» картка не пише.
    expect(within(screen.getByRole("button", { name: /Крамниця/ })).getByText("3")).toBeTruthy();
    expect(screen.getByText("Безкоштовно")).toBeTruthy();
    // Картка — це і є вхід, тож окремих кнопок «Вступити»/«Відкрити» немає.
    expect(screen.queryByText("Вступити")).toBeNull();
    expect(screen.queryByText("Відкрити")).toBeNull();
    expect(screen.queryByText("Запросити друга")).toBeNull();
    // Уся картка — одна кнопка з назвою спільноти в підписі.
    expect(screen.getByRole("button", { name: /Крамниця/ })).toBeTruthy();
  });

  it("показує зірки й кількість відгуків, коли вони є", async () => {
    api.fetchCatalog.mockResolvedValue([garden]);

    render(<CommunitiesPage />);

    await waitFor(() => expect(screen.getByText("4,9 (332)")).toBeTruthy());
  });

  it("без відгуків не малює порожніх зірок", async () => {
    render(<CommunitiesPage />);

    await waitFor(() => expect(screen.getByText("Крамниця")).toBeTruthy());
    expect(screen.queryByText(/0,0 \(/)).toBeNull();
  });

  it("ціна за місяць стоїть у рядку картки, а не в кнопці", async () => {
    api.fetchCatalog.mockResolvedValue([garden]);

    render(<CommunitiesPage />);

    await waitFor(() => expect(screen.getByText("490 ₴/міс")).toBeTruthy());
    expect(within(screen.getByRole("button", { name: /Сад/ })).getByText("8")).toBeTruthy();
  });

  it("член заходить у спільноту дотиком по картці", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...shop, member: true }]);

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Крамниця")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: /Крамниця/ }));

    // Вибір спільноти запам'ятовується, дерево перечитується, і людина йде
    // на перший екран спільноти — не в каталог.
    expect(localStorage.getItem("wb.platform.tenant")).toBe("shop");
    expect(screens.reload).toHaveBeenCalled();
    // Дім спільноти — головна на `/`, а не каталог: раніше тут стояв перший
    // екран реєстру, і дотик по картці відкривав той самий каталог.
    expect(nav.navigate).toHaveBeenCalledWith("/");
  });

  it("відкрита спільнота впускає й одразу відкриває", async () => {
    api.joinCommunity.mockResolvedValue({ status: "member", created: true });

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Крамниця")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: /Крамниця/ }));

    await waitFor(() => expect(nav.navigate).toHaveBeenCalled());
    expect(api.joinCommunity).toHaveBeenCalledWith("shop");
    expect(localStorage.getItem("wb.platform.tenant")).toBe("shop");
  });

  it("приватна лишає прохання й каже це словами замість переходу", async () => {
    api.fetchCatalog.mockResolvedValue([garden]);
    api.joinCommunity.mockResolvedValue({ status: "requested", created: true });

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Сад")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: /Сад/ }));

    await waitFor(() => expect(screen.getByText(/Прохання надіслано/)).toBeTruthy());
    expect(nav.navigate).not.toHaveBeenCalled();
  });

  it("ліміт людини пояснюється словами, а не «помилка»", async () => {
    api.joinCommunity.mockRejectedValue(new limited("user", 3600));

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Крамниця")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: /Крамниця/ }));

    await waitFor(() => expect(screen.getByText(/Забагато спроб за годину/)).toBeTruthy());
  });

  it("теги зібрані з фіч спільнот і фільтрують вітрину", async () => {
    api.fetchCatalog.mockResolvedValue([shop, garden]);

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Крамниця")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "Трекери" }));

    expect(screen.getByText("Крамниця")).toBeTruthy();
    expect(screen.queryByText("Сад")).toBeNull();
  });

  it("пошук шукає за назвою, описом і фічами", async () => {
    api.fetchCatalog.mockResolvedValue([shop, garden]);

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Крамниця")).toBeTruthy());

    fireEvent.change(screen.getByLabelText("Пошук спільнот"), { target: { value: "грядки" } });

    expect(screen.getByText("Сад")).toBeTruthy();
    expect(screen.queryByText("Крамниця")).toBeNull();
  });

  it("фільтри відкриваються кнопкою й мають ціну, тип і порядок", async () => {
    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Крамниця")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "Фільтри" }));

    expect(screen.getByText("Ціна")).toBeTruthy();
    expect(screen.getByText("Тип")).toBeTruthy();
    expect(screen.getByText("Порядок")).toBeTruthy();
  });

  it("фільтр «Платні» лишає тільки платні спільноти", async () => {
    api.fetchCatalog.mockResolvedValue([shop, garden]);

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Крамниця")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "Фільтри" }));
    fireEvent.click(screen.getByLabelText("Платні"));

    expect(screen.getByText("Сад")).toBeTruthy();
    expect(screen.queryByText("Крамниця")).toBeNull();
  });

  it("порожній каталог каже це прямо", async () => {
    api.fetchCatalog.mockResolvedValue([]);

    render(<CommunitiesPage />);

    await waitFor(() =>
      expect(screen.getByText("Поки що немає спільнот, до яких можна доєднатися.")).toBeTruthy(),
    );
  });

  it("збій мережі дає спробувати ще", async () => {
    api.fetchCatalog.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce([shop]);

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Спробувати ще")).toBeTruthy());

    fireEvent.click(screen.getByText("Спробувати ще"));

    await waitFor(() => expect(screen.getByText("Крамниця")).toBeTruthy());
  });
});
