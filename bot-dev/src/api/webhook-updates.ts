/**
 * Журнал доставлених апдейтів Telegram.
 *
 * **Навіщо.** Telegram доставляє апдейт **щонайменше один раз**: якщо відповідь
 * не дійшла (таймаут, падіння воркера, обрив мережі), той самий пакет
 * приходить повторно з тим самим `update_id`. Без журналу повтор удруге
 * надсилає віджет, двічі міняє кількість у кошику й двічі пише звернення
 * адміну. `PRIMARY KEY` на `update_id` — це замок: D1 серіалізує запис, тож
 * два паралельні воркери не вставлять той самий номер.
 *
 * **Чому не в контролері.** Перевірка мусить стояти до будь-якої роботи —
 * і для `widget_query`, і для шляху grammY. Один виклик на початку
 * контролера закриває обидва.
 *
 * **Недоступний журнал не блокує людину.** Якщо D1 не відповів, апдейт
 * обробляється як перший: загубити повідомлення гірше, ніж рідкісний дубль
 * під час аварії. Пропуск журналу лишає слід у лозі.
 *
 * **Помилка обробки повертає номер.** Якщо обробник упав, контролер кличе
 * `releaseUpdate()`: номер знімається з журналу, тож повторна доставка від
 * Telegram не вважається дублем і дія доводиться до кінця. Запис у журналі
 * означає «цей номер зараз у роботі або вже доведений», а не «назавжди
 * витрачений».
 *
 * Чистка — старші за 48 годин, не частіше ніж раз на годину на інстанс
 * воркера: Telegram не повторює довше за добу, подвійний запас безкоштовний.
 *
 * @module bot-dev/src/api/webhook-updates
 */

import { ensureTables } from "@wwwuabot/shared/database/ensure-tables";
import { log } from "../shared/utils/debug";

/** Скільки живе рядок журналу: доба повторів Telegram плюс доба запасу. */
const RETENTION = "datetime('now', '-48 hours')";

/** Чистка не частіше ніж раз на годину — щоб не платити записом за апдейт. */
const PRUNE_INTERVAL_MS = 60 * 60 * 1000;

/** Коли ця база востаннє чистилась; ключ — сам об'єкт D1. */
const prunedAt = new WeakMap<D1Database, number>();

/**
 * Перша це доставка апдейта з таким `update_id`?
 *
 * `true` — журнал прийняв номер, обробляємо. `false` — уже бачили, відповідаємо
 * `200` і не робимо нічого. Помилка бази — `true` з рядком у лозі (див.
 * шапку файлу).
 */
export async function claimUpdate(
  db: D1Database | undefined,
  updateId: number,
): Promise<boolean> {
  if (!db || typeof db.prepare !== "function") return true;

  try {
    await ensureTables(db, ["webhook_updates"]);
    const result = await db
      .prepare("INSERT OR IGNORE INTO webhook_updates (update_id) VALUES (?)")
      .bind(updateId)
      .run();

    if ((result.meta?.changes ?? 0) === 0) return false;

    await prune(db);
    return true;
  } catch (error) {
    log("WEBHOOK", "update journal unavailable", { updateId, error: String(error) });
    return true;
  }
}

/**
 * Зняти номер із журналу після збою обробки.
 *
 * Без цього перший-таки збій «з'їдав» `update_id`: Telegram повторював
 * доставку, журнал відповідав «вже бачили», і дія губилась назавжди.
 * Збій самої бази нічого не ламає — номер тоді лишається в журналі, як і до
 * виклику, і повтор буде відкинутий; це та сама межа гарантії, що й у
 * `claimUpdate`.
 */
export async function releaseUpdate(
  db: D1Database | undefined,
  updateId: number | undefined,
): Promise<void> {
  if (!db || updateId === undefined) return;

  try {
    await db.prepare("DELETE FROM webhook_updates WHERE update_id = ?").bind(updateId).run();
  } catch (error) {
    log("WEBHOOK", "update journal release failed", { updateId, error: String(error) });
  }
}

/** Прибрати рядки, старші за добу повторів Telegram; збій чистки не валить апдейт. */
async function prune(db: D1Database): Promise<void> {
  const last = prunedAt.get(db) ?? 0;
  if (Date.now() - last < PRUNE_INTERVAL_MS) return;
  prunedAt.set(db, Date.now());

  try {
    await db.prepare(`DELETE FROM webhook_updates WHERE received_at < ${RETENTION}`).run();
  } catch (error) {
    prunedAt.set(db, 0); // наступний апдейт спробує ще раз
    log("WEBHOOK", "update journal prune failed", { error: String(error) });
  }
}
