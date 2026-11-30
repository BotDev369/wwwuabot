/**
 * Вступ у проєкт: `open` створює членство, `request` — лише прохання;
 * підтвердження додає людину саме в той проєкт, у який просилися.
 *
 * @module api-dev/src/services/tenant-entry.service.test
 */

import { describe, expect, it, vi } from "vitest";
import type { Env } from "../shared/types";
import { approveJoinRequest, joinTenant, rejectJoinRequest } from "./tenant-entry.service";

const TENANT_ID = 7;
const USER_ID = 555;

interface Captured {
  sql: string;
  binds: unknown[];
}

interface Fixture {
  member?: boolean;
  existingRequest?: boolean;
  requestRow?: { user_id: number; tenant_id: number | null } | null;
  tenantRow?: { id: number; status: string; name?: string } | null;
}

function makeDb(overrides: Fixture = {}) {
  const fixture: Fixture = {
    member: false,
    existingRequest: false,
    requestRow: { user_id: USER_ID, tenant_id: TENANT_ID },
    tenantRow: { id: TENANT_ID, status: "active", name: "Комора" },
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
          if (/FROM tenant_members WHERE tenant_id/.test(sql))
            return fixture.member ? { present: 1 } : null;
          if (/FROM access_requests WHERE user_id/.test(sql))
            return fixture.existingRequest ? { id: 3 } : null;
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

  return { db: db as unknown as D1Database, statements };
}

const membershipInserts = (statements: Captured[]) =>
  statements.filter((item) => /^INSERT (OR IGNORE )?INTO tenant_members/.test(item.sql.trim()));

const requestInserts = (statements: Captured[]) =>
  statements.filter((item) => /^INSERT INTO access_requests/.test(item.sql.trim()));

/** Бот має знати проєкт людини (D28): інакше чат лишається в головному. */
const tenantRemembers = (statements: Captured[]) =>
  statements.filter((item) => /INTO users \(user_id, tenant_id/.test(item.sql));

describe("режим open", () => {
  it("створює членство одразу", async () => {
    const { db, statements } = makeDb();

    const outcome = await joinTenant(db, TENANT_ID, USER_ID, "open");

    expect(outcome).toEqual({ status: "member", created: true });
    expect(membershipInserts(statements)).toHaveLength(1);
    expect(membershipInserts(statements)[0].binds).toEqual([TENANT_ID, USER_ID]);
    expect(requestInserts(statements)).toHaveLength(0);
    expect(tenantRemembers(statements)[0].binds).toEqual([USER_ID, TENANT_ID]);
  });

  it("наявний член: членство й роль не чіпає, але бот запам'ятовує проєкт", async () => {
    const { db, statements } = makeDb({ member: true });

    const outcome = await joinTenant(db, TENANT_ID, USER_ID, "open");

    expect(outcome).toEqual({ status: "member", created: false });
    expect(membershipInserts(statements)).toHaveLength(0);
    expect(tenantRemembers(statements)).toHaveLength(1);
  });
});

describe("режим request", () => {
  it("членства не створює — лягає прохання з проєктом", async () => {
    const { db, statements } = makeDb();

    const outcome = await joinTenant(db, TENANT_ID, USER_ID, "request");

    expect(outcome).toEqual({ status: "requested", created: true });
    expect(membershipInserts(statements)).toHaveLength(0);
    expect(requestInserts(statements)).toHaveLength(1);
    expect(requestInserts(statements)[0].binds).toEqual([USER_ID, TENANT_ID]);
    // Прохання — ще не членство: бот не мусить перекидати людину в проєкт.
    expect(tenantRemembers(statements)).toHaveLength(0);
  });

  it("повторне прохання не плодить рядків", async () => {
    const { db, statements } = makeDb({ existingRequest: true });

    const outcome = await joinTenant(db, TENANT_ID, USER_ID, "request");

    expect(outcome).toEqual({ status: "requested", created: false });
    expect(requestInserts(statements)).toHaveLength(0);
  });

  it("член проєкту дістає «вже в проєкті», а не прохання", async () => {
    const { db, statements } = makeDb({ member: true });

    const outcome = await joinTenant(db, TENANT_ID, USER_ID, "request");

    expect(outcome).toEqual({ status: "member", created: false });
    expect(requestInserts(statements)).toHaveLength(0);
  });
});

describe("підтвердження прохання", () => {
  it("членство — у проєкті прохання, і прохання зникає рівно раз", async () => {
    const { db, statements } = makeDb();
    stubTelegram();

    const outcome = await approveJoinRequest({ DB: db, BOT_TOKEN: "test" } as unknown as Env, 3);

    // Лист перевіряють окремі тести: тут — рівно один захід кожного ефекту.
    expect(outcome).toMatchObject({ ok: true, tenantId: TENANT_ID, userId: USER_ID });
    expect(membershipInserts(statements)).toHaveLength(1);
    expect(membershipInserts(statements)[0].binds).toEqual([TENANT_ID, USER_ID]);
    expect(tenantRemembers(statements)).toHaveLength(1);
    const deleted = statements.filter((item) =>
      /^DELETE FROM access_requests/.test(item.sql.trim()),
    );
    expect(deleted).toHaveLength(1);
    expect(deleted[0].binds).toEqual([3]);
  });

  it("пише людині в чат назву проєкту", async () => {
    const { db } = makeDb();
    const calls = stubTelegram();

    await approveJoinRequest({ DB: db, BOT_TOKEN: "test" } as unknown as Env, 3);

    expect(calls[0].url).toContain("/sendMessage");
    expect(calls[0].body.chat_id).toBe(USER_ID);
    expect(String(calls[0].body.text)).toContain("Комора");
  });

  it("збій Telegram не скасовує доступ — лише `notified: false`", async () => {
    const { db, statements } = makeDb();
    stubTelegram(false);

    const outcome = await approveJoinRequest({ DB: db, BOT_TOKEN: "test" } as unknown as Env, 3);

    expect(outcome).toMatchObject({ ok: true, notified: false });
    // Доступ видано до листа: і членство, і прибирання прохання — на місці.
    expect(membershipInserts(statements)).toHaveLength(1);
    expect(
      statements.filter((item) => /^DELETE FROM access_requests/.test(item.sql.trim())),
    ).toHaveLength(1);
  });

  it("прохання про продукт не дає членства", async () => {
    const { db, statements } = makeDb({ requestRow: { user_id: USER_ID, tenant_id: null } });

    const outcome = await approveJoinRequest({ DB: db } as unknown as Env, 3);

    expect(outcome).toEqual({ ok: false, reason: "not_a_project_request" });
    expect(membershipInserts(statements)).toHaveLength(0);
  });

  it("неіснуюче прохання — відмова, а не виняток", async () => {
    const { db } = makeDb({ requestRow: null });

    expect(await approveJoinRequest({ DB: db } as unknown as Env, 99)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("вимкнений проєкт не приймає членів", async () => {
    const { db, statements } = makeDb({ tenantRow: { id: TENANT_ID, status: "archived" } });

    const outcome = await approveJoinRequest({ DB: db } as unknown as Env, 3);

    expect(outcome).toEqual({ ok: false, reason: "tenant_inactive" });
    expect(membershipInserts(statements)).toHaveLength(0);
  });
});

/** Telegram у тесті: без мережі, але з видимим тілом запиту. */
function stubTelegram(ok = true) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown> });
    return new Response(
      JSON.stringify(ok ? { ok: true, result: { message_id: 9 } } : { ok: false }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return calls;
}

describe("відмова прохання", () => {
  it("прибирає прохання й пише людині в чат назву проєкту", async () => {
    const { db, statements } = makeDb();
    const calls = stubTelegram();

    const outcome = await rejectJoinRequest({ DB: db, BOT_TOKEN: "test" } as unknown as Env, 3);

    expect(outcome).toEqual({ ok: true, tenantId: TENANT_ID, userId: USER_ID, notified: true });
    expect(
      statements.filter((item) => /^DELETE FROM access_requests/.test(item.sql.trim())),
    ).toHaveLength(1);
    // Відмова — не членство: ні рядка в `tenant_members`, ні проєкту в боті.
    expect(membershipInserts(statements)).toHaveLength(0);
    expect(tenantRemembers(statements)).toHaveLength(0);
    expect(calls[0].url).toContain("/sendMessage");
    expect(calls[0].body.chat_id).toBe(USER_ID);
    expect(String(calls[0].body.text)).toContain("Комора");
  });

  it("збій Telegram не скасовує відмову — лише `notified: false`", async () => {
    const { db } = makeDb();
    stubTelegram(false);

    const outcome = await rejectJoinRequest({ DB: db, BOT_TOKEN: "test" } as unknown as Env, 3);

    expect(outcome).toMatchObject({ ok: true, notified: false });
  });

  it("прохання про продукт і неіснуюче не відхиляються", async () => {
    const product = makeDb({ requestRow: { user_id: USER_ID, tenant_id: null } });
    const missing = makeDb({ requestRow: null });

    expect(await rejectJoinRequest({ DB: product.db } as unknown as Env, 3)).toEqual({
      ok: false,
      reason: "not_a_project_request",
    });
    expect(await rejectJoinRequest({ DB: missing.db } as unknown as Env, 9)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});
