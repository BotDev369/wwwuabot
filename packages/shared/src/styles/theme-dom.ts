/**
 * Тема на екрані: атрибут на `<html>` і памʼять пристрою.
 *
 * `applyTheme()` ставить `data-theme` і лише потім зберігає вибір, тож палітра
 * й памʼять не розійдуться. Шрифт тема не чіпає — типографіка одна на всі теми
 * (`styles/tokens.css`). Тема живе атрибутом, а не JS-стилями: картка-прев'ю
 * показує тему, поставивши той самий атрибут на собі.
 */

import { DEFAULT_THEME, isThemeId, THEME_KEY, type Scheme } from "./registry";

/** Сміття від попередніх моделей вигляду: більше не читаємо, лише прибираємо. */
const DEAD_KEYS = ["wwwuabot-colors", "wwwuabot-font"] as const;

/**
 * Типова тема продукту.
 *
 * Підказку системи (`prefers-color-scheme`) більше не читаємо: типова тема
 * «Паляниця» — це вигляд продукту, а не стан пристрою. Хто хоче іншу, обирає
 * її сам, і вибір переживає перезапуск.
 */
export function systemTheme(): Scheme {
  return DEFAULT_THEME;
}

/** Вибір із памʼяті пристрою. Сміття, чуже значення й порожнеча — типова тема. */
export function readStoredTheme(): Scheme {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return isThemeId(stored) ? stored : systemTheme();
  } catch {
    return systemTheme();
  }
}

/** Запис вибору. Невідомий ідентифікатор не пишеться — його немає в реєстрі. */
function saveStoredTheme(theme: Scheme): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* приватний режим — вибір просто не переживе перезавантаження */
  }
}

/**
 * Застосувати тему: атрибут і памʼять.
 *
 * `data-colors*` знімаються навмисно: вони лишились від трьох кольорів
 * людини, і теперішня палітра не мусить програвати мертвому селекторові.
 */
export function applyTheme(theme: Scheme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;

  root.setAttribute("data-theme", theme);
  root.removeAttribute("data-colors");
  root.removeAttribute("data-colors-mode");
  saveStoredTheme(theme);
}

/** Забути вибір: продукт вертається до типової теми. */
export function clearStoredTheme(): void {
  try {
    localStorage.removeItem(THEME_KEY);
    for (const key of DEAD_KEYS) localStorage.removeItem(key);
  } catch {
    /* нічого не втрачено */
  }
  applyTheme(DEFAULT_THEME);
}
