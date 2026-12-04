/**
 * ═══════════════════════════════════════════════════════════════════════════
 * THEME REGISTRY — три теми: палянична, світла й темна
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * **Тем рівно три, і вибір — явний.** «Палянична» (типова) живе в
 * `styles/themes.css`, світла — у `styles/tokens.css`, темна — там само в
 * `themes.css`. Людина бачить список і обирає тему, а не перемикає світло
 * навпіл: три стани перемикачем не показати чесно.
 *
 * **Тема не міняє шрифт.** Типографіка продукту одна на всі теми: інакше
 * зміна теми переписувала заголовки, і той самий екран виглядав іншим
 * продуктом.
 *
 * Файл **без DOM**: його читає і сервер, і клієнт. Застосування — у
 * `styles/theme-dom.ts`.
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
    label: "Палянична",
    hint: "Тепле пшеничне полотно",
    mode: "light",
  },
  {
    id: "light",
    label: "Світла",
    hint: "Нейтральний білий день",
    mode: "light",
  },
  {
    id: "dark",
    label: "Темна",
    hint: "Нічний вигляд",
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
