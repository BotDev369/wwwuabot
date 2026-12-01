/**
 * Фічі платформи: реєстр (що належить розділу) і перемикачі проєкту.
 * Правила — `docs/FEATURES.md`.
 *
 * @module @wwwuabot/shared/features
 */

export {
  FEATURES,
  OWNER_LOCKED_FEATURES,
  featureByKey,
  isOwnerToggleable,
  ownerToggleableFeatures,
  featureOfApiPath,
  featureOfBotScreen,
  featureOfScreen,
} from "./registry";
export type { FeatureDef } from "./registry";
export { isFeatureEnabled, readDisabledFeatures, setFeatureEnabled } from "./availability";
