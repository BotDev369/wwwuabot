// @vitest-environment jsdom
/**
 * Каркас платформи: хедер і назва стоять **поза** сторінкою, тож вони є на
 * кожному екрані тим самим кодом. Меню платформи немає — головна показує
 * спільноти, а всередині спільноти людина ходить екранами й системною «назад».
 *
 * @module web-platform-dev/src/layout/PlatformShell.dom.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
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
const { useScreenChrome } = await import("@wwwuabot/ui/nav");

/** Екран, як справжній: він сам каже хедеру свою назву. */
function TrackerScreen(): React.ReactElement {
  useScreenChrome({ title: "Трекери" });
  return <p>екран трекерів</p>;
}

/** Вітрина спільнот на корені — той самий каркас, без нашої смуги. */
function DiscoverStub(): React.ReactElement {
  return <p>вітрина спільнот</p>;
}

function renderAt(entry: string): void {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route element={<PlatformShell />}>
          <Route index element={<DiscoverStub />} />
          <Route path="*" element={<TrackerScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

/** Реєстр у тесті: каркас бере з нього назву й крохи. */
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
  document.documentElement.removeAttribute("data-chrome");
  mocks.request.mockImplementation(async (url: string) => {
    if (url === "/api/screens") return { ok: true, screens: SCREENS };
    if (url === "/api/messages/badge") return 0;
    return { ok: true };
  });
});

describe("каркас", () => {
  it("тримає хедер і назву навколо сторінки — без меню платформи", async () => {
    renderAt("/trackers");

    expect(screen.getByText("екран трекерів")).toBeTruthy();
    // Меню більше немає: ні сайдбара, ні гамбургера.
    expect(screen.queryByLabelText("Навігація платформи")).toBeNull();
    expect(screen.queryByRole("button", { name: /Меню/ })).toBeNull();
    // Хедер малюється каркасом: крохи з реєстру ще до відповіді `/api/screens`.
    expect(document.querySelector(".wb-appbar__trail")?.textContent).toBe("Трекери");
    expect(document.querySelector(".wb-screen-head__title")?.textContent).toBe("Трекери");
    expect(document.documentElement.getAttribute("data-tone")).toBe("2");
  });

  it("головна — вітрина спільнот без нашої смуги й без тону", () => {
    renderAt("/");

    expect(screen.getByText("вітрина спільнот")).toBeTruthy();
    expect(document.querySelector(".wb-appbar")).toBeNull();
    expect(document.querySelector(".wb-screen-head")).toBeNull();
    expect(document.documentElement.getAttribute("data-chrome")).toBe("hero");
    expect(document.documentElement.getAttribute("data-tone")).toBeNull();
  });

  it("на головній ховає «←» — клієнт малює «✕»", () => {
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
            <Route index element={<DiscoverStub />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(exitFullscreen).toHaveBeenCalled();
    expect(requestFullscreen).not.toHaveBeenCalled();
    expect(hide).toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
    view.unmount();
    delete window.Telegram;
  });

  it("на внутрішньому екрані «назад» веде в історію", () => {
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

    renderAt("/trackers");

    expect(requestFullscreen).not.toHaveBeenCalled();
    expect(exitFullscreen).toHaveBeenCalled();
    expect(show).toHaveBeenCalled();
    expect(onClick).toHaveBeenCalled();
    delete window.Telegram;
  });

  it("холодний старт: доки `/api/screens` мовчить, назва екрана вже з реєстру", () => {
    // Перший кадр deep link'а в спільноту: відповіді ще немає (очікування, не
    // помилка), а каркас мусить знати, де людина стоїть.
    mocks.request.mockImplementation(() => new Promise(() => {}));

    render(
      <MemoryRouter initialEntries={["/communities"]}>
        <Routes>
          <Route element={<PlatformShell />}>
            <Route path="*" element={<p>каталог</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(document.querySelector(".wb-appbar__trail")?.textContent).toBe("Спільноти");
    expect(document.querySelector(".wb-screen-head__title")?.textContent).toBe("Спільноти");
  });

  it("каже журналу, що людина відкрила екран", async () => {
    renderAt("/trackers");

    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        "/api/user/event",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    expect(screen.getByText("екран трекерів")).toBeTruthy();
  });
});
