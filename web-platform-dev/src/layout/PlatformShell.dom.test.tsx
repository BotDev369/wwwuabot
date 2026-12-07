// @vitest-environment jsdom
/**
 * Каркас платформи: хедер і сайдбар стоять **поза** сторінкою, тож вони є на
 * кожному екрані тим самим кодом, а не копією в кожній сторінці.
 *
 * Журнал при цьому отримує один рядок «відкрив екран» — з каркаса, бо саме він
 * знає, що перехід стався.
 *
 * @module web-platform-dev/src/layout/PlatformShell.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
// `apiUpload` — сусід у тому ж клієнті: без нього смуга не імпортується взагалі.
// `apiFetchRaw` читає той самий `/api/screens` (реєстр розрізняє відмову за
// членством від збою мережі), тож делегує тому ж моку.
vi.mock("@/shared/api/client", () => ({
  apiFetch: mocks.request,
  apiFetchRaw: async (url: string) => ({
    ok: true,
    status: 200,
    json: async () => mocks.request(url),
  }),
  apiUpload: vi.fn(),
}));

const { PlatformShell } = await import("./PlatformShell");
const { EntryPage } = await import("@/pages/entry/EntryPage");
const { useScreenChrome } = await import("@wwwuabot/ui/nav");

/** Екран, як справжній: він сам каже хедеру свою назву. */
function TrackerScreen(): React.ReactElement {
  useScreenChrome({ title: "Трекери" });
  return <p>екран трекерів</p>;
}

function renderShell(): void {
  render(
    <MemoryRouter initialEntries={["/trackers"]}>
      <Routes>
        <Route element={<PlatformShell />}>
          <Route path="*" element={<TrackerScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

/** Вітрина входу — та сама оболонка, а не окремий каркас без хедера. */
function renderEntry(): void {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route element={<PlatformShell />}>
          <Route index element={<EntryPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

/** Реєстр у тесті: каркас бере з нього назву, крохи й пункти меню. */
const SCREENS = [
  {
    key: "trackers",
    parentKey: null,
    title: "Трекери",
    icon: "bar-chart",
    sortOrder: 10,
    inMenu: true,
    texts: {},
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  delete window.Telegram;
  mocks.request.mockImplementation(async (url: string) => {
    if (url === "/api/screens") return { ok: true, screens: SCREENS };
    if (url === "/api/messages/badge") return 0;
    return { ok: true };
  });
});

describe("каркас", () => {
  it("тримає хедер і навігацію навколо сторінки", async () => {
    renderShell();

    expect(screen.getByText("екран трекерів")).toBeTruthy();
    expect(screen.getByLabelText("Навігація платформи")).toBeTruthy();
    // Хедер малюється каркасом: крохи з реєстру ще до відповіді `/api/screens`.
    expect(document.querySelector(".wb-appbar__trail")?.textContent).toBe("Трекери");
    expect(screen.getByRole("button", { name: "Меню" })).toBeTruthy();
    // Верхівка екрана — назва й підпис на кольорі шапки, одна на всі екрани.
    expect(document.querySelector(".wb-screen-head__title")?.textContent).toBe("Трекери");
    expect(document.querySelector(".wb-screen-head__lead")?.textContent).toBe(
      "Мірки й записи: що рахуєте, те й бачите",
    );
    // Хром один на весь продукт: каркас не публікує ані тону розділу, ані
    // власного кольору шапки — усе береться з теми.
    expect(document.documentElement.getAttribute("data-tone")).toBeNull();
    expect(document.documentElement.getAttribute("style") ?? "").not.toContain("--chrome-");
    // Тема — рядок у шухляді меню: три рівні варіанти на власному місці, а не
    // кнопка в хедері й не список поверх пунктів.
    expect(screen.getByRole("radiogroup", { name: "Тема" })).toBeTruthy();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(document.querySelector(".wb-platform")).not.toBeNull();
  });

  it("вітрина `/` живе в тому самому каркасі, але без крошок і бренду в хедері", () => {
    renderEntry();

    // Перший екран головної — брендова обкладинка з назвою продукту.
    expect(screen.getByRole("heading", { name: "ПАЛЯНИЦЯ" })).toBeTruthy();
    expect(document.querySelector('.wb-story[data-story="hero"]')).toBeTruthy();
    // Каталог на головній не вбудований: він окрема сторінка `/communities`,
    // а другий кадр колоди — афіша спільнот ([`docs/HOME_STORIES.md`]).
    expect(screen.getByRole("heading", { name: "Усе для вашої спільноти" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Меню" })).toBeNull();
    expect(document.querySelector(".wb-appbar__brand-name")).toBeNull();
    expect(document.querySelector(".wb-appbar__trail")).toBeNull();
    // Нашого хедера на головній немає зовсім: її верх — смужки сторіз і тема,
    // а рідний хедер Telegram фарбується кольором.
    expect(document.querySelector(".wb-appbar")).toBeNull();
    // Меню в сторіз немає: у рядку стоїть тема — один знак.
    expect(screen.queryByRole("button", { name: "Меню" })).toBeNull();
    expect(document.querySelector(".wb-stories-top .wb-theme-btn")).not.toBeNull();
    // Хром клієнта — колір теми: тон розділу на обкладинці не ставиться.
    expect(document.documentElement.getAttribute("data-tone")).toBeNull();
  });

  it("на головній виходить із повного екрана і ховає «←» — клієнт малює «✕»", () => {
    const show = vi.fn();
    const hide = vi.fn();
    const onClick = vi.fn();
    const exitFullscreen = vi.fn();
    const requestFullscreen = vi.fn();
    window.Telegram = {
      WebApp: {
        exitFullscreen,
        requestFullscreen,
        BackButton: { show, hide, onClick, offClick: vi.fn() },
      },
    };

    const view = render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<PlatformShell />}>
            <Route index element={<EntryPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(exitFullscreen).toHaveBeenCalled();
    expect(requestFullscreen).not.toHaveBeenCalled();
    // Історії в кореня немає: «назад» там нема куди — лишається закрити.
    expect(hide).toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
    view.unmount();
    delete window.Telegram;
  });

  it("на внутрішньому екрані не входить у повний екран, а «назад» веде в історію", () => {
    const show = vi.fn();
    const onClick = vi.fn();
    const exitFullscreen = vi.fn();
    const requestFullscreen = vi.fn();
    window.Telegram = {
      WebApp: {
        exitFullscreen,
        requestFullscreen,
        BackButton: { show, hide: vi.fn(), onClick, offClick: vi.fn() },
      },
    };

    renderShell();

    // Рідна шапка клієнта лишається — як на головній: повного екрана немає.
    expect(requestFullscreen).not.toHaveBeenCalled();
    expect(exitFullscreen).toHaveBeenCalled();
    // Системна «назад» мусить вести в історію, а не закривати застосунок.
    expect(show).toHaveBeenCalled();
    expect(onClick).toHaveBeenCalled();
    delete window.Telegram;
  });

  it("холодний старт: доки `/api/screens` мовчить, назва екрана вже з реєстру", async () => {
    // Перший кадр deep link'а в спільноту: відповіді ще немає (не помилка, а
    // очікування), а каркас мусить знати, де людина стоїть, — інакше екран
    // виглядає порожнім.
    mocks.request.mockImplementation(() => new Promise(() => {}));

    render(
      <MemoryRouter initialEntries={["/trackers"]}>
        <Routes>
          <Route element={<PlatformShell />}>
            <Route path="*" element={<p>трекери</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(document.querySelector(".wb-appbar__trail")?.textContent).toBe("Трекери");
    expect(document.querySelector(".wb-screen-head__title")?.textContent).toBe("Трекери");
  });

  it("підсвічує пункт, у якому людина стоїть", async () => {
    renderShell();

    // `/trackers` — тепер звичайний пункт спільного списку: він мусить бути
    // поточним, а не просто існувати.
    const current = await screen.findByRole("link", { name: /Трекери/ });
    expect(current.getAttribute("aria-current")).toBe("page");
  });

  it("тримає фокус у меню й повертає його на кнопку після закриття", async () => {
    renderShell();

    const button = await screen.findByRole("button", { name: "Меню" });
    button.focus();
    fireEvent.click(button);

    // Фокус пішов у меню: сторінка під ним `inert`.
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Закрити меню" }));

    fireEvent.click(screen.getByRole("button", { name: "Закрити меню" }));
    await waitFor(() => expect(document.activeElement).toBe(button));
  });

  it("показує непрочитане на кнопці меню з того самого лічильника", async () => {
    mocks.request.mockImplementation(async (url: string) => {
      if (url === "/api/screens") return { ok: true, screens: SCREENS };
      if (url === "/api/messages/badge") return { ok: true, unread: 3 };
      return { ok: true };
    });

    renderShell();

    const menu = await screen.findByRole("button", { name: /Меню \(3\)/ });
    expect(menu.querySelector(".wb-menubtn__badge")?.textContent).toBe("3");
  });

  it("каже журналу, що людина відкрила екран", async () => {
    renderShell();

    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        "/api/user/event",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    expect(screen.getByText("екран трекерів")).toBeTruthy();
  });
});
