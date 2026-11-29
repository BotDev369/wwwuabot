/**
 * Помічники екрана «Аналітика»: дані й перетворення, без стану й розмітки.
 *
 * Поля `datetime-local` дають локальний рядок без зони, а API приймає ISO:
 * змішувати їх означало б показувати один час, а шукати інший.
 *
 * @module web-admin-dev/src/pages/analytics/analytics-view
 */

import {
  platformActionLabel,
  screenLabel,
  surfaceLabel,
  type EventKind,
  type EventProjectSummary,
  type EventSurface,
  type EventUserSummary,
  type UserEvent,
} from "@wwwuabot/shared/events";
import { DEFAULT_TENANT_KEY } from "@wwwuabot/shared/tenants";

export type AnalyticsMode = "users" | "time" | "matrix" | "projects";

/** Готові проміжки: «остання доба / тиждень / місяць». */
export const EVENT_PRESETS = [
  { key: "day", label: "Доба", hours: 24 },
  { key: "week", label: "Тиждень", hours: 24 * 7 },
  { key: "month", label: "Місяць", hours: 24 * 30 },
] as const;

export type EventPresetKey = (typeof EVENT_PRESETS)[number]["key"];

/** Обраний період: готовий чип або межі, задані в модалці. */
export type AnalyticsPeriod = EventPresetKey | "period";

/** Готовий період → години: одна таблиця для чипа й для «Оновити». */
export function presetWindowHours(key: EventPresetKey): number {
  const preset = EVENT_PRESETS.find((item) => item.key === key);
  return preset ? preset.hours : EVENT_PRESETS[0].hours;
}

/**
 * Проєкт події словами: `null` у `tenant_id` — головний (старі рядки), а
 * невідомий проєкт лишається без підпису, а не з вигаданим.
 */
export function projectNameOf(
  tenantId: number | null,
  projects: readonly EventProjectSummary[],
): string | null {
  const found = projects.find((project) =>
    tenantId === null ? project.key === DEFAULT_TENANT_KEY : project.tenantId === tenantId,
  );
  return found?.name || found?.key || null;
}

/** Підпис із числами: фраза лежить у `analytics-labels.json`, тут — підстановка. */
export function fillLabel(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in values ? String(values[key]) : whole,
  );
}

/** Одна сторінка журналу: більше в один екран усе одно не влізе. */
export const EVENT_PAGE_SIZE = 100;

export interface EventRangeInput {
  /** ISO-рядки — саме їх приймає API. */
  from: string;
  to: string;
}

export function presetRange(hours: number, now: Date = new Date()): EventRangeInput {
  const to = now;
  const from = new Date(to.getTime() - hours * 3600_000);
  return { from: from.toISOString(), to: to.toISOString() };
}

/**
 * Проміжок після «Оновити».
 *
 * Готовий проміжок — це ковзне вікно («остання доба»), тож оновлення мусить
 * зсунути його до поточного часу: інакше запит іде в той самий закритий
 * інтервал, зафіксований при відкритті екрана, і події, зроблені після нього,
 * не видно ніколи. Ручний проміжок лишається як його задали.
 */
export function refreshRange(
  current: EventRangeInput,
  presetHours: number | null,
  now: Date = new Date(),
): EventRangeInput {
  return presetHours === null ? current : presetRange(presetHours, now);
}

/**
 * Вигляд екрана, який переживає перезавантаження вкладки.
 *
 * Скидання режиму й закритий акордеон читались як «сторінка забула, що я
 * робив»: після кожної нової збірки вкладка перезавантажується сама
 * (`@wwwuabot/shared` `watch-build`), тож стан мусить жити поза React.
 */
export interface AnalyticsView {
  mode: AnalyticsMode;
  period: AnalyticsPeriod;
  range: EventRangeInput;
  expandedUserId: number | null;
  /** Проєкт вибірки; `null` — усі проєкти. */
  tenantKey: string | null;
}

/** Сміття в сховищі — не привід падати: невідомий вигляд просто не читаємо. */
export function parseAnalyticsView(raw: string | null): AnalyticsView | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;

  const saved = value as Record<string, unknown>;
  const range = saved.range as Record<string, unknown> | undefined;
  const from = range?.from;
  const to = range?.to;
  if (typeof from !== "string" || typeof to !== "string") return null;
  if (Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) return null;

  const presets: readonly string[] = EVENT_PRESETS.map((preset) => preset.key);
  const period =
    saved.period === "period" || presets.includes(saved.period as string)
      ? (saved.period as AnalyticsPeriod)
      : "day";

  return {
    // `tree` — старий збережений вигляд; таблиця динаміки прийшла йому на заміну.
    mode:
      saved.mode === "time" ||
      saved.mode === "matrix" ||
      saved.mode === "projects" ||
      saved.mode === "tree"
        ? saved.mode === "tree"
          ? "matrix"
          : (saved.mode as AnalyticsMode)
        : "users",
    period,
    range: { from, to },
    expandedUserId: typeof saved.expandedUserId === "number" ? saved.expandedUserId : null,
    tenantKey:
      typeof saved.tenantKey === "string" && saved.tenantKey.trim() ? saved.tenantKey.trim() : null,
  };
}

/** Свіжість останнього місця: зараз, щойно чи вже спинився. */
export type PlaceFreshness = "now" | "recent" | "stopped" | "unknown";

/** 15 хв — «зараз», година — «щойно», далі — зупинився тут. */
export const PLACE_NOW_MS = 15 * 60_000;
export const PLACE_RECENT_MS = 60 * 60_000;

/**
 * Час із журналу — UTC без зони (`YYYY-MM-DD HH:MM:SS`): без `Z` браузер
 * прочитав би його як локальний і зсунув би свіжість на години.
 */
export function parseEventStamp(value: string): number | null {
  const normalized = /[TZ]/.test(value) ? value : `${value.replace(" ", "T")}Z`;
  const at = Date.parse(normalized);
  return Number.isNaN(at) ? null : at;
}

export function placeFreshness(lastAt: string, now = Date.now()): PlaceFreshness {
  const at = parseEventStamp(lastAt);
  if (at === null) return "unknown";
  const age = now - at;
  if (age <= PLACE_NOW_MS) return "now";
  if (age <= PLACE_RECENT_MS) return "recent";
  return "stopped";
}

/**
 * Сховище вигляду — `sessionStorage`: вкладка одна, а між сесіями журнал
 * починається з чистого аркуша, бо «остання доба» вже інша.
 */
export const ANALYTICS_VIEW_KEY = "wb-admin-analytics-view";

export function readAnalyticsView(): AnalyticsView | null {
  try {
    return parseAnalyticsView(sessionStorage.getItem(ANALYTICS_VIEW_KEY));
  } catch {
    return null;
  }
}

export function rememberAnalyticsView(view: AnalyticsView): void {
  try {
    sessionStorage.setItem(ANALYTICS_VIEW_KEY, JSON.stringify(view));
  } catch {
    // Приватний режим без сховища — екран працює, просто без пам'яті.
  }
}

/** Підпис обраного періоду — те, що показує кнопка замість ряду чипів. */
export function periodLabel(period: AnalyticsPeriod): string {
  if (period === "period") return "Період";
  return EVENT_PRESETS.find((preset) => preset.key === period)?.label ?? EVENT_PRESETS[0].label;
}

/**
 * День тижня шапки таблиці: «пт» — по ньому й шукають стовпчик.
 *
 * Локалізація береться з оточення: власний масив назв додав би сім текстів у
 * код, які нічого не кажуть про продукт.
 */
export function matrixWeekday(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("uk-UA", { weekday: "short", timeZone: "UTC" });
}

/** Число місяця шапки таблиці: «22» — другий рядок під днем тижня. */
export function matrixDayNumber(day: string): string {
  return day.slice(8, 10);
}

/** Мітка «коли оновлено» — лише час: дату видно в діапазоні. */
export function clockStamp(ms: number): string {
  const date = new Date(ms);
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** ISO → значення поля `datetime-local` (локальний час, без секунд). */
export function toDateTimeInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Два поля → діапазон для API.
 *
 * Порожнє або невалідне поле не ламає запит: береться типовий проміжок від
 * іншої межі. Інакше людина бачила б «подій немає» замість даних через одну
 * стерту цифру.
 */
export function rangeFromInputs(
  fromInput: string,
  toInput: string,
  fallbackHours = 24,
): EventRangeInput {
  const to = new Date(toInput);
  const toDate = Number.isNaN(to.getTime()) ? new Date() : to;
  const from = new Date(fromInput);
  const fromDate = Number.isNaN(from.getTime())
    ? new Date(toDate.getTime() - fallbackHours * 3600_000)
    : from;
  return fromDate > toDate
    ? { from: toDate.toISOString(), to: fromDate.toISOString() }
    : { from: fromDate.toISOString(), to: toDate.toISOString() };
}

/** Ім'я людини для заголовка акордеона: спершу те, що дала платформа/Telegram. */
export function userLabel(
  user: Pick<EventUserSummary, "firstName" | "lastName" | "username" | "userId">,
): string {
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  if (name) return name;
  return user.username ? `@${user.username}` : `#${user.userId}`;
}

export function userMeta(user: Pick<EventUserSummary, "username" | "userId">): string {
  return user.username ? `@${user.username} · ${user.userId}` : `${user.userId}`;
}

/**
 * Що показуємо після бейджа — те, що людина зрозуміє.
 *
 * Сторінка й модалка приходять із назвою з шапки; старий рядок із ключем
 * екрана не губиться (`screenLabel`). Запис сервера — людською фразою
 * («Надіслав повідомлення»), а не методом і шляхом.
 */
export function actionText(action: string, kind?: EventKind): string {
  if (kind === "view") return screenLabel(action);
  if (kind === "request") return platformActionLabel(action);
  return action.replace(/^(GET|POST|PUT|PATCH|DELETE)\s+/, "");
}

/** Що показує рядок журналу: **назва сторінки-розділу** й подробиці під нею. */
export interface EventRow {
  title: string;
  details: string | null;
}

/** Місце дії з `details` — без назви поля й без підпису поверхні. */
function placeOf(details: string | null, surface: EventSurface): string | null {
  const segments = (details ?? "")
    .split(" · ")
    .map((segment) => segment.trim())
    .filter(
      (segment) => segment && segment !== surfaceLabel(surface) && !segment.startsWith("Поле «"),
    );
  return segments.length > 0 ? segments.join(" · ") : null;
}

/**
 * Рядок читається **назвою сторінки**, а не дієслівною фразою.
 *
 * «Відкрив», «Натиснув», «Закрив» — мова розмітки, а не подія: питання до
 * журналу — «що це було» і «де». Поверхня йде знаком (`EventRows`), тож її
 * підпис із подробиць прибирається: «Платформа» поруч зі знаком платформи — те
 * саме слово двічі.
 */
export function eventRowOf(
  event: Pick<UserEvent, "surface" | "kind" | "action" | "details">,
): EventRow {
  const place = placeOf(event.details, event.surface);

  // Дотик і введений текст: головне — сторінка, де це сталося; сам дотик —
  // подробиця. Інакше «Додати» з різних екранів злилося б в один рядок.
  if (event.kind === "click" || event.kind === "input") {
    const field = /Поле «([^»]+)»/.exec(event.details ?? "")?.[1] ?? null;
    const entered =
      event.kind === "input"
        ? [field ? `Поле «${field}»:` : null, `«${event.action}»`].filter(Boolean).join(" ")
        : event.action;
    return place ? { title: place, details: entered } : { title: event.action, details: null };
  }

  const title = actionText(event.action, event.kind);
  return { title, details: place && place !== title ? place : null };
}

/** Догортання сторінок: те саме, що показали, не дублюється. */
export function mergeEvents(existing: UserEvent[], incoming: UserEvent[]): UserEvent[] {
  const seen = new Set(existing.map((event) => event.id));
  return [...existing, ...incoming.filter((event) => !seen.has(event.id))];
}
