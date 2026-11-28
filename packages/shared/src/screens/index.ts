/**
 * Екрани платформи як контент: адреса, назва й батько — у `registry.json`
 * (той самий рядок, що їде в `platform_screens`), слова — у `page_data`.
 * Правило й порядок — `docs/SCREEN_TEXTS.md`.
 *
 * @module @wwwuabot/shared/screens
 */

export {
  ADMIN_SCREENS,
  ALL_SCREENS,
  BOT_SCREENS,
  PLATFORM_SCREENS,
  SCREENS,
  SCREEN_RESERVED_SLUGS,
  isPlatformScreenKey,
  matchScreen,
  placeLabel,
  screenByKey,
  screenChain,
  screenHref,
  screenKeyOfPath,
  screenLabel,
  screenPath,
  screenRoot,
} from "./registry";
export type {
  BotMatcher,
  ScreenDef,
  ScreenMatch,
  ScreenRow,
  ScreenSurface,
} from "./registry";

export { MENU_GROUPS, MENU_REST_KEY, menuGroupsFromRows } from "./menu";
export type { MenuGroup, MenuGroupDef } from "./menu";

export { formatScreenText, missingScreenTexts, readScreenTexts, screenText } from "./texts";
export type { ScreenTexts } from "./texts";
