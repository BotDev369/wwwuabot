/**
 * `MenuButton` — вхід у навігацію: паляниця в закритому стані, смуги-хрестик у
 * відкритому. Хрестик закриття не може виглядати як хліб: його впізнають, а не
 * згадують. Фото передає місце — знак продукту живе не в спільному компоненті.
 *
 * @module packages/ui/src/nav/MenuButton
 */

import type { ReactElement } from "react";

/** Слово меню — одне на кнопку й на підпис поверхні, щоб не розходилось. */
export const MENU_LABEL = "Меню";

export interface MenuButtonProps {
  /** Меню відкрите: замість паляниці — смуги, складені в хрестик. */
  open?: boolean;
  onClick: () => void;
  /** Підпис для скрінрідера; за замовчуванням — `MENU_LABEL`. */
  label?: string;
  /**
   * Кадр паляниці для закритого стану. Без нього — три смуги, як в адмінці:
   * знак місця, а не знак продукту.
   */
  photo?: string;
  /** Скільки непрочитаного чекає: число на кнопці; нуль — без позначки. */
  badge?: number;
}

export function MenuButton({
  open = false,
  onClick,
  label = MENU_LABEL,
  photo,
  badge = 0,
}: MenuButtonProps): ReactElement {
  const bread = photo != null && !open;
  const count = badge > 0 ? Math.trunc(badge) : 0;
  return (
    <button
      type="button"
      className={`wb-menubtn${bread ? " wb-menubtn--bread" : ""}`}
      aria-label={count > 0 ? `${label} (${count})` : label}
      aria-expanded={open}
      data-open={open ? "true" : undefined}
      onClick={onClick}
    >
      {bread ? (
        <span className="wb-menubtn__bread" aria-hidden="true">
          <img src={photo} alt="" draggable={false} />
        </span>
      ) : (
        <span className="wb-menubtn__bars" aria-hidden="true">
          <span className="wb-menubtn__bar" />
          <span className="wb-menubtn__bar" />
          <span className="wb-menubtn__bar" />
        </span>
      )}
      {count > 0 && (
        <span className="wb-menubtn__badge" aria-hidden="true">
          {count}
        </span>
      )}
    </button>
  );
}
