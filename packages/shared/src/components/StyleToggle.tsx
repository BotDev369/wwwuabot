/**
 * `ThemeButton` — **одна іконка теми**, а вибір — маленьким меню.
 *
 * Три рядки в меню займали пів сайдбара під те, що міняють раз на сесію. Тепер
 * у хромі стоїть один знак поточної теми (сонце — теплі й світла, місяць —
 * ніч), а тап відкриває список із трьох назв: ковзний перемикач показав би дві
 * з трьох, тож варіанти лишаються списком — просто схованим під знаком.
 *
 * Спільний для всіх місць: адмінка ставить його в сайдбар, платформа — у меню,
 * сторіз — у верхній рядок замість кнопки меню.
 *
 * @module packages/shared/src/components/StyleToggle
 */

import { useEffect, useRef, useState, type ReactElement } from "react";
import { THEMES } from "../styles/registry";
import { Icon } from "./Icon";
import { useStyleTheme } from "./theme";

export { useStyleTheme } from "./theme";

/** Ім'я вибору — одне на кнопку й на поверхню, щоб не розходилось. */
const THEME_LABEL = "Тема";

/** Знак теми: тепла й світла — сонце, ніч — місяць. */
function themeIcon(id: string): "sun" | "moon" {
  return id === "dark" ? "moon" : "sun";
}

export function ThemeButton({ compact = false }: { compact?: boolean }): ReactElement {
  const { scheme, setScheme } = useStyleTheme();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const current = THEMES.find((theme) => theme.id === scheme) ?? THEMES[0];

  // Меню — поверхня: закривають її дотик повз неї й `Escape`, як будь-яку
  // іншу випадайку. Фокус повертається на знак, інакше клавіатура губиться.
  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event: MouseEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className={`wb-theme${compact ? " wb-theme--compact" : ""}`} ref={root}>
      <button
        type="button"
        ref={trigger}
        className="wb-theme-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${THEME_LABEL}: ${current.label}`}
        title={`${THEME_LABEL}: ${current.label}`}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name={themeIcon(current.id)} size={20} />
      </button>
      {open && (
        <div className="wb-theme-menu" role="menu" aria-label={THEME_LABEL}>
          {THEMES.map((theme) => {
            const active = theme.id === scheme;
            return (
              <button
                key={theme.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                title={theme.hint}
                className={`wb-theme-item${active ? " is-active" : ""}`}
                onClick={() => {
                  setScheme(theme.id);
                  setOpen(false);
                  trigger.current?.focus();
                }}
              >
                <span className="wb-theme-item__icon">
                  <Icon name={themeIcon(theme.id)} size={20} />
                </span>
                <span className="wb-theme-item__label">{theme.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * `ThemePicker` — вибір теми **рядком у самій поверхні**, без випадайки.
 *
 * У шухляді платформи меню теми висіло над першими пунктами, накривало їх і
 * зсувалось разом зі своїм верхнім рядком — вибір «скакав». Тепер три теми
 * стоять трьома рівними клітинками на власному місці: відкривати нічого, і
 * жоден пункт не ховається під списком.
 */
export function ThemePicker(): ReactElement {
  const { scheme, setScheme } = useStyleTheme();

  return (
    <div className="wb-theme-picker" role="radiogroup" aria-label={THEME_LABEL}>
      {THEMES.map((theme) => {
        const active = theme.id === scheme;
        return (
          <button
            key={theme.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={theme.label}
            title={theme.hint}
            className={`wb-theme-choice${active ? " is-active" : ""}`}
            onClick={() => setScheme(theme.id)}
          >
            <span className="wb-theme-choice__icon">
              <Icon name={themeIcon(theme.id)} size={18} />
            </span>
            <span className="wb-theme-choice__label">{theme.label}</span>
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
