/**
 * Повідомлення, написане людині зі сторінки відмови, — **спільне правило** для
 * тих, хто його приймає, і тих, хто згодом читає та редагує.
 *
 * **Чому воно в shared, а не в контролері.** Текст пишуть двома сторонами: людина
 * надсилає з Mini App, адмін — з панелі, і обидві сторони мають знати межу та
 * правило обрізання. Друга копія цього правила розійшлася б із першою мовчки:
 * панель показала б «можна» там, де сервер уже відрізав би хвост (docs/PROJECT_RULES.md §7).
 *
 * Межа — це довжина, а не валідатор змісту: одне повідомлення — це одне-два
 * речення, а не лист. Порожній текст не значить нічого, тож він лишається
 * порожнім, і сервер відкидає такий рядок.
 *
> **Межа одна й для веба, і для чату.** Людина пише адміну з Mini App або з
 * бота — це два шляхи до того самого рядка `access_requests`, тож різні числа в
 * них означали б, що «можна ввести» в одному місці не означає «можна
 * зберегти» в іншому.
 *
 * @module @wwwuabot/shared/access-requests
 */

import labels from "./labels.json";

/** Скільки символів приймає одне повідомлення. */
export const ACCESS_REQUEST_MAX = 6000;

/**
 * Слова відмови. Одне місце на сервер і бота: людина бачить те саме, що ïй
 * відповіли, а не два різні «ні» в чаті й у переписці.
 */
export function accessRequestRejectedText(tenantName: string): string {
  return `Прохання вступити в проєкт «${tenantName}» відхилено. Можна попросити ще раз пізніше.`;
}

/** Слова згоди — та сама пара до відмови: людина чує і «так», і «ні». */
export function accessRequestApprovedText(tenantName: string): string {
  return `Вас прийнято в проєкт «${tenantName}». Натисніть кнопку ще раз або відкрийте /start.`;
}

/** Слова власнику проєкту про нове прохання (BACKLOG #15) — один текст на API і бота. */
export function accessRequestOwnerText(tenantName: string): string {
  return labels.ownerNewRequest.replace("{tenant}", tenantName);
}

/**
 * Текст повідомлення з тіла запиту: лише рядок, обрізаний по межі.
 *
 * Обрізання тут, а не на екрані: правило межі мусить бути одне, інакше пряме
 * звернення до API прийме довше, ніж форма.
 */
export function sanitizeAccessRequestText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, ACCESS_REQUEST_MAX);
}

/**
 * Рішення про прохання. `pending` — ще не вирішено; рішення лишає рядок у
 * базі назавжди (це історія, а не черга), тому `approved`/`rejected` не
 * зникають — їх лише відфільтровує панель.
 */
export type AccessRequestStatus = "pending" | "approved" | "rejected";

/** Одне рішення в історії: не змінюється й не зникає при повторному проханні. */
export interface AccessRequestDecision {
  status: Exclude<AccessRequestStatus, "pending">;
  /** `YYYY-MM-DD HH:MM:SS`, час саме цього рішення. */
  decided_at: string;
  /** Telegram-id адміністратора, якщо відомий. */
  decided_by: number | null;
}

/** Повідомлення адміну в тому вигляді, в якому його читає панель. */
export interface AccessRequestItem {
  /** Поточний стан; `pending` — робота в черзі. */
  status: AccessRequestStatus;
  /** Коли вирішили (`YYYY-MM-DD HH:MM:SS`); `null` — у черзі. */
  decided_at: string | null;
  /** Останнє рішення з історії: лишається, навіть коли прохання знову в черзі. */
  last_decision?: AccessRequestDecision | null;
  id: number;
  /** Telegram-id автора (`users.user_id`). */
  user_id: number;
  text: string;
  /** `YYYY-MM-DD HH:MM:SS` — формат SQLite, а не ISO. */
  created_at: string;
  /** Людина могла бути видалена з бази, тож усі її поля — `null`. */
  first_name: string | null;
  last_name: string | null;
  /** Telegram-логін (`@…`). */
  username: string | null;
  /** Ім'я на платформі: `#…`, те саме, що бачить інша людина. */
  platform_username: string | null;
  /** Проєкт, у який просяться; `null` — прохання про продукт узагалі. */
  tenant_id?: number | null;
  /** Назва того самого проєкту — щоб панель не шукала її другим запитом. */
  tenant_name?: string | null;
}

/** Як звати людину в панелі: спершу платформа, потім Telegram, потім `—`. */
export function accessRequestAuthor(
  item: Pick<AccessRequestItem, "first_name" | "last_name" | "username" | "platform_username">,
): string {
  const name = [item.first_name, item.last_name].filter(Boolean).join(" ").trim();
  if (name) return name;
  if (item.platform_username) return `#${item.platform_username}`;
  if (item.username) return `@${item.username}`;
  return "—";
}
