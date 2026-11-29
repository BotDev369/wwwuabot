/**
 * Фільтр за проєктом: головний проєкт мусить бачити й старі `NULL`-рядки, інакше
 * вся історія до появи колонки зникла б саме з нього. Для читань за діапазоном
 * дати стоять у кожній гілці `OR` — інакше індекс не бачить межі.
 *
 * @module api-dev/src/services/events-tenant.test
 */

import { describe, expect, it } from "vitest";
import { tenantClause, tenantRangeClause } from "./events-tenant";

describe("фільтр журналу за проєктом", () => {
  it("без вибору не звужує нічого", () => {
    expect(tenantClause("e", null)).toEqual({ sql: "", values: [] });
  });

  it("головний проєкт включає рядки без tenant_id", () => {
    expect(tenantClause("e", { tenantId: 1, mainId: 1 })).toEqual({
      sql: "(e.tenant_id = ? OR e.tenant_id IS NULL)",
      values: [1],
    });
  });

  it("інший проєкт — лише свої рядки, без NULL", () => {
    expect(tenantClause("e", { tenantId: 7, mainId: 1 })).toEqual({
      sql: "e.tenant_id = ?",
      values: [7],
    });
  });
});

describe("фільтр журналу за проєктом і діапазоном", () => {
  const range = { from: "2026-10-01 00:00:00", to: "2026-10-02 00:00:00" };

  it("без вибору лишає тільки дати", () => {
    expect(tenantRangeClause("e", null, range)).toEqual({
      sql: "e.created_at BETWEEN ? AND ?",
      values: [range.from, range.to],
    });
  });

  it("головний тримає дати в кожній гілці — інакше індекс не бачить межі", () => {
    expect(tenantRangeClause("e", { tenantId: 1, mainId: 1 }, range)).toEqual({
      sql: "((e.tenant_id = ? AND e.created_at BETWEEN ? AND ?) OR (e.tenant_id IS NULL AND e.created_at BETWEEN ? AND ?))",
      values: [1, range.from, range.to, range.from, range.to],
    });
  });

  it("інший проєкт — рівність і дати", () => {
    expect(tenantRangeClause("e", { tenantId: 7, mainId: 1 }, range)).toEqual({
      sql: "(e.tenant_id = ? AND e.created_at BETWEEN ? AND ?)",
      values: [7, range.from, range.to],
    });
  });
});
