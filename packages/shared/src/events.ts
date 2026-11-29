/**
 * Події людей — те, що вони роблять у боті й на платформі: хто, де, що, коли.
 * Стан людини каже, якою вона стала; подія — що вона для цього зробила.
 * Опис — тут, запис — `@wwwuabot/shared/database/user-events`, показ — адмінка;
 * правило одне на всі три місця. Деталі — `docs/EVENTS.md`.
 *
 * @module @wwwuabot/shared/events
 */

/** Звідки подія: чат бота чи Mini App. */
export const EVENT_SURFACES = ["bot", "platform"] as const;
export type EventSurface = (typeof EVENT_SURFACES)[number];

/**
 * Вид події. `view` — людина відкрила екран, `click` — натиснула кнопку, вкладку
 * чи картку, `input` — обрала значення в полі, `request` — зміна стану, яку
 * сервер бачить сам; решта — те, що прийшло від Telegram, і саме в тих словах,
 * у яких це називає Bot API.
 */
export const EVENT_KINDS = [
  "command",
  "message",
  "callback",
  "inline_query",
  "edited_message",
  "view",
  "modal",
  "click",
  "input",
  "request",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export type EventStatus = "ok" | "error";

/** Рядок, який пише воркер: без номера й без імені — їх додає база. */
export interface UserEventInput {
  userId: number;
  /** Проєкт події; `null` — головний (так само, як у старих рядках). */
  tenantId?: number | null;
  surface: EventSurface;
  kind: EventKind;
  /** Що саме сталося: текст, `callback_data` або `METHOD /api/…`. */
  action: string;
  /** Подробиці, які не влізли в `action` (напр. вид файлу); іноді `null`. */
  details?: string | null;
  /** Чек-поінт (`platform.trackers.trackers.entry`); `null` — не оголошений. */
  node?: string | null;
  status?: EventStatus;
}

/** Подія разом із тим, ким людина була на момент показу (з рядка `users`). */
export interface UserEvent extends Required<Omit<UserEventInput, "details" | "node" | "tenantId">> {
  id: number;
  /** Проєкт події; `null` — головний. */
  tenantId: number | null;
  details: string | null;
  /** Чек-поінт; `null` — рядок, записаний до його появи. */
  node?: string | null;
  createdAt: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
}

/** Один рядок зведення: людина й те, скільки вона зробила за діапазон. */
export interface EventUserSummary {
  userId: number;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  count: number;
  lastAt: string;
}

export interface EventSummary {
  from: string;
  to: string;
  total: number;
  bySurface: Record<EventSurface, number>;
  /** Скільки людей було в діапазоні всього: `users` може бути коротшим за це. */
  usersTotal: number;
  users: EventUserSummary[];
}

export interface EventList {
  from: string;
  to: string;
  total: number;
  items: UserEvent[];
}

/** Рівень рядка таблиці: проєкт → поверхня → екран → дія. */
export type EventRowKind = "project" | "surface" | "screen" | "action";

/** Рядок таблиці динаміки: місце й лічба по днях, у тому ж порядку, що `days`. */
export interface EventMatrixRow {
  key: string;
  label: string;
  /** `0` — проєкт, `1` — поверхня, `2` — екран, `3` — дія. */
  depth: 0 | 1 | 2 | 3;
  kind: EventRowKind;
  total: number;
  counts: number[];
}

/**
 * Скільки днів-стовпчиків тримає таблиця: довший діапазон вона показує хвостом,
 * і адмінка каже це словами, а не мовчки.
 */
export const EVENT_MATRIX_DAYS = 31;

/** Динаміка журналу: що відбувалося і в які дні — таблиця, а не одне число. */
export interface EventMatrix {
  from: string;
  to: string;
  /** Дні діапазону, старіший першим; коротший за `from`—`to`, якщо діапазон довший за `EVENT_MATRIX_DAYS`. */
  days: string[];
  rows: EventMatrixRow[];
  total: number;
}

/**
 * Проєкт у зрізі журналу: скільки подій і людей, коли остання. `total: 0` —
 * проєкт активний, але в діапазоні нічого не було; `lastAt` тоді `null`.
 */
export interface EventProjectSummary {
  tenantId: number;
  key: string;
  name: string;
  total: number;
  users: number;
  lastAt: string | null;
}

/** Останнє місце людини: де вона зараз або де спинилась. */
export interface EventPlace {
  userId: number;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  lastAt: string;
  surface: EventSurface;
  kind: EventKind;
  node: string | null;
  action: string;
  details: string | null;
}

/** Зріз «Проєкти»: активність кожного проєкту за діапазон. */
export interface EventProjects {
  from: string;
  to: string;
  projects: EventProjectSummary[];
}

/** Люди проєкту й останнє місце кожного. */
export interface EventPlaces {
  from: string;
  to: string;
  tenant: { id: number; key: string; name: string };
  /** Скільки людей у проєкті всього: `places` може бути коротшим за це. */
  placesTotal: number;
  places: EventPlace[];
}

export const SURFACE_LABELS: Record<EventSurface, string> = {
  bot: "Бот",
  platform: "Платформа",
};

export const EVENT_KIND_LABELS: Record<EventKind, string> = {
  command: "Команда",
  message: "Повідомлення",
  callback: "Кнопка",
  inline_query: "Inline-запит",
  edited_message: "Правка",
  view: "Сторінка",
  modal: "Модалка",
  click: "Дія",
  input: "Вибір",
  request: "Запис",
};

/**
 * Події, які застосунок надсилає сам: екран і жести в ньому.
 *
 * Сервер не може вивести дотик із HTTP — запит робить код — тож це єдиний
 * шлях, яким «натиснув кнопку» стає рядком журналу (`docs/EVENTS.md`).
 */
export const PLATFORM_GESTURE_KINDS = ["click", "input"] as const;
export type PlatformGestureKind = (typeof PLATFORM_GESTURE_KINDS)[number];

export function isPlatformGestureKind(value: unknown): value is PlatformGestureKind {
  return typeof value === "string" && (PLATFORM_GESTURE_KINDS as readonly string[]).includes(value);
}

export function isEventSurface(value: unknown): value is EventSurface {
  return typeof value === "string" && (EVENT_SURFACES as readonly string[]).includes(value);
}

export function isEventKind(value: unknown): value is EventKind {
  return typeof value === "string" && (EVENT_KINDS as readonly string[]).includes(value);
}

export function surfaceLabel(value: string): string {
  return isEventSurface(value) ? SURFACE_LABELS[value] : value;
}

export function eventKindLabel(value: string): string {
  return isEventKind(value) ? EVENT_KIND_LABELS[value] : value;
}

/** HTTP-метод дії платформи у першому слові (`GET /api/favorites`). */
export function eventMethod(action: string): string | null {
  const match = /^(GET|POST|PUT|PATCH|DELETE)\s+(\/\S*)$/.exec(action);
  return match ? match[1] : null;
}

/**
 * Дія платформи: метод і шлях без запиту.
 *
 * Query навмисно відкидається: у ньому буває пошуковий рядок людини, а
 * поведінку описує екран, а не те, що вона в ньому шукала.
 */
export function platformAction(method: string, pathname: string): string {
  return `${method.toUpperCase()} ${pathname}`;
}

/**
 * Що людина зробила — людською фразою, а не методом і шляхом.
 *
 * Сервер бачить лише запит, тож у базі лежить `POST /api/messages/send` (це
 * правда, і вона не міняється при зміні тексту на екрані), а в журналі показуємо
 * дію. Незаданий шлях не губиться — лишається методом і шляхом, щоб новий
 * ендпоїнт було видно, а не вигадувати йому назву на око.
 */
const PLATFORM_WRITE_LABELS: Record<string, string> = {
  "POST /api/messages/send": "Надіслав повідомлення",
  "POST /api/messages/clear": "Очистив переписку",
  "POST /api/messages/delete": "Видалив переписку",
  "POST /api/favorites": "Додав в обране",
  "DELETE /api/favorites": "Прибрав з обраного",
  "POST /api/notes": "Зберіг нотатку",
  "DELETE /api/notes": "Видалив нотатку",
  "POST /api/contacts": "Зберіг контакт",
  "DELETE /api/contacts": "Видалив контакт",
  "POST /api/contacts/link": "Склав код контакту",
  "POST /api/user/trackers": "Створив трекер",
  "DELETE /api/user/trackers": "Видалив трекер",
  "POST /api/user/trackers/entry": "Записав трекер",
  "DELETE /api/user/trackers/entry": "Прибрав запис трекера",
  "POST /api/user/trackers/group": "Створив групу трекерів",
  "POST /api/user/shop/products": "Зберіг товар",
  "POST /api/user/shop/orders": "Оновив замовлення",
  "POST /api/user/shop/orders/status": "Змінив статус замовлення",
  "POST /api/public/shop/orders": "Оформив замовлення",
  "POST /api/user/username": "Змінив ім'я на платформі",
  "POST /api/user/about": "Змінив «Про себе»",
  "POST /api/user/visibility": "Змінив видимість профілю",
  "POST /api/user/themes": "Зберіг тему",
  "POST /api/user/access-request": "Попросив доступ",
  "POST /api/mydate/compare": "Порівняв дати",
  "POST /api/my-dates": "Зберіг дату",
  "POST /api/ads": "Зберіг оголошення",
};

export function platformActionLabel(action: string): string {
  const match = /^(GET|POST|PUT|PATCH|DELETE)\s+(\/\S*)$/.exec(action.trim());
  if (!match) return action;
  const path = match[2].split("?")[0].replace(/\/+$/, "");
  // Метод уже стоїть бейджем поруч, тож невідомий шлях показуємо без нього.
  return PLATFORM_WRITE_LABELS[`${match[1]} ${path}`] ?? path;
}

/**
 * Словник журналу — **подання реєстру екранів**, а не другий список.
 *
 * Відкриття екрана репортує сам застосунок, і сервер приймає лише ключі, які
 * оголошені в `registry.json`; мертвий ключ (який ніколи не приходить) більше
 * не живе окремим рядком. Правило — `docs/EVENTS.md`.
 */
export {
  BOT_SCREENS,
  PLATFORM_SCREENS,
  isPlatformScreenKey,
  placeLabel,
  screenLabel,
} from "./screens/registry";

/** Пара «ключ журналу — назва». */
export interface PlatformScreen {
  key: string;
  label: string;
}

/** Дія платформи не для журналу: службове, адмінське й публічне без людини. */
const PLATFORM_SKIP_PREFIXES = ["/api/admin/", "/api/portal/", "/api/bot/"] as const;

/**
 * Записи, які робить **сам застосунок**, а не людина.
 *
 * `POST /api/user/event` — це звіт про відкритий екран: він уже став рядком
 * «екран», тож як «дія» це та сама подія двічі. Автозбереження чернетки й
 * позначка «прочитано» теж ідуть без дотику: людина пише текст, а не натискає
 * «зберегти».
 */
const PLATFORM_SKIP_PATHS = [
  "/api/user/event",
  "/api/messages/draft",
  "/api/messages/read",
] as const;

/**
 * Чи цей запит — дія людини. **`GET` не пише нічого:** дані, які екран тягне
 * сам (список, шаблони, позначка), — це система, а не людина. Пишуться лише
 * зміни стану: `POST`, `PUT`, `PATCH`, `DELETE` — і не ті, що їх робить код.
 */
export function shouldRecordPlatformAction(method: string, pathname: string): boolean {
  if (method.toUpperCase() === "GET") return false;
  if (!pathname.startsWith("/api/")) return false;
  if (PLATFORM_SKIP_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`)))
    return false;
  return !PLATFORM_SKIP_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/** Типовий діапазон — доба: «що робили сьогодні» питають найчастіше. */
export const EVENT_RANGE_HOURS = 24;

/** Обрізає текст події: журнал описує дію, а не зберігає переписку. */
export const EVENT_TEXT_MAX = 500;

export function truncateEventText(text: string, max = EVENT_TEXT_MAX): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Діапазон у форматі колонки (`YYYY-MM-DD HH:MM:SS`, UTC). */
export interface EventRange {
  from: string;
  to: string;
}

function parseStamp(value: string | null | undefined): Date | null {
  if (!value) return null;
  const iso = /[TZ]/.test(value) ? value : `${value.replace(" ", "T")}Z`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

function sqlite(date: Date): string {
  return date.toISOString().replace("T", " ").slice(0, 19);
}

/**
 * Діапазон для запиту: обидві межі у форматі SQLite.
 *
 * Незадана межа добирається з іншої (типова доба), а переставлені місцями
 * межі міняються назад: адмінка дає два поля, і людина цілком може вибрати
 * «до» раніше за «від». Порожній результат тоді виглядав би як «подій немає».
 */
export function resolveEventRange(
  input: { from?: string | null; to?: string | null } = {},
  now: Date = new Date(),
): EventRange {
  const to = parseStamp(input.to) ?? now;
  const fallbackFrom = new Date(to.getTime() - EVENT_RANGE_HOURS * 3600_000);
  const from = parseStamp(input.from) ?? fallbackFrom;
  return from > to
    ? { from: sqlite(to), to: sqlite(from) }
    : { from: sqlite(from), to: sqlite(to) };
}
