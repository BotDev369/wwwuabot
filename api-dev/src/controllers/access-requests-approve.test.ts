/**
 * Підтвердження прохання з панелі: членство в тому проєкті, у який просилися,
 * і три різні прохання — про проєкт, про продукт, неіснуюче.
 *
 * @module api-dev/src/controllers/access-requests-approve.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "../shared/types";
import {
  handleAccessRequestApprove,
  handleAccessRequestDelete,
  handleAccessRequestReject,
} from "./access-requests-admin.controller";

const TENANT_ID = 7;
const USER_ID = 555;

interface Captured {
  sql: string;
  binds: unknown[];
}

interface Fixture {
  requestRow?: { user_id: number; tenant_id: number | null } | null;
  tenantRow?: { id: number; status: string } | null;
}

function makeDb(overrides: Fixture = {}) {
  const fixture: Fixture = {
    requestRow: { user_id: USER_ID, tenant_id: TENANT_ID },
    tenantRow: { id: TENANT_ID, status: "active" },
    ...overrides,
  };
  const statements: Captured[] = [];

  const db = {
    prepare: (sql: string) => {
      const record: Captured = { sql, binds: [] };
      statements.push(record);
      const statement = {
        bind: (...args: unknown[]) => {
          record.binds = args;
          return statement;
        },
        first: async () => {
          if (/PRAGMA/i.test(sql)) return null;
          if (/FROM access_requests WHERE id/.test(sql)) return fixture.requestRow;
          if (/FROM tenants WHERE id/.test(sql)) return fixture.tenantRow;
          return null;
        },
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 1 } }),
      };
      return statement;
    },
  };

  return { env: { DB: db } as unknown as Env, statements };
}

function approve(body: unknown): Request {
  return new Request("https://api.example.com/api/admin/access-requests/approve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const membershipInserts = (statements: Captured[]) =>
  statements.filter((item) => /^INSERT (OR IGNORE )?INTO tenant_members/.test(item.sql.trim()));

/** Бот має знати проєкт людини (D28); при відхиленні цього рядка немає. */
const tenantRemembers = (statements: Captured[]) =>
  statements.filter((item) => /INTO users \(user_id, tenant_id/.test(item.sql));

describe("підтвердження прохання", () => {
  it("додає людину в проєкт прохання, а не «у продукт»", async () => {
    const { env, statements } = makeDb();

    const response = await handleAccessRequestApprove(approve({ id: 3 }), env);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      id: 3,
      tenant_id: TENANT_ID,
      user_id: USER_ID,
    });
    expect(membershipInserts(statements)).toHaveLength(1);
    expect(membershipInserts(statements)[0].binds).toEqual([TENANT_ID, USER_ID]);
    expect(statements.some((item) => /^DELETE FROM access_requests/.test(item.sql.trim()))).toBe(
      true,
    );
    // Схвалене прохання переносить людину в проєкт і в боті: чат і Mini App
    // бачать одне й те саме.
    expect(tenantRemembers(statements)[0].binds).toEqual([USER_ID, TENANT_ID]);
  });

  it("відхилення — це видалення прохання: ні членства, ні проєкту в боті", async () => {
    const { env, statements } = makeDb();

    const response = await handleAccessRequestDelete(
      new Request("https://api.example.com/api/admin/access-requests?id=3", { method: "DELETE" }),
      env,
    );

    expect(response.status).toBe(200);
    expect(membershipInserts(statements)).toHaveLength(0);
    expect(tenantRemembers(statements)).toHaveLength(0);
  });

  it("прохання про продукт не створює членства", async () => {
    const { env, statements } = makeDb({
      requestRow: { user_id: USER_ID, tenant_id: null },
    });

    const response = await handleAccessRequestApprove(approve({ id: 3 }), env);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ ok: false, error: "not_a_project_request" });
    expect(membershipInserts(statements)).toHaveLength(0);
  });

  it("неіснуюче прохання — 404", async () => {
    const { env } = makeDb({ requestRow: null });

    const response = await handleAccessRequestApprove(approve({ id: 99 }), env);

    expect(response.status).toBe(404);
  });

  it("вимкнений проєкт — 409, а не мовчазний успіх", async () => {
    const { env, statements } = makeDb({ tenantRow: { id: TENANT_ID, status: "archived" } });

    const response = await handleAccessRequestApprove(approve({ id: 3 }), env);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ ok: false, error: "tenant_inactive" });
    expect(membershipInserts(statements)).toHaveLength(0);
  });

  it("відмова: прибирає прохання й повідомляє (без токена — `notified: false`)", async () => {
    const { env, statements } = makeDb();

    const response = await handleAccessRequestReject(approve({ id: 3 }), env);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      id: 3,
      tenant_id: TENANT_ID,
      user_id: USER_ID,
      notified: false,
    });
    expect(
      statements.filter((item) => /^DELETE FROM access_requests/.test(item.sql.trim())),
    ).toHaveLength(1);
    expect(membershipInserts(statements)).toHaveLength(0);
  });

  it("відмова на прохання про продукт — 400, без повідомлення й без членства", async () => {
    const { env, statements } = makeDb({ requestRow: { user_id: USER_ID, tenant_id: null } });

    const response = await handleAccessRequestReject(approve({ id: 3 }), env);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ ok: false, error: "not_a_project_request" });
    expect(membershipInserts(statements)).toHaveLength(0);
  });

  it("без номера прохання — 400", async () => {
    const { env } = makeDb();

    const response = await handleAccessRequestApprove(approve({}), env);

    expect(response.status).toBe(400);
  });
});
