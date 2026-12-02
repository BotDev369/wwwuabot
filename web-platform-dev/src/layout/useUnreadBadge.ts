/**
 * Скільки повідомлень чекає — число для бейджа в меню. Пушів у Mini App немає,
 * тож питаємо самі: крок 25 → 90 с, поки число те саме, і назад до базового на
 * зміну числа, `onUnreadChanged` чи повернення у фокус; невидимий застосунок не
 * питає, помилку не показуємо. Деталі — `docs/MESSAGES.md`.
 * @module web-platform-dev/src/layout/useUnreadBadge
 */

import { useEffect, useState } from "react";
import { onUnreadChanged } from "@wwwuabot/shared/messages";
import { messagesApi } from "@/shared/api/messages.api";

/** Базовий крок: одразу після зміни, сигналу чи повернення у фокус. */
export const BADGE_POLL_MS = 25_000;

/** Стеля відступу: далі крок не росте, навіть якщо тихо годинами. */
export const BADGE_POLL_MAX_MS = 90_000;

/** Кроки відступу, поки число не змінюється. */
const BADGE_POLL_STEPS = [BADGE_POLL_MS, 40_000, 60_000, BADGE_POLL_MAX_MS] as const;

export function useUnreadBadge(): number {
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let running = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let step = 0;
    let resetNext = true;
    let last: number | null = null;

    async function tick(): Promise<void> {
      timer = null;

      let changed = false;
      try {
        const count = await messagesApi.badge();
        if (cancelled) return;
        changed = last !== null && count !== last;
        last = count;
        setUnread(count);
      } catch {
        // Мовчки: бейдж — підказка, а не стан, про який треба звітувати.
      }

      if (cancelled || !running) return;
      step = changed || resetNext ? 0 : Math.min(step + 1, BADGE_POLL_STEPS.length - 1);
      resetNext = false;
      timer = setTimeout(() => void tick(), BADGE_POLL_STEPS[step] ?? BADGE_POLL_MAX_MS);
    }

    function start(): void {
      if (running) return;
      running = true;
      step = 0;
      resetNext = true;
      void tick();
    }

    function stop(): void {
      running = false;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    }

    /** Привід перечитати зразу: власна дія або повернення у фокус. */
    function pollNow(): void {
      if (!running) return;
      resetNext = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      void tick();
    }

    // `visibilitychange` — єдине, що справді каже «людина дивиться»: у Mini App
    // згортання не завжди дає `blur`, а `focus` приходить і без повернення
    // видимості (напр. після діалогу).
    function handleVisibility(): void {
      if (document.hidden) stop();
      else start();
    }

    // Сигнал «переписку змінили» — другий привід опитувати, крім таймера.
    // Невидимий екран його ігнорує: наступний `start()` і так питає зразу.
    const off = onUnreadChanged(() => pollNow());

    if (document.hidden) stop();
    else start();
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      off();
      stop();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  return unread;
}
