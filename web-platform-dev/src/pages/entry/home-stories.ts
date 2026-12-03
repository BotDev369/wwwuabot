/**
 * Афішні кадри головної: порядок масиву — порядок гортання, брендового кадру
 * тут немає. Тексти — в `home-stories.json`: слово для людини це дані, а не
 * розмітка (`docs/HOME_STORIES.md`).
 *
 * @module web-platform-dev/src/pages/entry/home-stories
 */

import rows from "./home-stories.json";

export interface HomeStory {
  /** Стабільний ключ кадру: не текст і не адреса. */
  id: string;
  title: string;
  pitch: string;
  image: string;
  /** Підпис кнопки внизу кадру. */
  action: string;
  /** Куди веде «Перейти». */
  to: string;
}

export const HOME_STORIES: readonly HomeStory[] = rows;
