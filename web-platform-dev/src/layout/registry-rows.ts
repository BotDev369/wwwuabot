/**
 * Реєстр у формі рядків — перший кадр до відповіді `/api/screens`, щоб меню
 * існувало й без мережі; після відповіді перемагають рядки з бази.
 * @module web-platform-dev/src/layout/registry-rows
 */

import { SCREENS, type ScreenRow } from "@wwwuabot/shared/screens";

export const REGISTRY_ROWS: readonly ScreenRow[] = SCREENS.map((screen) => ({
  key: screen.key,
  parentKey: screen.parent,
  title: screen.title,
  icon: screen.icon,
  sortOrder: screen.sort,
  inMenu: screen.inMenu,
  texts: {},
}));
