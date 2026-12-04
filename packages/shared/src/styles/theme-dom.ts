/**
 * Тема на екрані: атрибут на `<html>` і памʼять пристрою.
 *
 * **Одна дія на всю тему.** `applyTheme()` ставить атрибут `data-theme` і
 * зберігає вибір лише після цього, тож палітра й памʼять не розійдуться.
 *
 * **Шрифт тема не чіпає.** Типографіку продукту задає `tokens.css` одна на всі
 * теми: тема з власним шрифтом заголовків робила той самий екран іншим
 * продуктом, і вибір настрою непомітно міняв ще й читабельність.
 *
 * Тема живе атрибутом, а не JS-стилями: CSS читає `data-theme`, тож жодного
 * кольору в розмітці немає, а картка-прев'ю може показати тему, поставивши
 * той самий атрибут на собі.
 */

import { DEFAULT_THEME, isThemeId, THEME_KEY, type Scheme } from "./registry";

/** Сміття від попередніх моделей вигляду: більше не читаємо, лише прибираємо. */
const DEAD_KEYS = ["wwwuabot-colors", "wwwuabot-font"] as const;

/**
 * Типова тема продукту.
 *
 * Підказку системи (`prefers-color-scheme`) більше не читаємо: типова тема
 * «Палянична» — це вигляд продукту, а не стан пристрою. Хто хоче іншу, обирає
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
