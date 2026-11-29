/**
 * Ціна гейта фіч у читаннях D1 на гарячому шляху: теплий запит питає проєкт і
 * перемикач по разу, а контролер уже не резолвить проєкт удруге.
 *
 * @module api-dev/src/shared/features.reads.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "./types";
import { enforceFeatureAccess } from "./features";
import { resolveTenant } from "./tenant";

const MAIN = { id: 1, key: "main", name: "Свої", status: "active" };
const COLUMNS = ["tenant_id", "feature_key", "enabled", "updated_at"];

/** D1, який рахує кожне читання (`first`/`all`) після прогріву інстансу. */
function makeEnv() {
  const reads: string[] = [];
  let sql = "";
  const statement = {
    bind() {
      return statement;
    },
    first: async () => {
      reads.push(sql);
      if (/SELECT id FROM tenants/.test(sql)) return MAIN;
      if (/FROM tenants WHERE id/.test(sql) || /FROM tenants WHERE key/.test(sql)) return MAIN;
      return null;
    },
    all: async () => {
      reads.push(sql);
      return { results: /PRAGMA/i.test(sql) ? COLUMNS.map((name) => ({ name })) : [] };
    },
    run: async () => ({ meta: { changes: 1 } }),
  };
  const db = {
    prepare(query: string) {
      sql = query;
      return statement;
    },
  };
  return { env: { DB: db } as unknown as Env, reads };
}

const request = (): Request => new Request("https://api.test/api/user/shop");

describe("читання D1 на шляху фічі", () => {
  it("теплий запит: тенант і перемикач — по одному читанню", async () => {
    const { env, reads } = makeEnv();
    // Прогрів інстансу: схема й головний проєкт питаються один раз на воркер.
    await enforceFeatureAccess(request(), env, "/api/user/shop");
    reads.length = 0;

    const req = request();
    const gate = await enforceFeatureAccess(req, env, "/api/user/shop");
    await resolveTenant(req, env);

    expect(gate).toBeNull();
    expect(reads.filter((sql) => /FROM tenants/.test(sql))).toHaveLength(1);
    expect(reads.filter((sql) => /FROM tenant_features/.test(sql))).toHaveLength(1);
    expect(reads).toHaveLength(2);
  });

  it("повторний резолвер того самого запиту не читає нічого", async () => {
    const { env, reads } = makeEnv();
    const req = request();

    await resolveTenant(req, env);
    reads.length = 0;
    await resolveTenant(req, env);

    expect(reads).toHaveLength(0);
  });
});
