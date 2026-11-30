/**
 * Кеш реєстру екранів на сесію: один запит на застосунок, збій мережі — не «порожньо».
 *
 * @module web-platform-dev/src/layout/screens-cache
 */

import type { ScreenRow } from "@wwwuabot/shared/screens";
import { fetchScreens, type ScreensLoad } from "@/shared/api/screens.api";

let cached: ScreenRow[] | null = null;
let inFlight: Promise<ScreensLoad> | null = null;

function loaded(rows: ScreenRow[]): ScreensLoad {
  return { ok: true, rows, denied: false };
}

/**
 * Прочитати реєстр.
 *
 * Кешується **лише успіх**: відмова за членством мусить перевірятися знову,
 * щойно людина вступила, інакше екран входу лишався б назавжди.
 */
export function loadScreens(): Promise<ScreensLoad> {
  if (cached) return Promise.resolve(loaded(cached));
  if (!inFlight) {
    inFlight = fetchScreens()
      .then((result) => {
        if (result.ok) cached = result.rows;
        return result;
      })
      .catch((): ScreensLoad => ({ ok: false, rows: [], denied: false }))
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

/** Забути прочитане: потрібно тестам, вступові й правці екрана без перезавантаження. */
export function forgetScreens(): void {
  cached = null;
  inFlight = null;
}
