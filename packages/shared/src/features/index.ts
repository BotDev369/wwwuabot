/**
 * Фічі платформи: реєстр (що належить розділу) і перемикачі проєкту.
 * Правила — `docs/FEATURES.md`.
 *
 * @module @wwwuabot/shared/features
 */

export {
  FEATURES,
  featureByKey,
  featureOfApiPath,
  featureOfBotScreen,
  featureOfScreen,
} from "./registry";
export type { FeatureDef } from "./registry";
export { isFeatureEnabled, readDisabledFeatures, setFeatureEnabled } from "./availability";
