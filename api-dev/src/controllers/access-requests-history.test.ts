/**
 * Слід рішення незмінний: відмова (і схвалення) лишаються в базі та в панелі,
 * навіть коли людина попросила доступ ще раз і прохання знову в черзі.
 *
 * Пам'ять замінює D1: перевіряємо саме обіцянку продукту, а не список SQL.
 * @module api-dev/src/controllers/access-requests-history.test
 */

import { describe, expect, it, vi } from "vitest";
import type { Env } from "../shared/types";
import { rejectJoinRequest, approveJoinRequest } from "../services/tenant-entry.service";
import { requestProjectAccess } from "@wwwuabot/shared/access-requests/project";
import { handleAccessRequestsList } from "./access-requests-admin.controller";

const USER_ID = 555;
const TENANT_ID = 7;

interface RequestRow {
  id: number;
  user_id: number;
  tenant_id: number | null;
  text: string;
  status: string | null;
  decided_at: string | null;
  created_at: string;
}

interface DecisionRow {
  id: number;
  request_id: number;
  user_id: number;
  tenant_id: number | null;
  status: string;
  decided_at: string;
  decided_by: number | null;
}

/** Мінімальний D1 на масиві рядків: лише ті запити, які робить цей шлях. */
function memoryDb() {
  const requests: RequestRow[] = [];
  const decisions: DecisionRow[] = [];

  const latest = (requestId: number) =>
    [...decisions].filter((row) => row.request_id === requestId).sort((a, b) => b.id - a.id)[0] ??
    null;

  const db = {
    prepare: (sql: string) => {
      const q = sql.trim();
      const record: { binds: unknown[] } = { binds: [] };
      const statement = {
        bind: (...args: unknown[]) => {
          record.binds = args;
          return statement;
        },
        first: async () => {
          if (/^PRAGMA/i.test(q)) return null;
          if (q.includes("SELECT id, COALESCE(status")) {
            const [userId, tenantId] = record.binds;
            const row = requests.find(
              (item) => item.user_id === userId && item.tenant_id === tenantId,
            );
            return row ? { id: row.id, status: row.status ?? "pending" } : null;
          }
          if (q.startsWith("SELECT user_id, tenant_id FROM access_requests WHERE id")) {
            const row = requests.find((item) => item.id === record.binds[0]);
            return row ? { user_id: row.user_id, tenant_id: row.tenant_id } : null;
          }
          if (q.includes("SELECT id FROM access_requests WHERE id")) {
            const row = requests.find((item) => item.id === record.binds[0]);
            return row ? { id: row.id } : null;
          }
          if (q.includes("FROM tenants WHERE id")) {
            return { id: TENANT_ID, status: "active", name: "Комора" };
          }
          if (q.includes("WHERE access_requests.id = ?")) {
            const row = requests.find((item) => item.id === record.binds[0]);
            if (!row) return null;
            const last = latest(row.id);
            return {
              ...row,
              status: row.status ?? "pending",
              last_decision_status: last?.status ?? null,
              last_decision_at: last?.decided_at ?? null,
              last_decision_by: last?.decided_by ?? null,
              tenant_name: "Комора",
              first_name: "Тест",
              last_name: null,
              username: null,
              platform_username: null,
            };
          }
          return null;
        },
        all: async () => {
          if (/^PRAGMA/i.test(q)) return { results: [] };
          if (q.includes("LEFT JOIN users")) {
            return {
              results: requests
                .slice()
                .sort((a, b) => b.id - a.id)
                .map((row) => {
                  const last = latest(row.id);
                  return {
                    ...row,
                    status: row.status ?? "pending",
                    last_decision_status: last?.status ?? null,
                    last_decision_at: last?.decided_at ?? null,
                    last_decision_by: last?.decided_by ?? null,
                    tenant_name: "Комора",
                    first_name: "Тест",
                    last_name: null,
                    username: null,
                    platform_username: null,
                  };
                }),
            };
          }
          return { results: [] };
        },
        run: async () => {
          if (q.startsWith("UPDATE access_requests SET status = 'pending'")) {
            const row = requests.find((item) => item.id === record.binds[0]);
            if (!row) return { meta: { changes: 0 } };
            row.status = "pending";
            row.decided_at = null;
            return { meta: { changes: 1 } };
          }
          if (q.startsWith("UPDATE access_requests SET status = ?")) {
            const [status, decidedAt, id] = record.binds as [string, string, number];
            const row = requests.find((item) => item.id === id);
            if (!row || (row.status ?? "pending") !== "pending") return { meta: { changes: 0 } };
            row.status = status;
            row.decided_at = decidedAt;
            return { meta: { changes: 1 } };
          }
          if (q.startsWith("INSERT INTO access_request_decisions")) {
            const [status, decidedAt, decidedBy, requestId] = record.binds as [
              string,
              string,
              number | null,
              number,
            ];
            const row = requests.find((item) => item.id === requestId);
            if (!row) return { meta: { changes: 0 } };
            decisions.push({
              id: decisions.length + 1,
              request_id: row.id,
              user_id: row.user_id,
              tenant_id: row.tenant_id,
              status,
              decided_at: decidedAt,
              decided_by: decidedBy,
            });
            return { meta: { changes: 1 } };
          }
          if (q.startsWith("INSERT INTO access_requests")) {
            const [userId, tenantId] = record.binds as [number, number];
            requests.push({
              id: requests.length + 1,
              user_id: userId,
              tenant_id: tenantId,
              text: "",
              status: "pending",
              decided_at: null,
              created_at: "2026-11-30 10:00:00",
            });
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 1 } };
        },
      };
      return statement;
    },
  };

  return { db: db as unknown as D1Database, requests, decisions };
}

/** Прохання людини в проєкт, як його створює кнопка в чаті. */
async function seedRequest(db: D1Database): Promise<number> {
  await requestProjectAccess(db, USER_ID, TENANT_ID);
  return 1;
}

function env(db: D1Database): Env {
  return { DB: db, BOT_TOKEN: "test", ADMIN_TELEGRAM_ID: "777" } as unknown as Env;
}

function stubTelegram(): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true, result: { message_id: 9 } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    ),
  );
}

describe("історія рішень не перетирається", () => {
  it("відмова лишає рішення в базі, а повторне прохання не стирає його", async () => {
    const { db, requests, decisions } = memoryDb();
    const id = await seedRequest(db);
    stubTelegram();

    expect(await rejectJoinRequest(env(db), id)).toMatchObject({ ok: true });
    const rejectedAt = decisions[0].decided_at;
    expect(decisions).toHaveLength(1);
    expect(decisions[0]).toMatchObject({ status: "rejected", decided_by: 777 });
    expect(rejectedAt).toMatch(/^\d{4}-\d{2}-\d{2} /);

    // Людина натиснула кнопку ще раз: прохання знову в черзі…
    expect(await requestProjectAccess(db, USER_ID, TENANT_ID)).toEqual({ created: true, id });
    expect(requests[0]).toMatchObject({ status: "pending", decided_at: null });

    // …а відмова зі своїм часом лишилася незмінною.
    expect(decisions).toHaveLength(1);
    expect(decisions[0]).toMatchObject({ status: "rejected", decided_at: rejectedAt });
  });

  it("схвалення лишається так само, як і відмова", async () => {
    const { db, decisions } = memoryDb();
    const id = await seedRequest(db);
    stubTelegram();

    expect(await approveJoinRequest(env(db), id)).toMatchObject({ ok: true });
    const approvedAt = decisions[0].decided_at;
    await requestProjectAccess(db, USER_ID, TENANT_ID);

    expect(decisions).toHaveLength(1);
    expect(decisions[0]).toMatchObject({ status: "approved", decided_at: approvedAt });
  });

  it("друге рішення по тому самому проханню — `already_decided`, без другого сліду", async () => {
    const { db, decisions } = memoryDb();
    const id = await seedRequest(db);
    stubTelegram();

    await rejectJoinRequest(env(db), id);
    expect(await rejectJoinRequest(env(db), id)).toEqual({
      ok: false,
      reason: "already_decided",
    });
    expect(await approveJoinRequest(env(db), id)).toEqual({
      ok: false,
      reason: "already_decided",
    });
    expect(decisions).toHaveLength(1);
  });

  it("панель показує поточний стан і попереднє рішення з часом", async () => {
    const { db, decisions } = memoryDb();
    const id = await seedRequest(db);
    stubTelegram();
    await rejectJoinRequest(env(db), id);
    await requestProjectAccess(db, USER_ID, TENANT_ID);

    const response = await handleAccessRequestsList(
      new Request("https://api.example.com/api/admin/access-requests"),
      env(db),
    );
    const body = (await response.json()) as {
      items: {
        status: string;
        decided_at: string | null;
        last_decision: { status: string; decided_at: string; decided_by: number | null } | null;
      }[];
    };

    expect(body.items[0]).toMatchObject({ status: "pending", decided_at: null });
    expect(body.items[0].last_decision).toEqual({
      status: "rejected",
      decided_at: decisions[0].decided_at,
      decided_by: 777,
    });
  });
});
