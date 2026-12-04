/**
 * Афішні кадри головної: порядок масиву — порядок гортання, брендового кадру
 * тут немає. Останній кадр — центр дій: його рядок це адреса, знак, назва й
 * підпис, а не текст у компоненті. Тексти — в `home-stories.json`
 * (`docs/HOME_STORIES.md`).
 *
 * @module web-platform-dev/src/pages/entry/home-stories
 */

import type { IconName } from "@wwwuabot/shared";
import rows from "./home-stories.json";

/** Дія на кадрі-центрі: куди веде, як зветься, чим пояснюється і яким знаком світиться. */
export interface HomeStoryAction {
  /** Стабільний ключ дії: не текст і не адреса. */
  key: string;
  label: string;
  desc: string;
  icon: IconName;
  /** Адреса екрана платформи. */
  to: string;
}

export interface HomeStory {
  /** Стабільний ключ кадру: не текст і не адреса. */
  id: string;
  title: string;
  pitch: string;
  /** Другий рядок опису: він заповнює смугу під фото й дає кадру вагу. */
  note?: string;
  /** Кругла віньєтка кадру: вона є в усіх чотирьох кадрах. */
  image?: string;
  /** Дії: є лише в останнього кадру, який замінює собою навігацію. */
  actions?: HomeStoryAction[];
}

export const HOME_STORIES: readonly HomeStory[] = rows as unknown as readonly HomeStory[];
