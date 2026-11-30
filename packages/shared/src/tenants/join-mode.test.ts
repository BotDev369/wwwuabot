/**
 * Режим входу з рядка бази: **відкриває тільки явне `open`**.
 *
 * Колонка, додана наявній таблиці, приходить `NULL`, тож «немає значення» і
 * «сміття» мусять закривати вхід: відкритий проєкт — вибір власника, а не стан
 * за замовчуванням (`docs/ENTRY_MODES.md`).
 *
 * @module @wwwuabot/shared/tenants/join-mode.test
 */

import { describe, expect, it } from "vitest";
import { TENANT_JOIN_MODES, tenantJoinMode } from "./index";

describe("режим входу", () => {
  it("відкриває лише `open`", () => {
    expect(tenantJoinMode("open")).toBe("open");
  });

  it("усе інше закриває вхід", () => {
    for (const raw of [undefined, null, "", "OPEN", "paid", "request", 1, {}]) {
      expect(tenantJoinMode(raw)).toBe("request");
    }
  });

  it("список режимів — рівно два", () => {
    expect(TENANT_JOIN_MODES).toEqual(["request", "open"]);
  });
});
