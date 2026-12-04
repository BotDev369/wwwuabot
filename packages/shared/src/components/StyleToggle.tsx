/**
 * `ThemeButton` — **явний вибір теми**: список із трьох рядків.
 *
 * Перемикача тут немає навмисно: станів три, і ковзний перемикач показував би
 * два з них, а третій ховав. Рядок зі знаком, назвою й позначкою поточного
 * вибору — це і є чесна відповідь на питання «яка тема стоїть».
 *
 * Спільний для обох оболонок: адмінка ставить його в сайдбар, платформа — у
 * меню.
 *
 * @module packages/shared/src/components/StyleToggle
 */

import type { ReactElement } from "react";
import { THEMES } from "../styles/registry";
import { Icon } from "./Icon";
import { useStyleTheme } from "./theme";

export { useStyleTheme } from "./theme";

/** Знак теми: тепла й світла — сонце, ніч — місяць. */
function themeIcon(id: string): "sun" | "moon" {
  return id === "dark" ? "moon" : "sun";
}

export function ThemeButton({ compact = false }: { compact?: boolean }): ReactElement {
  const { scheme, setScheme } = useStyleTheme();

  return (
    <div
      className={`wb-theme-chooser${compact ? " wb-theme-chooser--compact" : ""}`}
      role="radiogroup"
      aria-label="Тема"
    >
      {THEMES.map((theme) => {
        const active = theme.id === scheme;
        return (
          <button
            key={theme.id}
            type="button"
            role="radio"
            aria-checked={active}
            title={compact ? `${theme.label} — ${theme.hint}` : theme.hint}
            onClick={() => setScheme(theme.id)}
            className={`wb-theme-option${active ? " is-active" : ""}`}
          >
            <span className="wb-theme-option__icon">
              <Icon name={themeIcon(theme.id)} size={18} />
            </span>
            {compact ? null : <span className="wb-theme-option__label">{theme.label}</span>}
          </button>
        );
      })}
    </div>
  );
}

/* ─── Legacy exports (deprecated) ──────────────────────────────────────── */

/** @deprecated Use ThemeButton instead */
export function StylePicker(_props?: { compact?: boolean }) {
  return null;
}

/** @deprecated Use ThemeButton instead */
export function ThemeToggle(_props?: { compact?: boolean }) {
  return null;
}
