/**
 * Бік сесії — один раз на сторінку: `AuthGate` уже спитав `/auth/check`, а
 * екранам досить пам'яті процесу. Поки бік невідомий, екран поводиться як
 * повний — сервер усе одно перевіряє роль на незворотних діях.
 *
 * @module web-admin-dev/src/shared/api/session-side
 */

import type { SessionSide } from "./auth.api";

let remembered: SessionSide | null = null;

/** Запам'ятати бік одразу після перевірки входу. */
export function rememberSessionSide(side: SessionSide | null): void {
  remembered = side;
}

/** Бік поточного входу; `null` — ще не знали. */
export function currentSessionSide(): SessionSide | null {
  return remembered;
}
