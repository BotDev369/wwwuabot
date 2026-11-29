/**
 * Реєстр фіч: **що можна вимкнути проєктові** і що належить фічі.
 *
 * Фіча — розділ платформи, а не екран: підсторінки успадковують корінь, а
 * `api` і `bot` називають поверхні, де вона зникає разом із меню. Дані —
 * `features.json` (його читає `check:features`), правила — `docs/FEATURES.md`.
 * @module @wwwuabot/shared/features
 */

import { screenByKey, screenRoot } from "../screens/registry";
import data from "./features.json";

/** Фіча: ключ розділу платформи плюс поверхні, які вона забирає з собою. */
export interface FeatureDef {
  /** Ключ кореневого екрана платформи; він же ключ фічі. */
  key: string;
  /** Префікси API, які обслуговують лише цю фічу. */
  api: readonly string[];
  /** Ключі місць бота (`bot.cart`), які належать фічі. */
  bot: readonly string[];
}

/** Усі фічі — рівно по одній на розділ платформи. */
export const FEATURES: readonly FeatureDef[] = data as readonly FeatureDef[];

const BY_KEY = new Map(FEATURES.map((feature) => [feature.key, feature]));

/** Фіча за ключем; `null` — такого розділу немає. */
export function featureByKey(key: string): FeatureDef | null {
  return BY_KEY.get(key) ?? null;
}

/**
 * Фіча екрана платформи: корінь ланцюжка батьків.
 *
 * `entry` — вітрина входу, а не розділ: її не вимикають. Невідомий ключ теж
 * повертає `null` — краще лишити екран видимим, ніж сховати його через
 * друкарську помилку в реєстрі.
 */
export function featureOfScreen(key: string): string | null {
  const screen = screenByKey(key);
  if (!screen || screen.surface !== "platform") return null;
  const root = screenRoot(key);
  return BY_KEY.has(root) ? root : null;
}

/** Фіча, якій належить шлях API; найдовший префікс виграє. */
export function featureOfApiPath(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  let found: string | null = null;
  let length = 0;
  for (const feature of FEATURES) {
    for (const prefix of feature.api) {
      const owns = path === prefix || path.startsWith(`${prefix}/`);
      if (owns && prefix.length > length) {
        found = feature.key;
        length = prefix.length;
      }
    }
  }
  return found;
}

/** Фіча місця бота (`bot.cart`); `null` — місце не належить жодній фічі. */
export function featureOfBotScreen(key: string): string | null {
  for (const feature of FEATURES) {
    if (feature.bot.includes(key)) return feature.key;
  }
  return null;
}
