/**
 * Фільтр за проєктом: головний проєкт мусить бачити й старі `NULL`-рядки, інакше
 * вся історія до появи колонки зникла б саме з нього.
 *
 * @module api-dev/src/services/events-tenant.test
 */

import { describe, expect, it } from "vitest";
import { tenantClause } from "./events-tenant";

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
