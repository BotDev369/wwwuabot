/**
 * Запрошення в спільноту: слот контакту з `tenant_id`, лінк із ключем і кодом,
 * кількість запрошених.
 *
 * @module api-dev/src/services/communities.invite.test
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../shared/types";

const identity = vi.hoisted(() => ({ botUsername: "wwwuabot" as string | null }));
vi.mock("../shared/bot-identity", () => ({
  readBotUsername: async () => identity.botUsername,
}));

const { createInvite } = await import("./communities.service");

interface Captured {
  sql: string;
  binds: unknown[];
}

function makeDb(options: { invited?: number } = {}) {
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
        first: async () => null,
        all: async () => ({
          results: /FROM contacts c/.test(sql)
            ? [{ tenant_id: 7, total: options.invited ?? 0 }]
            : [],
        }),
        run: async () => ({ meta: { changes: 1 } }),
      };
      return statement;
    },
  };
  return { env: { DB: db } as unknown as Env, statements };
}

beforeEach(() => {
  identity.botUsername = "wwwuabot";
});

describe("запрошення в спільноту", () => {
  it("складає лінк із ключем спільноти й новим кодом", async () => {
    const { env } = makeDb();

    const invite = await createInvite(env, { id: 7, key: "shop" }, 42);

    expect(invite?.deepLink).toMatch(
      /^https:\/\/t\.me\/wwwuabot\?start=p_shop_inv-[a-z0-9]{6,16}$/,
    );
    expect(invite?.code).toMatch(/^inv-[a-z0-9]{6,16}$/);
    expect(invite?.deepLink).toContain(`p_shop_${invite?.code}`);
  });

  it("слот пише власника й спільноту — інакше «запрошено» не порахувати", async () => {
    const { env, statements } = makeDb();

    await createInvite(env, { id: 7, key: "shop" }, 42);

    const insert = statements.find((item) => /INSERT INTO contacts/.test(item.sql));
    expect(insert).toBeDefined();
    expect(insert?.sql).toContain("tenant_id");
    // owner, code, tenant, дата створення, дата правки.
    expect(insert?.binds[0]).toBe(42);
    expect(insert?.binds[2]).toBe(7);
  });

  it("лічить лише тих, хто зайшов і став членом саме цієї спільноти", async () => {
    const { env, statements } = makeDb({ invited: 3 });

    const invite = await createInvite(env, { id: 7, key: "shop" }, 42);

    const count = statements.find((item) => /FROM contacts c/.test(item.sql));
    expect(count?.sql).toContain("JOIN tenant_members");
    expect(count?.sql).toContain("c.tenant_id IS NOT NULL");
    expect(invite?.invited).toBe(3);
  });

  it("без імені бота лінка немає — але слот не стає «тихим успіхом»", async () => {
    identity.botUsername = null;
    const { env } = makeDb();

    await expect(createInvite(env, { id: 7, key: "shop" }, 42)).resolves.toBeNull();
  });

  it("кожен виклик — новий код: один лінк закріплює одну людину", async () => {
    const { env } = makeDb();

    const first = await createInvite(env, { id: 7, key: "shop" }, 42);
    const second = await createInvite(env, { id: 7, key: "shop" }, 42);

    expect(first?.code).not.toBe(second?.code);
  });
});
