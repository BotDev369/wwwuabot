/**
 * Реєстр фіч: фіча — розділ, а не екран; підсторінки успадковують корінь.
 *
 * @module @wwwuabot/shared/features/registry.test
 */

import { describe, expect, it } from "vitest";
import {
  FEATURES,
  featureByKey,
  featureOfApiPath,
  featureOfBotScreen,
  featureOfScreen,
} from "./registry";

describe("реєстр фіч", () => {
  it("кожен розділ платформи має рівно одну фічу", () => {
    const keys = FEATURES.map((feature) => feature.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain("shops");
    expect(keys).toContain("trackers");
  });

  it("підсторінка належить фічі кореня", () => {
    expect(featureOfScreen("shops")).toBe("shops");
    expect(featureOfScreen("scenarios.products")).toBe("shops");
    expect(featureOfScreen("scenarios.order")).toBe("shops");
    expect(featureOfScreen("analysis.tests")).toBe("analysis");
  });

  it("вітрина входу й невідомий ключ — не фіча", () => {
    expect(featureOfScreen("entry")).toBeNull();
    expect(featureOfScreen("nope")).toBeNull();
  });

  it("шлях API належить фічі лише на межі префікса", () => {
    expect(featureOfApiPath("/api/user/shop/products")).toBe("shops");
    expect(featureOfApiPath("/api/user/shop")).toBe("shops");
    expect(featureOfApiPath("/api/user/shopping")).toBeNull();
    expect(featureOfApiPath("/api/user/profile")).toBeNull();
  });

  it("місце бота належить фічі, яка його називає", () => {
    expect(featureOfBotScreen("bot.cart")).toBe("shops");
    expect(featureOfBotScreen("bot.start")).toBeNull();
    expect(featureByKey("shops")?.bot).toEqual(["bot.cart"]);
  });
});
