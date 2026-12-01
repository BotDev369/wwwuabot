/**
 * Фічі, які власник спільноти перемикає сам (P3). Перелік — це дозвіл: розділи,
 * без яких спільнота не керується, не перемикаються, а одрук у ключі не
 * відкриває нового перемикача.
 *
 * @module packages/shared/src/features/owner-toggle.test
 */

import { describe, expect, it } from "vitest";
import {
  FEATURES,
  OWNER_LOCKED_FEATURES,
  isOwnerToggleable,
  ownerToggleableFeatures,
} from "./index";

describe("перелік фіч власника спільноти", () => {
  it("каталог, головна, керування й акаунт лишаються ввімкненими завжди", () => {
    for (const key of ["communities", "day", "project", "account"]) {
      expect(isOwnerToggleable(key)).toBe(false);
    }
  });

  it("решту розділів реєстру власник перемикає", () => {
    const toggled = ownerToggleableFeatures().map((feature) => feature.key);
    expect(toggled).toContain("shops");
    expect(toggled).toContain("trackers");
    expect(toggled).not.toContain("day");
    // Перелік власника — підмножина реєстру, а не другий список розділів:
    // різниця рівно закріплені, і жоден закріплений не перемикається.
    expect(toggled.length).toBe(FEATURES.length - OWNER_LOCKED_FEATURES.length);
    for (const key of OWNER_LOCKED_FEATURES) expect(toggled).not.toContain(key);
  });

  it("невідомий ключ не стає перемикачем", () => {
    expect(isOwnerToggleable("shops2")).toBe(false);
    expect(isOwnerToggleable("")).toBe(false);
  });
});
