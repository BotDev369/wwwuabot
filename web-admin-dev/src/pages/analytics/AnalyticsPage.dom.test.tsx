// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EventList, EventSummary, UserEvent } from "@wwwuabot/shared/events";

const api = vi.hoisted(() => ({
  summary: vi.fn(),
  events: vi.fn(),
  cleanup: vi.fn(),
  users: vi.fn(),
  matrix: vi.fn(),
  projects: vi.fn(),
  places: vi.fn(),
}));

vi.mock("../../shared/api/events.api", () => ({
  fetchEventSummary: api.summary,
  fetchEvents: api.events,
  cleanupEvents: api.cleanup,
  fetchEventUsers: api.users,
  fetchEventMatrix: api.matrix,
  fetchEventProjects: api.projects,
  fetchEventPlaces: api.places,
}));

const { AnalyticsPage } = await import("./AnalyticsPage");
const { rememberSessionSide } = await import("../../shared/api/session-side");
const { DialogProvider } = await import("@wwwuabot/ui/dialog");

const PERSON = { userId: 7, firstName: "Сергій", lastName: "Дискант", username: "DiskantSergiy" };

const SUMMARY: EventSummary = {
  from: "2026-10-01T00:00:00.000Z",
  to: "2026-10-02T00:00:00.000Z",
  total: 3,
  bySurface: { bot: 2, platform: 1 },
  usersTotal: 1,
  users: [{ ...PERSON, count: 3, lastAt: "2026-10-01 12:00:00" }],
};

const botEvent: UserEvent = {
  id: 1,
  tenantId: null,
  surface: "bot",
  kind: "command",
  action: "/start",
  details: null,
  status: "ok",
  createdAt: "2026-10-01 12:00:00",
  ...PERSON,
};

const platformEvent: UserEvent = {
  ...botEvent,
  id: 2,
  surface: "platform",
  kind: "request",
  action: "GET /api/favorites",
};

const list = (items: UserEvent[], total = items.length): EventList => ({
  from: SUMMARY.from,
  to: SUMMARY.to,
  total,
  items,
});

beforeEach(() => {
  // Саме `reset`: «once»-відповіді, які тест не використав, інакше дістаються
  // наступному тестові, і той бачить чужі дані.
  vi.resetAllMocks();
  // Вигляд екрана переживає перезавантаження вкладки — тест мусить починати
  // з чистого аркуша, інакше бачить режим попереднього тесту.
  sessionStorage.clear();
  rememberSessionSide(null);
  api.summary.mockResolvedValue(SUMMARY);
  api.events.mockResolvedValue(list([botEvent]));
  api.matrix.mockResolvedValue({
    from: SUMMARY.from,
    to: SUMMARY.to,
    days: ["2026-10-01", "2026-10-02"],
    total: 12,
    rows: [
      {
        key: "tenant:main",
        label: "Головний",
        depth: 0,
        kind: "project",
        total: 12,
        counts: [9, 3],
      },
      {
        key: "surface:platform",
        label: "Платформа",
        depth: 1,
        kind: "surface",
        total: 12,
        counts: [9, 3],
      },
      {
        key: "platform.trackers",
        label: "Трекери",
        depth: 2,
        kind: "screen",
        total: 8,
        counts: [5, 3],
      },
      {
        key: "platform.trackers.trackers.entry",
        label: "Записав трекер",
        depth: 3,
        kind: "action",
        total: 4,
        counts: [4, 0],
      },
    ],
  });
  api.users.mockResolvedValue([
    { ...PERSON, count: 3, lastAt: "2026-10-01 12:00:00" },
    { userId: 9, firstName: null, lastName: null, username: null, count: 1, lastAt: "—" },
  ]);
  api.projects.mockResolvedValue({
    from: SUMMARY.from,
    to: SUMMARY.to,
    projects: [
      {
        tenantId: 1,
        key: "main",
        name: "Головний",
        total: 3,
        users: 1,
        lastAt: "2026-10-01 12:00:00",
      },
    ],
  });
  api.places.mockResolvedValue({
    from: SUMMARY.from,
    to: SUMMARY.to,
    tenant: { id: 1, key: "main", name: "Головний" },
    placesTotal: 0,
    places: [],
  });
});

describe("екран «Аналітика»", () => {
  it("показує зведення й людей діапазону", async () => {
    render(<AnalyticsPage />);

    expect(await screen.findByText("Сергій Дискант")).toBeTruthy();
    // Зведення — знаки з підказкою, а не підписи під числом.
    expect(screen.getByTitle("подій").textContent).toBe("3");
    expect(screen.getByTitle("у боті").textContent).toBe("2");
    expect(screen.getByTitle("на платформі").textContent).toBe("1");
    // Закритий акордеон: ім'я й хендл, номера немає — він у розкритому.
    expect(screen.getByText("@DiskantSergiy")).toBeTruthy();
    expect(screen.queryByText("ID 7")).toBeNull();
  });

  it("розгортає людину й тягне саме її дії", async () => {
    render(<AnalyticsPage />);
    const head = await screen.findByRole("button", { name: /Сергій Дискант/ });

    await userEvent.click(head);

    await waitFor(() => expect(screen.getByText("/start")).toBeTruthy());
    // Номер показується лише під розкритим акордеоном.
    expect(screen.getByText("ID 7")).toBeTruthy();
    expect(api.events).toHaveBeenCalledWith(expect.objectContaining({ userId: 7, limit: 100 }));
    // Повторний дотик закриває акордеон, а не тягне ті самі дії вдруге.
    await userEvent.click(head);
    expect(screen.queryByText("/start")).toBeNull();
    expect(api.events).toHaveBeenCalledTimes(1);
  });

  it("показує завантаження розгорнутої людини, доки її запит не завершився", async () => {
    let resolveEvents: (value: EventList) => void = () => undefined;
    api.events.mockReturnValueOnce(
      new Promise<EventList>((resolve) => {
        resolveEvents = resolve;
      }),
    );
    render(<AnalyticsPage />);
    const head = await screen.findByRole("button", { name: /Сергій Дискант/ });

    await userEvent.click(head);

    expect(await screen.findByText("Завантаження дій…")).toBeTruthy();
    await act(async () => {
      resolveEvents(list([botEvent]));
    });
    expect(await screen.findByText("/start")).toBeTruthy();
    expect(screen.queryByText("Завантаження дій…")).toBeNull();
  });

  it("«За часом» показує суцільний список із людиною в рядку", async () => {
    api.events.mockResolvedValue(list([platformEvent, botEvent]));
    render(<AnalyticsPage />);

    await userEvent.click(screen.getByRole("tab", { name: "За часом" }));

    // Рядок — назва сторінки/дії без методу й без дієслова.
    await waitFor(() => expect(screen.getByText("/api/favorites")).toBeTruthy());
    expect(screen.queryByText("GET")).toBeNull();
    // Обидві події — однієї людини, тож ім'я в кожному рядку.
    expect(screen.getAllByText("Сергій Дискант")).toHaveLength(2);
    expect(api.events.mock.calls[0]?.[0]).not.toHaveProperty("userId");
  });

  it("«Таблиця» показує динаміку по днях, а не одне число", async () => {
    render(<AnalyticsPage />);
    await screen.findByText("Сергій Дискант");

    await userEvent.click(screen.getByRole("tab", { name: "Таблиця" }));

    const table = await screen.findByRole("table");
    // Шапка + чотири рівні групування: проєкт, поверхня, екран, дія.
    expect(within(table).getAllByRole("row")).toHaveLength(5);
    expect(within(table).getByText("Записав трекер")).toBeTruthy();
    expect(within(table).getByText("Усього")).toBeTruthy();
    expect(api.matrix).toHaveBeenCalledWith(
      expect.objectContaining({ from: expect.any(String), to: expect.any(String) }),
      null,
    );
  });

  it("період вибирають у модалці, а кнопка називає обране", async () => {
    render(<AnalyticsPage />);
    await screen.findByText("Сергій Дискант");

    // Кнопка показує поточний період і відкриває поверхню.
    const trigger = screen.getByRole("button", { name: /Доба/ });
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    await userEvent.click(trigger);
    await userEvent.click(await screen.findByRole("button", { name: "Тиждень" }));

    await waitFor(() => expect(api.summary).toHaveBeenCalledTimes(2));
    // Готовий проміжок застосовується дотиком і закриває поверхню.
    expect(screen.queryByRole("dialog", { name: "Період" })).toBeNull();
    expect(screen.getByRole("button", { name: /Тиждень/ })).toBeTruthy();
  });

  it("«Період» бере межі з модалки й лишається обраним", async () => {
    render(<AnalyticsPage />);
    await screen.findByText("Сергій Дискант");

    await userEvent.click(screen.getByRole("button", { name: /Доба/ }));
    // date-полю значення дають зміною, а не посимвольним набором.
    fireEvent.change(screen.getByLabelText("Від"), { target: { value: "2026-10-01T00:00" } });
    fireEvent.change(screen.getByLabelText("До"), { target: { value: "2026-10-02T00:00" } });
    await userEvent.click(screen.getByRole("button", { name: "Застосувати" }));

    await waitFor(() => expect(api.summary).toHaveBeenCalledTimes(2));
    expect(api.summary.mock.calls[1]?.[0]).toEqual({
      from: new Date("2026-10-01T00:00").toISOString(),
      to: new Date("2026-10-02T00:00").toISOString(),
    });
    expect(screen.getByRole("button", { name: /Період/ }).textContent).toContain("Період");
  });

  it("«Оновити» перечитує журнал, зсуває вікно й каже, коли це було", async () => {
    render(<AnalyticsPage />);
    await screen.findByText("Сергій Дискант");
    const firstTo = api.summary.mock.calls[0]?.[0].to as string;

    await userEvent.click(screen.getByRole("button", { name: /Оновити|Оновлюю/ }));

    await waitFor(() => expect(api.summary).toHaveBeenCalledTimes(2));
    const secondTo = api.summary.mock.calls[1]?.[0].to as string;
    expect(new Date(secondTo).getTime()).toBeGreaterThanOrEqual(new Date(firstTo).getTime());
    expect((await screen.findByRole("status")).textContent).toContain("оновлено о");
  });

  it("помилка читання називає причину, а не лишає порожній екран", async () => {
    api.summary.mockRejectedValue(new Error("Сесія прострочена"));

    render(<AnalyticsPage />);

    expect((await screen.findByRole("alert")).textContent).toContain("Сесія прострочена");
  });

  it("стільна сесія не бачить кнопки прибирання — 403 лишається на сервері", async () => {
    rememberSessionSide("buffy");
    render(<AnalyticsPage />);
    await screen.findByText("Сергій Дискант");

    expect(screen.queryByRole("button", { name: "Очистити журнал" })).toBeNull();
  });

  it("очищає журнал: спершу рахує, потім видаляє після підтвердження", async () => {
    api.cleanup.mockResolvedValueOnce({ matched: 4 }).mockResolvedValueOnce({ deleted: 4 });
    render(
      <DialogProvider>
        <AnalyticsPage />
      </DialogProvider>,
    );
    await screen.findByText("Сергій Дискант");

    await userEvent.click(screen.getByRole("button", { name: /Очистити журнал/ }));
    await userEvent.click(screen.getByRole("button", { name: "За весь час" }));
    await userEvent.click(screen.getByRole("button", { name: "Очистити" }));

    // Перший запит — лише підрахунок: нічого не зникає без підтвердження.
    await waitFor(() => expect(api.cleanup).toHaveBeenCalledTimes(1));
    expect(api.cleanup.mock.calls[0]?.[0]).toEqual({ all: true, dryRun: true });

    await userEvent.click(await screen.findByRole("button", { name: "Видалити" }));

    await waitFor(() => expect(api.cleanup).toHaveBeenCalledTimes(2));
    expect(api.cleanup.mock.calls[1]?.[0]).toEqual({ all: true });
  });

  it("людину вибирають зі списку журналу, а не вписують руками", async () => {
    api.cleanup.mockResolvedValueOnce({ matched: 1 }).mockResolvedValueOnce({ deleted: 1 });
    render(
      <DialogProvider>
        <AnalyticsPage />
      </DialogProvider>,
    );
    await screen.findByText("Сергій Дискант");

    await userEvent.click(screen.getByRole("button", { name: /Очистити журнал/ }));
    await userEvent.click(screen.getByRole("button", { name: "Один користувач" }));

    // Список — із самих логів: ім'я видно, номера знати не треба.
    const picker = document.querySelector(".ana-picker") as HTMLElement;
    const row = await within(picker).findByRole("button", { name: /Сергій Дискант/ });
    await userEvent.click(row);
    await userEvent.click(screen.getByRole("button", { name: "Очистити" }));

    await waitFor(() => expect(api.cleanup).toHaveBeenCalledTimes(1));
    expect(api.cleanup.mock.calls[0]?.[0]).toMatchObject({ userId: 7, dryRun: true });
  });

  it("без вибору людини не очищає — каже, чого бракує", async () => {
    render(
      <DialogProvider>
        <AnalyticsPage />
      </DialogProvider>,
    );
    await screen.findByText("Сергій Дискант");

    await userEvent.click(screen.getByRole("button", { name: /Очистити журнал/ }));
    await userEvent.click(screen.getByRole("button", { name: "Один користувач" }));
    await userEvent.click(screen.getByRole("button", { name: "Очистити" }));

    expect(screen.getByText("Вкажіть номер користувача")).toBeTruthy();
    expect(api.cleanup).not.toHaveBeenCalled();
  });

  it("коли під ознаки нічого не підпадає, журнал не чіпається", async () => {
    api.cleanup.mockResolvedValueOnce({ matched: 0 });
    render(
      <DialogProvider>
        <AnalyticsPage />
      </DialogProvider>,
    );
    await screen.findByText("Сергій Дискант");

    await userEvent.click(screen.getByRole("button", { name: /Очистити журнал/ }));
    await userEvent.click(screen.getByRole("button", { name: "За весь час" }));
    await userEvent.click(screen.getByRole("button", { name: "Очистити" }));

    expect(await screen.findByText(/не підпадає жодна подія/)).toBeTruthy();
    expect(api.cleanup).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Видалити" })).toBeNull();
  });

  it("помилка прибирання лишається на екрані, а не мовчить", async () => {
    api.cleanup.mockRejectedValueOnce(new Error("D1 недоступна"));
    render(
      <DialogProvider>
        <AnalyticsPage />
      </DialogProvider>,
    );
    await screen.findByText("Сергій Дискант");

    await userEvent.click(screen.getByRole("button", { name: /Очистити журнал/ }));
    await userEvent.click(screen.getByRole("button", { name: "За весь час" }));
    await userEvent.click(screen.getByRole("button", { name: "Очистити" }));

    expect(await screen.findByText("D1 недоступна")).toBeTruthy();
  });

  it("відмова DELETE лишає причину на екрані й не каже, що видалила", async () => {
    api.cleanup
      .mockResolvedValueOnce({ matched: 2 })
      .mockRejectedValueOnce(new Error("Не вдалось прибрати журнал"));
    render(
      <DialogProvider>
        <AnalyticsPage />
      </DialogProvider>,
    );
    await screen.findByText("Сергій Дискант");

    await userEvent.click(screen.getByRole("button", { name: /Очистити журнал/ }));
    await userEvent.click(screen.getByRole("button", { name: "За весь час" }));
    await userEvent.click(screen.getByRole("button", { name: "Очистити" }));
    await userEvent.click(await screen.findByRole("button", { name: "Видалити" }));

    expect(await screen.findByText("Не вдалось прибрати журнал")).toBeTruthy();
    expect(api.cleanup.mock.calls[1]?.[0]).toEqual({ all: true });
    expect(screen.queryByText(/Видалено \d+ подій/)).toBeNull();
  });

  it("зміна проєкту знімає людину, якої в новому списку немає", async () => {
    render(
      <DialogProvider>
        <AnalyticsPage />
      </DialogProvider>,
    );
    await screen.findByText("Сергій Дискант");

    await userEvent.click(screen.getByRole("button", { name: /Очистити журнал/ }));
    await userEvent.click(screen.getByRole("button", { name: "Один користувач" }));
    const picker = document.querySelector(".ana-picker") as HTMLElement;
    await userEvent.click(await within(picker).findByRole("button", { name: /Сергій Дискант/ }));

    const project = document.querySelector(".wb-modal select.wb-select") as HTMLSelectElement;
    await userEvent.selectOptions(project, "main");

    await waitFor(() =>
      expect(document.querySelectorAll(".ana-picker-row--active").length).toBe(0),
    );
    await userEvent.click(screen.getByRole("button", { name: "Очистити" }));
    expect(screen.getByText("Вкажіть номер користувача")).toBeTruthy();
    expect(api.cleanup).not.toHaveBeenCalled();
  });

  it("«Оновити» не скидає вигляд: акордеон лишається відкритим і оновлює дії", async () => {
    render(<AnalyticsPage />);
    const head = await screen.findByRole("button", { name: /Сергій Дискант/ });
    await userEvent.click(head);
    await screen.findByText("/start");

    await userEvent.click(screen.getByRole("button", { name: /Оновити|Оновлюю/ }));

    await waitFor(() => expect(api.summary).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(api.events).toHaveBeenLastCalledWith(expect.objectContaining({ userId: 7 })),
    );
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("/start")).toBeTruthy();
  });

  it("перезавантаження вкладки повертає вигляд: період і відкритий акордеон", async () => {
    const first = render(<AnalyticsPage />);
    await screen.findByText("Сергій Дискант");
    await userEvent.click(screen.getByRole("button", { name: /Доба/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Тиждень" }));
    await userEvent.click(screen.getByRole("button", { name: /Сергій Дискант/ }));
    await screen.findByText("/start");
    first.unmount();

    render(<AnalyticsPage />);

    const head = await screen.findByRole("button", { name: /Сергій Дискант/ });
    expect(head.getAttribute("aria-expanded")).toBe("true");
    // Період повернувся той самий: кнопка називає обране.
    expect(screen.getByRole("button", { name: /Тиждень/ }).textContent).toContain("Тиждень");
  });

  it("«Проєкти» показують активність, а вибір проєкту — людей і свіжість місця", async () => {
    api.places.mockResolvedValue({
      from: SUMMARY.from,
      to: SUMMARY.to,
      tenant: { id: 1, key: "main", name: "Головний" },
      placesTotal: 1,
      places: [
        {
          userId: 7,
          firstName: "Сергій",
          lastName: "Дискант",
          username: "DiskantSergiy",
          lastAt: new Date().toISOString(),
          surface: "platform",
          kind: "view",
          node: "platform.trackers",
          action: "Трекери",
          details: null,
        },
      ],
    });
    render(<AnalyticsPage />);

    await userEvent.click(screen.getByRole("tab", { name: "Спільноти" }));
    const project = await screen.findByRole("button", { name: /Головний/ });
    expect(project.textContent).toContain("3");

    await userEvent.click(project);

    // Вибір проєкту звужує людей саме до нього.
    await waitFor(() => expect(api.places).toHaveBeenCalledWith(expect.any(Object), "main"));
    expect(await screen.findByText("Зараз")).toBeTruthy();
    expect(screen.getByText("Трекери")).toBeTruthy();
  });

  it("рядок журналу називає проєкт — у списку й в акордеоні людини", async () => {
    const shop = {
      tenantId: 7,
      key: "shop",
      name: "Другий проєкт",
      total: 1,
      users: 1,
      lastAt: null,
    };
    api.projects.mockResolvedValue({
      from: SUMMARY.from,
      to: SUMMARY.to,
      projects: [
        {
          tenantId: 1,
          key: "main",
          name: "Головний",
          total: 2,
          users: 1,
          lastAt: "2026-10-01 12:00:00",
        },
        shop,
      ],
    });
    api.events.mockResolvedValue(list([{ ...platformEvent, tenantId: 7 }, botEvent]));
    render(<AnalyticsPage />);

    const badges = (): string[] =>
      [...document.querySelectorAll(".ana-event-project")].map((one) => one.textContent ?? "");

    await userEvent.click(screen.getByRole("tab", { name: "За часом" }));

    await waitFor(() => expect(badges().length).toBeGreaterThan(1));
    expect(badges()).toContain("Другий проєкт");
    // NULL у `tenant_id` — це головний, а не безіменний простір.
    expect(badges()).toContain("Головний");

    // Акордеон людини показує той самий простір без селекта проєкту.
    await userEvent.click(screen.getByRole("tab", { name: "По користувачах" }));
    await userEvent.click(await screen.findByRole("button", { name: /Сергій Дискант/ }));

    await waitFor(() =>
      expect(
        [...document.querySelectorAll(".ana-user-body .ana-event-project")].map(
          (one) => one.textContent,
        ),
      ).toContain("Другий проєкт"),
    );
  });

  it("проєкт без подій лишається у фільтрі й у прибиранні", async () => {
    api.projects.mockResolvedValue({
      from: SUMMARY.from,
      to: SUMMARY.to,
      projects: [
        {
          tenantId: 1,
          key: "main",
          name: "Головний",
          total: 3,
          users: 1,
          lastAt: "2026-10-01 12:00:00",
        },
        { tenantId: 3, key: "empty", name: "Порожній", total: 0, users: 0, lastAt: null },
      ],
    });
    render(
      <DialogProvider>
        <AnalyticsPage />
      </DialogProvider>,
    );
    await screen.findByText("Сергій Дискант");

    const filter = screen.getByLabelText("Спільнота") as HTMLSelectElement;
    expect([...filter.options].map((one) => one.text)).toContain("Порожній — немає подій");

    // Та сама картина в модалці прибирання: нуль подій — стан, а не відсутність.
    await userEvent.click(screen.getByRole("button", { name: /Очистити журнал/ }));
    const modal = document.querySelector(".wb-modal") as HTMLElement;
    const scoped = within(modal).getByLabelText("Спільнота") as HTMLSelectElement;
    expect([...scoped.options].map((one) => one.text)).toContain("Порожній — немає подій");
  });

  it("порожня таблиця каже, що подій немає, а не лишає білий екран", async () => {
    api.matrix.mockResolvedValue({
      from: SUMMARY.from,
      to: SUMMARY.to,
      days: ["2026-10-01"],
      total: 0,
      rows: [],
    });
    render(<AnalyticsPage />);
    await screen.findByText("Сергій Дискант");

    await userEvent.click(screen.getByRole("tab", { name: "Таблиця" }));

    expect(await screen.findByText("Подій за цей час немає")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("таблиця називає обрізаний діапазон, а не мовчить про нього", async () => {
    api.matrix.mockResolvedValue({
      from: "2026-08-01T00:00:00.000Z",
      to: SUMMARY.to,
      days: ["2026-09-01", "2026-09-02"],
      total: 2,
      rows: [
        {
          key: "tenant:main",
          label: "Головний",
          depth: 0,
          kind: "project",
          total: 2,
          counts: [1, 1],
        },
      ],
    });
    render(<AnalyticsPage />);
    await screen.findByText("Сергій Дискант");

    await userEvent.click(screen.getByRole("tab", { name: "Таблиця" }));

    expect(await screen.findByText(/Діапазон довший за таблицю/)).toBeTruthy();
    expect(screen.getByText(/показано з 2026-09-01 по 2026-09-02/)).toBeTruthy();
  });

  it("прибирання бере проєкт екрана, а не всі проєкти", async () => {
    api.cleanup.mockResolvedValueOnce({ matched: 1 }).mockResolvedValueOnce({ deleted: 1 });
    render(
      <DialogProvider>
        <AnalyticsPage />
      </DialogProvider>,
    );
    await screen.findByText("Сергій Дискант");

    fireEvent.change(screen.getByLabelText("Спільнота"), { target: { value: "main" } });
    await userEvent.click(screen.getByRole("button", { name: /Очистити журнал/ }));
    // Усередині модалки проєкт уже вибраний — той самий, що у фільтрі.
    const modal = document.querySelector(".wb-modal") as HTMLElement;
    expect((within(modal).getByLabelText("Спільнота") as HTMLSelectElement).value).toBe("main");

    await userEvent.click(screen.getByRole("button", { name: "За весь час" }));
    await userEvent.click(screen.getByRole("button", { name: "Очистити" }));

    await waitFor(() => expect(api.cleanup).toHaveBeenCalledTimes(1));
    expect(api.cleanup.mock.calls[0]?.[0]).toEqual({ tenant: "main", dryRun: true });
  });

  it("догортає список і каже, скільки вже видно", async () => {
    api.events
      .mockResolvedValueOnce(list([platformEvent], 2))
      .mockResolvedValueOnce(list([botEvent], 2));
    render(<AnalyticsPage />);

    await userEvent.click(screen.getByRole("tab", { name: "За часом" }));
    await screen.findByText("/api/favorites");

    await userEvent.click(screen.getByRole("button", { name: "Показати ще" }));

    await waitFor(() => expect(screen.getByText("/start")).toBeTruthy());
    expect(api.events).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 1 }));
    expect(screen.getByText("Показано 2 з 2")).toBeTruthy();
  });
});
