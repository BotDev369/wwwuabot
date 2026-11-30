/**
 * Свіжість деплою: Cloudflare віддає історію в довільному порядку, а поріг
 * мусить бути один. Тест тримає саме крайові випадки — старий деплой, деплой
 * за хвилину до коміта (годинники) і сміття в історії.
 * @module scripts/lib/cloudflare-freshness.test
 */

import { describe, expect, it } from "vitest";
import { CLOCK_SKEW_MS, isFresh, listOf, newestOf } from "./cloudflare-freshness.mjs";

const COMMIT = Date.parse("2026-11-30T11:50:00Z");

describe("listOf", () => {
  it("бере деплої з обгортки API і з голого масиву", () => {
    expect(listOf({ deployments: [{ id: "a" }] })).toEqual([{ id: "a" }]);
    expect(listOf([{ id: "b" }])).toEqual([{ id: "b" }]);
    expect(listOf(null)).toEqual([]);
  });
});

describe("newestOf", () => {
  it("бере найновіший деплой, а не перший у відповіді", () => {
    const newest = newestOf([
      { id: "old", created_on: "2026-11-30T10:00:00Z", versions: [{ version_id: "v1" }] },
      { id: "new", created_on: "2026-11-30T11:54:53Z", versions: [{ version_id: "v2" }] },
    ]);

    expect(newest).toEqual({ id: "new", createdOn: "2026-11-30T11:54:53Z", version: "v2" });
  });

  it("порожня історія й сміття без дати — це null, а не вигаданий деплой", () => {
    expect(newestOf([])).toBeNull();
    expect(newestOf([{ id: "x", created_on: "не дата" }, { id: "y" }])).toBeNull();
  });
});

describe("isFresh", () => {
  it("деплой після коміта — свіжий", () => {
    expect(isFresh("2026-11-30T11:54:53Z", COMMIT)).toBe(true);
  });

  it("деплой до коміта — старий, навіть якщо він найновіший у історії", () => {
    expect(isFresh("2026-11-30T10:00:00Z", COMMIT)).toBe(false);
  });

  it("різниця годинників у межах допуску не робить свіжий деплой старим", () => {
    const justBefore = new Date(COMMIT - CLOCK_SKEW_MS + 1000).toISOString();
    expect(isFresh(justBefore, COMMIT)).toBe(true);
    expect(isFresh(new Date(COMMIT - CLOCK_SKEW_MS - 1000).toISOString(), COMMIT)).toBe(false);
  });
});
