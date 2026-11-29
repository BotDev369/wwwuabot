/**
 * Кеш реєстру екранів на сесію: один запит на застосунок, збій мережі — порожньо.
 *
 * @module web-platform-dev/src/layout/screens-cache
 */

import type { ScreenRow } from "@wwwuabot/shared/screens";
import { fetchScreens } from "@/shared/api/screens.api";

let cached: ScreenRow[] | null = null;
let inFlight: Promise<ScreenRow[] | null> | null = null;

/**
 * Прочитати реєстр; збій мережі — `null`, не порожній список.
 *
 * Порожній список означав би «проєкт не бачить жодного екрана», і гейт
 * маршруту викидав би людину на головну через одну невдалу відповідь.
 */
export function loadScreens(): Promise<ScreenRow[] | null> {
  if (cached) return Promise.resolve(cached);
  if (!inFlight) {
    inFlight = fetchScreens()
      .then((rows) => {
        cached = rows;
        return rows;
      })
      .catch(() => null)
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

/** Забути прочитане: потрібно тестам і правці екрана без перезавантаження. */
export function forgetScreens(): void {
  cached = null;
  inFlight = null;
}
