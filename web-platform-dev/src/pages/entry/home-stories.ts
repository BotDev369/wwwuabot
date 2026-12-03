/**
 * Афішні кадри головної: порядок масиву — порядок гортання, брендового кадру
 * тут немає. Останній кадр — меню платформи: його пункт це адреса, знак і
 * підпис, а не текст у компоненті. Тексти — в `home-stories.json`
 * (`docs/HOME_STORIES.md`).
 *
 * @module web-platform-dev/src/pages/entry/home-stories
 */

import type { IconName } from "@wwwuabot/shared";
import rows from "./home-stories.json";

/** Пункт меню на кадрі-меню: куди веде, як зветься і яким знаком світиться. */
export interface HomeStoryMenuItem {
  /** Стабільний ключ пункту: не текст і не адреса. */
  key: string;
  label: string;
  icon: IconName;
  /** Адреса екрана платформи. */
  to: string;
}

export interface HomeStory {
  /** Стабільний ключ кадру: не текст і не адреса. */
  id: string;
  title: string;
  pitch?: string;
  image: string;
  /** Пункти меню: є лише в кадру, який замінює собою навігацію. */
  menu?: HomeStoryMenuItem[];
}

export const HOME_STORIES: readonly HomeStory[] = rows as unknown as readonly HomeStory[];
