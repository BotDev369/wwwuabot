/**
 * Карта проєкту: платформа лишається платформою, бот і адмінка мають власні
 * ознаки, а підпис місця читається з одного реєстру.
 *
 * @module @wwwuabot/shared/screens/registry.test
 */

import { describe, expect, it } from "vitest";
import {
  ADMIN_SCREENS,
  ALL_SCREENS,
  BOT_SCREENS,
  SCREENS,
  placeLabel,
  screenByKey,
} from "./registry";

describe("карта проєкту", () => {
  it("тримає три поверхні в одному списку й не змішує їх", () => {
    expect(SCREENS.length).toBeGreaterThanOrEqual(40);
    expect(SCREENS.every((screen) => screen.surface === "platform")).toBe(true);
    expect(ADMIN_SCREENS.length).toBeGreaterThanOrEqual(15);
    expect(BOT_SCREENS.length).toBeGreaterThanOrEqual(5);
    expect(ALL_SCREENS).toHaveLength(SCREENS.length + ADMIN_SCREENS.length + BOT_SCREENS.length);
  });

  it("кожне місце бота впізнається командою, видом, префіксом або сценарієм", () => {
    for (const screen of BOT_SCREENS) {
      const matcher = screen.bot;
      expect(
        (matcher?.commands?.length ?? 0) > 0 ||
          (matcher?.callbacks?.length ?? 0) > 0 ||
          (matcher?.views?.length ?? 0) > 0 ||
          matcher?.inline === true ||
          matcher?.dynamic === "scenario",
      ).toBe(true);
    }
    expect(BOT_SCREENS.find((screen) => screen.key === "bot.start")?.bot?.commands).toContain(
      "/start",
    );
  });

  it("екран адмінки несе маршрут, а не адресу платформи", () => {
    for (const screen of ADMIN_SCREENS) {
      expect(screen.path).toBeNull();
      expect(screen.route?.startsWith("/")).toBe(true);
    }
    expect(screenByKey("admin.analytics")?.route).toBe("/analytics");
    expect(screenByKey("admin.spending.orgs")?.parent).toBe("admin.spending");
  });

  it("підпис місця знає всі поверхні, а невідомий ключ не губиться", () => {
    expect(placeLabel("trackers")).toBe("Трекери");
    expect(placeLabel("bot.start")).toBe("Старт");
    expect(placeLabel("admin.users")).toBe("Користувачі");
    expect(placeLabel("no-such-place")).toBe("no-such-place");
  });
});
