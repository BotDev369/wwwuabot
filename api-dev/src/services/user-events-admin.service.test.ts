/**
 * Вибір людей для прибирання: список з журналу, пошук — серед людей, а не
 * серед подій. Перевіряється форма запиту: від неї залежить, чи йде SQLite по
 * індексу, чи проходить увесь журнал (заміряно: 973 → 33 мс на головному).
 *
 * @module api-dev/src/services/user-events-admin.service.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "../shared/types";
import { readEventUsers } from "./user-events-admin.service";

interface Call {
  sql: string;
  values: unknown[];
}

/** Мінімальна D1: `ensureTables` бачить порожню схему й створює її сама. */
function database(rows: unknown[]) {
  const calls: Call[] = [];
  const db = {
    prepare(sql: string) {
      const call: Call = { sql, values: [] };
      calls.push(call);
      const statement = {
        bind: (...values: unknown[]) => {
          call.values = values;
          return statement;
        },
        all: async () => (sql.startsWith("PRAGMA") ? { results: [] } : { results: rows }),
        first: async () => null,
        run: async () => ({ meta: { changes: 0 } }),
      };
      return statement;
    },
  };
  return { env: { DB: db } as unknown as Env, calls };
}

/** Запит вибору людей — не `ensureTables`, не `PRAGMA`. */
const pick = (calls: Call[]) => calls.find((call) => call.sql.includes("COUNT(*) AS count, MAX("));

const ROW = {
  user_id: 501,
  count: 4,
  last_at: "2026-10-01 12:00:00",
  first_name: "Сергій",
  last_name: null,
  username: "diskant",
};

describe("вибір людей для прибирання", () => {
  it("спершу згортка по подіях, імена — лише для межі списку", async () => {
    const db = database([ROW]);

    const users = await readEventUsers(db.env, "  ", 50, null);

    expect(users).toEqual([
      {
        userId: 501,
        firstName: "Сергій",
        lastName: null,
        username: "diskant",
        count: 4,
        lastAt: "2026-10-01 12:00:00",
      },
    ]);
    const select = pick(db.calls);
    expect(select?.values).toEqual([50]);
    expect(select?.sql).toContain("FROM user_events");
    expect(select?.sql).not.toContain("UNION ALL");
    expect(select?.sql).not.toContain("CAST(e.user_id AS TEXT)");
  });

  it("головний проєкт зливає свої рядки й NULL двома гілками", async () => {
    const db = database([]);

    await readEventUsers(db.env, "", 50, { tenantId: 1, mainId: 1 });

    const select = pick(db.calls);
    expect(select?.values).toEqual([1, 50]);
    expect(select?.sql).toContain("UNION ALL");
    expect(select?.sql).toContain("tenant_id IS NULL");
  });

  it("інший проєкт — рівність без NULL", async () => {
    const db = database([]);

    await readEventUsers(db.env, "", 50, { tenantId: 7, mainId: 1 });

    const select = pick(db.calls);
    expect(select?.values).toEqual([7, 50]);
    expect(select?.sql).toContain("WHERE tenant_id = ?");
    expect(select?.sql).not.toContain("IS NULL");
  });

  it("пошук текстом іде через людей, а не через увесь журнал", async () => {
    const db = database([]);

    await readEventUsers(db.env, "  сергій ", 50, { tenantId: 7, mainId: 1 });

    const select = pick(db.calls);
    expect(select?.values).toEqual([7, "%сергій%", "%сергій%", "%сергій%", 50]);
    expect(select?.sql).toContain("user_id IN (SELECT user_id FROM users");
    expect(select?.sql).not.toContain("CAST(e.user_id AS TEXT)");
  });

  it("пошук номером лишається на журналі: людини може вже не бути", async () => {
    const db = database([]);

    await readEventUsers(db.env, " 501 ", 50, null);

    const select = pick(db.calls);
    expect(select?.values).toEqual(["%501%", "%501%", "%501%", "%501%", 50]);
    expect(select?.sql).toContain("CAST(e.user_id AS TEXT) LIKE ?");
  });

  it("лічба людини — в межах періоду прибирання, а не за весь час", async () => {
    const db = database([]);
    const range = { from: "2026-10-01 00:00:00", to: "2026-10-01 23:59:59" };

    await readEventUsers(db.env, "", 50, { tenantId: 7, mainId: 1 }, range);

    const select = pick(db.calls);
    expect(select?.values).toEqual([7, range.from, range.to, 50]);
    expect(select?.sql).toContain("created_at BETWEEN ? AND ?");
  });

  it("числовий пошук теж тримається періоду", async () => {
    const db = database([]);
    const range = { from: "2026-10-01 00:00:00", to: "2026-10-01 23:59:59" };

    await readEventUsers(db.env, "501", 50, null, range);

    const select = pick(db.calls);
    expect(select?.sql).toContain("e.created_at BETWEEN ? AND ?");
    expect(select?.values).toEqual(["%501%", "%501%", "%501%", "%501%", range.from, range.to, 50]);
  });

  it("без періоду — уся історія людини", async () => {
    const db = database([]);

    await readEventUsers(db.env, "", 50, null);

    expect(pick(db.calls)?.sql).not.toContain("BETWEEN");
  });
});
