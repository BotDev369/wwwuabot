/**
 * Фічі, які власник спільноти перемикає сам (P3). Перелік — це дозвіл: розділи,
 * без яких спільнота не керується, не перемикаються, а одрук у ключі не
 * відкриває нового перемикача.
 *
 * @module packages/shared/src/features/owner-toggle.test
 */

import { describe, expect, it } from "vitest";
import { FEATURES, isOwnerToggleable, ownerToggleableFeatures } from "./index";

describe("перелік фіч власника спільноти", () => {
  it("головна, керування й акаунт лишаються ввімкненими завжди", () => {
    for (const key of ["day", "project", "account"]) {
      expect(isOwnerToggleable(key)).toBe(false);
    }
  });

  it("решту розділів реєстру власник перемикає", () => {
    const toggled = ownerToggleableFeatures().map((feature) => feature.key);
    expect(toggled).toContain("shops");
    expect(toggled).toContain("trackers");
    expect(toggled).not.toContain("day");
    // Перелік власника — підмножина реєстру, а не другий список розділів.
    expect(toggled.length).toBe(FEATURES.length - 3);
  });

  it("невідомий ключ не стає перемикачем", () => {
    expect(isOwnerToggleable("shops2")).toBe(false);
    expect(isOwnerToggleable("")).toBe(false);
  });
});
