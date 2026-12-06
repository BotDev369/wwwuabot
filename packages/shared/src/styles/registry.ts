/**
 * THEME REGISTRY — три теми: «Паляниця» (типова), «День», «Ніч»
 *
 * Тем рівно три, і вибір — явний: три стани перемикачем не показати чесно.
 * Тема не міняє шрифт — типографіка одна на всі теми. Файл без DOM: читають
 * і сервер, і клієнт, а застосування живе в `styles/theme-dom.ts`.
 */

/** Світлота теми: потрібна хрому Telegram і нативним контролам. */
export type ThemeMode = "light" | "dark";

export interface ThemeDefinition {
  /** Значення `data-theme` і ключ у памʼяті пристрою. */
  id: string;
  /** Назва для людини — одне слово. */
  label: string;
  /** Коротке пояснення, чим тема відрізняється. */
  hint: string;
  mode: ThemeMode;
}

/** Три теми. Порядок — типова, світла, темна: так само, як у списку вибору. */
export const THEMES = [
  {
    id: "palianytsia",
    label: "Паляниця",
    hint: "Печене полотно бренду",
    mode: "light",
  },
  {
    id: "light",
    label: "День",
    hint: "Теплий світлий день",
    mode: "light",
  },
  {
    id: "dark",
    label: "Ніч",
    hint: "Тепла тиха ніч",
    mode: "dark",
  },
] as const satisfies readonly ThemeDefinition[];

/** Ідентифікатор теми — рівно те, що є в реєстрі. */
export type Scheme = (typeof THEMES)[number]["id"];

export type Theme = Scheme;

/** Ключ вибору в памʼяті пристрою — один на `initTheme`, `useStyleTheme` і вибір. */
export const THEME_KEY = "wwwuabot-theme";

/** Без вибору продукт відкривається в паляничній — це типовий вигляд. */
export const DEFAULT_THEME: Scheme = "palianytsia";

/** Чи рядок — ідентифікатор теми з реєстру (а не сміття зі сховища). */
export function isThemeId(value: unknown): value is Scheme {
  return typeof value === "string" && THEMES.some((theme) => theme.id === value);
}

/** Опис теми за ідентифікатором. Невідомий — типова. */
export function themeById(id: string): ThemeDefinition {
  return THEMES.find((theme) => theme.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME)!;
}
