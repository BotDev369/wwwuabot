/**
 * Меню платформи відкривають дві поверхні: гамбургер хедера й смуга вітрини.
 * Стан живе в каркасі, тож сторінка просить його через цей контекст.
 *
 * @module web-platform-dev/src/layout/menu-open
 */

import { createContext, useContext } from "react";

/** Відкрити меню; `null` — сторінка стоїть поза каркасом (тести, макети). */
export const MenuOpenContext = createContext<(() => void) | null>(null);

export function useMenuOpen(): (() => void) | null {
  return useContext(MenuOpenContext);
}
