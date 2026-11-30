/**
 * Вітання пари: **коли воно з'являється і коли ні**.
 *
 * Модуль ніколи не кидає — тому кожна гілка перевіряється окремо: відмова тут
 * не помилка, а відповідь «вітати нічого». Заглушка D1 відповідає на SQL, а не
 * на виклики, тож тест бачить саме ті запити, які робить сервіс.
 *
 * @module api-dev/src/services/messages/greeting.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "../../shared/types";
import {
  SYSTEM_SENDER_ID,
  greetingNotes,
  peerPublicLabel,
  type MessagePeer,
} from "@wwwuabot/shared/messages";
import { ensureGreeting } from "./greeting";

const ME = 111;
const PEER = 222;
const CONVERSATION_ID = 41;

interface Captured {
  sql: string;
  binds: unknown[];
}

interface Fixture {
  invited: boolean;
  conversationId: number | null;
  existingMessage: boolean;
  claimed: boolean;
  dbDown: boolean;
}

const PEER_ROW = {
  user_id: PEER,
  first_name: "Інший",
  last_name: null,
  username: null,
  platform_username: null,
  telegram_json: null,
};

const PEER_ENTITY: MessagePeer = {
  id: PEER,
  firstName: PEER_ROW.first_name,
  lastName: null,
  username: null,
  platformUsername: null,
  contactName: null,
  photoUrl: null,
};

interface Stub {
  env: Env;
  statements: Captured[];
  batches: Captured[][];
}

function makeDb(overrides: Partial<Fixture> = {}): Stub {
  const fixture: Fixture = {
    invited: true,
    conversationId: CONVERSATION_ID,
    existingMessage: false,
    claimed: true,
    dbDown: false,
    ...overrides,
  };
  const statements: Captured[] = [];
  const batches: Captured[][] = [];

  const guard = (sql: string) => {
    if (fixture.dbDown) throw new Error("D1 недоступна");
    if (!sql) throw new Error("порожній SQL");
  };

  const db = {
    prepare: (sql: string) => {
      const record: Captured = { sql, binds: [] };
      statements.push(record);
      const statement = {
        record,
        bind: (...args: unknown[]) => {
          record.binds = args;
          return statement;
        },
        first: async () => {
          guard(sql);
          if (/FROM contacts/.test(sql)) return fixture.invited ? { id: 1 } : null;
          if (/INSERT INTO conversations/.test(sql))
            return fixture.conversationId === null ? null : { id: fixture.conversationId };
          if (/FROM messages WHERE conversation_id/.test(sql))
            return fixture.existingMessage ? { id: 7 } : null;
          if (/FROM users WHERE user_id IN/.test(sql)) return PEER_ROW;
          return null;
        },
        all: async () => {
          guard(sql);
          if (/FROM users WHERE user_id IN/.test(sql)) return { results: [PEER_ROW] };
          return { results: [] };
        },
        run: async () => {
          guard(sql);
          if (/UPDATE conversations SET greeted_at/.test(sql))
            return { meta: { changes: fixture.claimed ? 1 : 0 } };
          return { meta: { changes: 1 } };
        },
      };
      return statement;
    },
    batch: async (list: { record: Captured }[]) => {
      batches.push(list.map((statement) => statement.record));
      return [];
    },
  };

  return { env: { DB: db } as unknown as Env, statements, batches };
}

const writesGreeting = (stub: Stub) =>
  stub.statements.filter((item) => /^INSERT INTO messages/.test(item.sql.trim()));

const claimedGreeting = (stub: Stub) =>
  stub.statements.filter((item) => /UPDATE conversations SET greeted_at/.test(item.sql));

const expectedBodies = () => greetingNotes(peerPublicLabel(PEER_ENTITY));

describe("вітання не з'являється", () => {
  it("людина прийшла не за лінком цього співрозмовника", async () => {
    const stub = makeDb({ invited: false });

    await ensureGreeting(stub.env, ME, PEER);

    expect(claimedGreeting(stub)).toHaveLength(0);
    expect(writesGreeting(stub)).toHaveLength(0);
    expect(stub.batches).toHaveLength(0);
  });

  it("розмови ще немає і створити її не вдалося", async () => {
    const stub = makeDb({ conversationId: null });

    await ensureGreeting(stub.env, ME, PEER);

    expect(claimedGreeting(stub)).toHaveLength(0);
    expect(stub.batches).toHaveLength(0);
  });

  it("у розмові вже є повідомлення — це не початок переписки", async () => {
    const stub = makeDb({ existingMessage: true });

    await ensureGreeting(stub.env, ME, PEER);

    expect(claimedGreeting(stub)).toHaveLength(0);
    expect(writesGreeting(stub)).toHaveLength(0);
  });

  it("ознаку вітання вже забрав інший запит", async () => {
    const stub = makeDb({ claimed: false });

    await ensureGreeting(stub.env, ME, PEER);

    expect(claimedGreeting(stub)).toHaveLength(1);
    expect(stub.batches).toHaveLength(0);
  });
});

describe("вітання лягає в розмову", () => {
  it("системним рядком від одного відправника, з ознакою вітання", async () => {
    const stub = makeDb();

    await ensureGreeting(stub.env, ME, PEER);

    const bodies = expectedBodies();
    expect(bodies.length).toBeGreaterThan(0);

    const [claim] = claimedGreeting(stub);
    expect(claim.binds[1]).toBe(CONVERSATION_ID);

    expect(stub.batches).toHaveLength(1);
    const inserted = stub.batches[0];
    expect(inserted).toHaveLength(bodies.length);
    inserted.forEach((item, index) => {
      expect(item.sql).toContain("is_system");
      expect(item.binds[0]).toBe(CONVERSATION_ID);
      expect(item.binds[1]).toBe(SYSTEM_SENDER_ID);
      expect(item.binds[2]).toBe(bodies[index]);
    });
  });
});

describe("збій бази", () => {
  it("не ламає читання розмови", async () => {
    const stub = makeDb({ dbDown: true });

    await expect(ensureGreeting(stub.env, ME, PEER)).resolves.toBeUndefined();
  });
});
