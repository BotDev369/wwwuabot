/**
 * Свіжість деплою: Cloudflare віддає історію в довільному порядку, а поріг
 * мусить бути один. Тест тримає саме крайові випадки — старий деплой, деплой
 * за хвилину до коміта (годинники) і сміття в історії.
 * @module scripts/lib/cloudflare-freshness.test
 */

import { describe, expect, it } from "vitest";
import { CLOCK_SKEW_MS, isFresh, newestOf } from "./cloudflare-freshness.mjs";

const COMMIT = Date.parse("2026-11-30T11:50:00Z");

describe("newestOf", () => {
  it("бере найновіший деплой, а не перший у відповіді", () => {
    const newest = newestOf([
      { id: "old", created_on: "2026-11-30T10:00:00Z" },
      { id: "new", created_on: "2026-11-30T11:54:53Z" },
    ]);

    expect(newest).toEqual({ id: "new", createdOn: "2026-11-30T11:54:53Z" });
  });

  it("розбирає обгортку API `{ result: { deployments } }` і голий масив", () => {
    const one = [{ id: "a", created_on: "2026-11-30T11:54:53Z" }];
    expect(newestOf({ deployments: one })?.id).toBe("a");
    expect(newestOf(one)?.id).toBe("a");
    expect(newestOf(null)).toBeNull();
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
