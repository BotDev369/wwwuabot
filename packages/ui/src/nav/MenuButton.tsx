/**
 * `MenuButton` — вхід у навігацію: **три смуги** в закритому стані, хрестик у
 * відкритому. Знак один на адмінку й платформу: меню скрізь те саме, тож і
 * кнопка, що його відкриває, не може виглядати інакше.
 *
 * @module packages/ui/src/nav/MenuButton
 */

import type { ReactElement } from "react";
import { Icon } from "@wwwuabot/shared";

/** Слово меню — одне на кнопку й на підпис поверхні, щоб не розходилось. */
export const MENU_LABEL = "Меню";

/**
 * Сам знак меню — **штатна іконка набору** (`icons.menu`: три рівні смуги), а не
 * власні смужки. Один кирпичик на весь продукт: адмінка, хедер платформи й
 * смуга спільнот малюють буквально ту саму іконку. Відкрите меню — такий самий
 * типовий хрестик (`icons.close`).
 */
export function MenuMark({ open = false }: { open?: boolean }): ReactElement {
  return (
    <span className="wb-menubtn__mark" aria-hidden="true">
      <Icon name={open ? "close" : "menu"} size={24} />
    </span>
  );
}

export interface MenuButtonProps {
  /** Меню відкрите: замість трьох смуг — хрестик. */
  open?: boolean;
  onClick: () => void;
  /** Підпис для скрінрідера; за замовчуванням — `MENU_LABEL`. */
  label?: string;
  /** Скільки непрочитаного чекає: число на кнопці; нуль — без позначки. */
  badge?: number;
}

export function MenuButton({
  open = false,
  onClick,
  label = MENU_LABEL,
  badge = 0,
}: MenuButtonProps): ReactElement {
  const count = badge > 0 ? Math.trunc(badge) : 0;
  return (
    <button
      type="button"
      className="wb-menubtn"
      aria-label={count > 0 ? `${label} (${count})` : label}
      aria-expanded={open}
      data-open={open ? "true" : undefined}
      onClick={onClick}
    >
      <MenuMark open={open} />
      {count > 0 && (
        <span className="wb-menubtn__badge" aria-hidden="true">
          {count}
        </span>
      )}
    </button>
  );
}
