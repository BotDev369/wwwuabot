// @vitest-environment jsdom
/**
 * Каталог: картки, вступ одним дотиком, лінк-запрошення й вихід.
 *
 * @module web-platform-dev/src/pages/communities/CommunitiesPage.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = {
  fetchCatalog: vi.fn(),
  joinCommunity: vi.fn(),
  createInvite: vi.fn(),
  leaveCommunity: vi.fn(),
};
const dialog = { confirm: vi.fn(async () => true) };
const nav = { navigate: vi.fn() };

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
vi.mock("@wwwuabot/ui/dialog", () => ({ useDialog: () => dialog }));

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
};

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchCatalog.mockResolvedValue([shop]);
  dialog.confirm.mockResolvedValue(true);
});

describe("екран каталогу", () => {
  it("показує назву, кількість людей і підключені фічі", async () => {
    render(<CommunitiesPage />);

    await waitFor(() => expect(screen.getByText("Крамниця")).toBeTruthy());
    expect(screen.getByText("3 людини")).toBeTruthy();
    // Фічі — окремі теги картки: так вони не злипаються в один рядок тексту.
    expect(screen.getByText("Трекери")).toBeTruthy();
    expect(screen.getByText("Нотатки")).toBeTruthy();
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

  it("уже член — без кнопки вступу, але зі своїми діями", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...shop, member: true, invited: 2 }]);

    render(<CommunitiesPage />);

    await waitFor(() => expect(screen.getByText("Ви вже тут")).toBeTruthy());
    expect(screen.queryByText("Вступити")).toBeNull();
    // Кількість запрошених — факт, а не кнопка: нуль теж кажеться вголос.
    expect(screen.getByText("Запрошено: 2")).toBeTruthy();
    expect(screen.getByText("Запросити друга")).toBeTruthy();
    expect(screen.getByText("Вийти")).toBeTruthy();
  });

  it("зі спільноти, де вже член, є куди зайти — і вибір запам'ятовується", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...shop, member: true }]);
    localStorage.clear();

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Відкрити")).toBeTruthy());

    fireEvent.click(screen.getByText("Відкрити"));

    // Дерево екранів належить спільноті: без зміни вибору «Відкрити» відкривало
    // б ту саму сторінку, з якої людина прийшла.
    expect(localStorage.getItem("wb.platform.tenant")).toBe("shop");
    expect(nav.navigate).toHaveBeenCalledWith("/");
  });

  it("нуль запрошених — це не порожнє місце", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...shop, member: true }]);

    render(<CommunitiesPage />);

    await waitFor(() => expect(screen.getByText("Ще нікого не запрошували")).toBeTruthy());
  });

  it("запрошення показує готовий лінк, а не «скопіюйте десь»", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...shop, member: true }]);
    api.createInvite.mockResolvedValue({
      key: "shop",
      code: "inv-8f3k2q",
      deepLink: "https://t.me/wwwuabot?start=p_shop_inv-8f3k2q",
      invited: 0,
    });

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Запросити друга")).toBeTruthy());

    fireEvent.click(screen.getByText("Запросити друга"));

    await waitFor(() =>
      expect(
        screen.getByDisplayValue("https://t.me/wwwuabot?start=p_shop_inv-8f3k2q"),
      ).toBeTruthy(),
    );
    expect(api.createInvite).toHaveBeenCalledWith("shop");
  });

  it("вихід питає підтвердження й виходить саме з цієї спільноти", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...shop, member: true }]);
    api.leaveCommunity.mockResolvedValue(undefined);

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Вийти")).toBeTruthy());

    fireEvent.click(screen.getByText("Вийти"));

    await waitFor(() => expect(api.leaveCommunity).toHaveBeenCalledWith("shop"));
    expect(dialog.confirm).toHaveBeenCalledWith(
      expect.stringContaining("Крамниця"),
      expect.objectContaining({ tone: "danger" }),
    );
    // Після виходу картка знову пропонує вступ — стан не лишається «я тут».
    await waitFor(() => expect(screen.getByText("Вступити")).toBeTruthy());
  });

  it("скасоване підтвердження не виходить", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...shop, member: true }]);
    dialog.confirm.mockResolvedValue(false);

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Вийти")).toBeTruthy());

    fireEvent.click(screen.getByText("Вийти"));

    await waitFor(() => expect(dialog.confirm).toHaveBeenCalled());
    expect(api.leaveCommunity).not.toHaveBeenCalled();
  });

  it("власнику сервер каже причину — екран її повторює", async () => {
    api.fetchCatalog.mockResolvedValue([{ ...shop, member: true }]);
    api.leaveCommunity.mockRejectedValue(new cannotLeave("owner_cannot_leave"));

    render(<CommunitiesPage />);
    await waitFor(() => expect(screen.getByText("Вийти")).toBeTruthy());

    fireEvent.click(screen.getByText("Вийти"));

    await waitFor(() => expect(screen.getByText(/Ви власник цієї спільноти/)).toBeTruthy());
  });
});
