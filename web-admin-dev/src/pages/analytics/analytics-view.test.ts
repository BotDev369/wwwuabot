import { describe, expect, it } from "vitest";
import type { UserEvent } from "@wwwuabot/shared/events";
import {
  EVENT_PAGE_SIZE,
  actionText,
  clockStamp,
  eventRowOf,
  parseEventStamp,
  placeFreshness,
  mergeEvents,
  periodLabel,
  parseAnalyticsView,
  projectNameOf,
  presetRange,
  presetWindowHours,
  rangeFromInputs,
  refreshRange,
  toDateTimeInput,
  userLabel,
  userMeta,
} from "./analytics-view";

const event = (id: number): UserEvent => ({
  id,
  userId: 7,
  tenantId: null,
  surface: "bot",
  kind: "command",
  action: "/start",
  details: null,
  status: "ok",
  createdAt: "2026-10-01 12:00:00",
  firstName: null,
  lastName: null,
  username: null,
});

describe("помічники аналітики", () => {
  it("проміжок рахується назад від «зараз»", () => {
    const now = new Date("2026-10-23T12:00:00Z");
    expect(presetRange(24, now)).toEqual({
      from: "2026-10-22T12:00:00.000Z",
      to: "2026-10-23T12:00:00.000Z",
    });
  });

  it("чип періоду дає ті самі години, що й таблиця пресетів", () => {
    expect(presetWindowHours("day")).toBe(24);
    expect(presetWindowHours("week")).toBe(24 * 7);
    expect(presetWindowHours("month")).toBe(24 * 30);
  });

  it("оновлення зсуває готове вікно, а ручний проміжок не чіпає", () => {
    const window = presetRange(24, new Date("2026-10-23T12:00:00Z"));
    const later = refreshRange(window, 24, new Date("2026-10-23T13:00:00Z"));
    expect(later.to).toBe("2026-10-23T13:00:00.000Z");
    expect(later.from).toBe("2026-10-22T13:00:00.000Z");
    expect(refreshRange(window, null, new Date("2026-10-23T13:00:00Z"))).toBe(window);
  });

  it("вигляд екрана переживає перезавантаження вкладки", () => {
    const raw = JSON.stringify({
      mode: "time",
      period: "week",
      range: { from: "2026-10-01T00:00:00.000Z", to: "2026-10-02T00:00:00.000Z" },
      expandedUserId: 7,
    });

    expect(parseAnalyticsView(raw)).toEqual({
      mode: "time",
      period: "week",
      range: { from: "2026-10-01T00:00:00.000Z", to: "2026-10-02T00:00:00.000Z" },
      expandedUserId: 7,
      tenantKey: null,
    });
  });

  it("проєкт у вигляді зберігається, а сміття стає «усі проєкти»", () => {
    const range = { from: "2026-10-01T00:00:00.000Z", to: "2026-10-02T00:00:00.000Z" };
    expect(
      parseAnalyticsView(JSON.stringify({ mode: "projects", range, tenantKey: "shop" })),
    ).toMatchObject({ mode: "projects", tenantKey: "shop" });
    expect(
      parseAnalyticsView(JSON.stringify({ mode: "projects", range, tenantKey: "  " })),
    ).toMatchObject({ tenantKey: null });
    expect(
      parseAnalyticsView(JSON.stringify({ mode: "projects", range, tenantKey: 7 })),
    ).toMatchObject({ tenantKey: null });
  });

  it("свіжість останнього місця: 15 хв — зараз, година — щойно, далі — зупинився", () => {
    const now = Date.parse("2026-10-01T12:00:00Z");
    expect(placeFreshness("2026-10-01 11:50:00", now)).toBe("now");
    expect(placeFreshness("2026-10-01 11:15:00", now)).toBe("recent");
    expect(placeFreshness("2026-10-01 09:00:00", now)).toBe("stopped");
    expect(placeFreshness("не дата", now)).toBe("unknown");
    // Час журналу — UTC: без цього зсув на часовий пояс ламав би свіжість.
    expect(parseEventStamp("2026-10-01 11:50:00")).toBe(Date.parse("2026-10-01T11:50:00Z"));
  });

  it("сміття в сховищі не ламає екран — вигляд просто не читається", () => {
    expect(parseAnalyticsView(null)).toBeNull();
    expect(parseAnalyticsView("не json")).toBeNull();
    expect(parseAnalyticsView(JSON.stringify({ mode: "time" }))).toBeNull();
    expect(
      parseAnalyticsView(JSON.stringify({ range: { from: "вчора", to: "завтра" } })),
    ).toBeNull();
    // Невідомий період і режим — типовий вигляд, а не падіння.
    expect(
      parseAnalyticsView(
        JSON.stringify({
          mode: "xxx",
          period: "year",
          range: { from: "2026-10-01T00:00:00.000Z", to: "2026-10-02T00:00:00.000Z" },
        }),
      ),
    ).toMatchObject({ mode: "users", period: "day", expandedUserId: null });
  });

  it("мітка оновлення — локальний час із секундами", () => {
    const ms = new Date(2026, 9, 23, 20, 5, 9).getTime();
    expect(clockStamp(ms)).toMatch(/^20:05:09$/);
  });

  it("поле datetime-local дає локальний час без секунд", () => {
    const iso = new Date(2026, 9, 23, 8, 5).toISOString();
    expect(toDateTimeInput(iso)).toBe("2026-10-23T08:05");
    expect(toDateTimeInput("не дата")).toBe("");
  });

  it("діапазон з полів переставляє межі й добирає порожню", () => {
    expect(rangeFromInputs("2026-10-23T12:00", "2026-10-22T12:00")).toEqual({
      from: new Date("2026-10-22T12:00").toISOString(),
      to: new Date("2026-10-23T12:00").toISOString(),
    });
    const { from, to } = rangeFromInputs("", "2026-10-23T12:00", 24);
    expect(new Date(to).getTime() - new Date(from).getTime()).toBe(24 * 3600_000);
  });

  it("називає людину повним ім'ям, потім хендлом, потім номером", () => {
    expect(
      userLabel({ userId: 7, firstName: "Сергій", lastName: "Дискант", username: "diskant" }),
    ).toBe("Сергій Дискант");
    expect(userLabel({ userId: 7, firstName: null, lastName: null, username: "diskant" })).toBe(
      "@diskant",
    );
    expect(userLabel({ userId: 7, firstName: null, lastName: null, username: null })).toBe("#7");
    expect(userMeta({ userId: 7, username: "diskant" })).toBe("@diskant · 7");
    expect(userMeta({ userId: 7, username: null })).toBe("7");
  });

  it("метод запиту не лишається в назві дії", () => {
    expect(actionText("GET /api/favorites")).toBe("/api/favorites");
    expect(actionText("/start")).toBe("/start");
  });

  it("перегляд сторінки показується назвою, а не шляхом API", () => {
    expect(actionText("trackers", "view")).toBe("Трекери");
    // Невідомий ключ не губиться: краще ключ, ніж порожній рядок.
    expect(actionText("unknown", "view")).toBe("unknown");
    // Назва з шапки (модалка, детальна сторінка) іде як є.
    expect(actionText("Кошик", "modal")).toBe("Кошик");
  });

  it("рядок журналу — назва сторінки й подробиці, без дієслів", () => {
    // Екран: назва — те, що людина відкрила; підпис поверхні вже є знаком.
    expect(
      eventRowOf({ surface: "platform", kind: "view", action: "trackers", details: "Платформа" }),
    ).toEqual({ title: "Трекери", details: null });
    expect(
      eventRowOf({
        surface: "platform",
        kind: "view",
        action: "Акаунт",
        details: "Магазин",
      }),
    ).toEqual({ title: "Акаунт", details: "Магазин" });

    // Дотик: головне — сторінка, дотик — подробиця.
    expect(
      eventRowOf({ surface: "platform", kind: "click", action: "Кошик", details: "Магазин" }),
    ).toEqual({ title: "Магазин", details: "Кошик" });

    // Вибір у полі: обране значення йде з назвою поля, сторінка — заголовком.
    expect(
      eventRowOf({
        surface: "platform",
        kind: "input",
        action: "мл",
        details: "Поле «Одиниця» · Трекери",
      }),
    ).toEqual({ title: "Трекери", details: "Поле «Одиниця»: «мл»" });

    // Бот говорить своїми словами, а запис сервера — своєю дією.
    expect(
      eventRowOf({ surface: "bot", kind: "message", action: "привіт", details: null }),
    ).toEqual({ title: "привіт", details: null });
    expect(
      eventRowOf({
        surface: "platform",
        kind: "request",
        action: "POST /api/notes",
        details: null,
      }),
    ).toEqual({ title: "Зберіг нотатку", details: null });
  });

  it("кнопка періоду називає обране", () => {
    expect(periodLabel("day")).toBe("Доба");
    expect(periodLabel("week")).toBe("Тиждень");
    expect(periodLabel("period")).toBe("Період");
  });

  it("запис сервера читається дією, а не шляхом", () => {
    expect(actionText("POST /api/messages/send", "request")).toBe("Надіслав повідомлення");
  });

  it("проєкт події називається словами, а NULL — головним", () => {
    const projects = [
      { tenantId: 1, key: "main", name: "Головний", total: 3, users: 1, lastAt: null },
      { tenantId: 7, key: "shop", name: "Крамниця", total: 1, users: 1, lastAt: null },
    ];

    expect(projectNameOf(null, projects)).toBe("Головний");
    expect(projectNameOf(7, projects)).toBe("Крамниця");
    // Проєкт поза вибіркою не вигадуємо.
    expect(projectNameOf(9, projects)).toBeNull();
  });

  it("догортання не дублює вже показані події", () => {
    expect(mergeEvents([event(1), event(2)], [event(2), event(3)]).map((item) => item.id)).toEqual([
      1, 2, 3,
    ]);
    expect(EVENT_PAGE_SIZE).toBeGreaterThan(0);
  });
});
