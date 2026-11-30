/**
 * Прохання вступити в проєкт із чату: екран, створення прохання, повтор без
 * дубля, схвалене прохання відкриває проєкт.
 *
 * @module bot-dev/src/modules/access/tenant-request.test
 */

import { describe, expect, it } from "vitest";
import type { AppContext } from "../../shared/types/env";
import { TENANT_REQUEST } from "../../shared/config/texts";
import { handleTenantRequestCallback, showTenantRequest } from "./tenant-request";

const USER_ID = 555;
const TENANT_ID = 7;

interface Fixture {
  member?: boolean;
  status?: string;
  existingRequest?: boolean;
}

interface Captured {
  sql: string;
  binds: unknown[];
}

function makeCtx(overrides: Fixture = {}) {
  const fixture: Fixture = {
    member: false,
    status: "active",
    existingRequest: false,
    ...overrides,
  };
  const statements: Captured[] = [];
  const sent: { text: string; buttons: string[] }[] = [];
  const edited: string[] = [];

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
          if (/FROM tenants WHERE id/.test(sql))
            return { id: TENANT_ID, key: "shop", name: "Магазин", status: fixture.status };
          if (/FROM tenant_members/.test(sql)) return fixture.member ? { present: 1 } : null;
          if (/FROM access_requests WHERE user_id/.test(sql))
            return fixture.existingRequest ? { id: 3 } : null;
          return null;
        },
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 1 } }),
      };
      return statement;
    },
  };

  const api = {
    sendMessage: async (
      _chatId: number,
      text: string,
      extra?: { reply_markup?: { inline_keyboard?: { text: string; callback_data: string }[][] } },
    ) => {
      sent.push({
        text,
        buttons: (extra?.reply_markup?.inline_keyboard ?? []).flat().map((b) => b.callback_data),
      });
      return { message_id: 99 };
    },
    editMessageText: async (_chatId: number, _id: number, text: string) => {
      edited.push(text);
      return true;
    },
    answerCallbackQuery: async () => true,
    deleteMessages: async () => true,
  };

  const ctx = {
    api,
    chat: { id: 42 },
    from: { id: USER_ID },
    env: { DB: db },
    user: { user_id: USER_ID, message_id: 10, tenant_id: null },
    callbackQuery: { id: "cb-1", data: `tjoin:${TENANT_ID}`, message: { message_id: 10 } },
  } as unknown as AppContext;

  return { ctx, statements, sent, edited };
}

const requestInserts = (statements: Captured[]) =>
  statements.filter((item) => /^INSERT INTO access_requests/.test(item.sql.trim()));

const tenantRemembers = (statements: Captured[]) =>
  statements.filter((item) => /INTO users \(user_id, tenant_id/.test(item.sql));

describe("екран прохання", () => {
  it("каже назву проєкту й дає кнопку з id проєкту", async () => {
    const { ctx, sent } = makeCtx();

    expect(await showTenantRequest(ctx, { id: TENANT_ID, key: "shop", name: "Магазин" })).toBe(
      true,
    );
    expect(sent[0].text).toContain("Магазин");
    expect(sent[0].buttons).toEqual([`tjoin:${TENANT_ID}`]);
  });
});

describe("кнопка «Запросити доступ»", () => {
  it("створює одне прохання в проєкті й каже, що надіслано", async () => {
    const { ctx, statements, edited } = makeCtx();

    expect(await handleTenantRequestCallback(ctx)).toBe("shown");
    expect(requestInserts(statements)).toHaveLength(1);
    expect(requestInserts(statements)[0].binds).toEqual([USER_ID, TENANT_ID]);
    expect(edited).toContain(TENANT_REQUEST.created);
    // Прохання — ще не членство: бот не перекидає людину в проєкт.
    expect(tenantRemembers(statements)).toHaveLength(0);
  });

  it("повторне натискання не плодить дублів і каже «вже очікує»", async () => {
    const { ctx, statements, edited } = makeCtx({ existingRequest: true });

    expect(await handleTenantRequestCallback(ctx)).toBe("shown");
    expect(requestInserts(statements)).toHaveLength(0);
    expect(edited).toContain(TENANT_REQUEST.pending);
  });

  it("схвалене прохання відкриває проєкт і запам'ятовує його в боті", async () => {
    const { ctx, statements } = makeCtx({ member: true });

    expect(await handleTenantRequestCallback(ctx)).toBe("open-project");
    expect(requestInserts(statements)).toHaveLength(0);
    expect(tenantRemembers(statements)[0].binds).toEqual([USER_ID, TENANT_ID]);
    expect(ctx.user?.tenant_id).toBe(TENANT_ID);
  });

  it("вимкнений проєкт каже про це й нічого не пише", async () => {
    const { ctx, statements, edited } = makeCtx({ status: "archived" });

    expect(await handleTenantRequestCallback(ctx)).toBe("shown");
    expect(edited).toContain(TENANT_REQUEST.gone);
    expect(requestInserts(statements)).toHaveLength(0);
  });
});
