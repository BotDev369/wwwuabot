import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../shared/types";
import {
  handleEventCleanup,
  handleEventList,
  handleEventPlaces,
  handleEventProjects,
  handleEventSummary,
} from "./events.controller";
import { recordPlatformAction, recordPlatformView } from "../services/user-events.service";
import { readEventSummary, readEvents } from "../services/user-events-admin.service";

const mocks = vi.hoisted(() => ({ identity: vi.fn() }));
vi.mock("../shared/identity", () => ({ tryResolveUserId: mocks.identity }));

interface FakeRows {
  total?: number;
  surfaces?: unknown[];
  users?: unknown[];
  /** Рядки вікна для зведення: одна подія = один рядок. */
  summaryRows?: unknown[];
  events?: unknown[];
}

function database(data: FakeRows = {}) {
  const calls: { sql: string; values: unknown[] }[] = [];
  const db = {
    prepare(sql: string) {
      const call = { sql, values: [] as unknown[] };
      calls.push(call);
      const statement = {
        bind(...values: unknown[]) {
          call.values = values;
          return statement;
        },
        // `first` — і зведення, і головний проєкт: обидва питають один рядок.
        first: async () => ({ id: 1, key: "main", name: "Головний", total: data.total ?? 0 }),
        all: async () => {
          if (sql.startsWith("PRAGMA")) return { results: [] };
          if (sql.includes("GROUP BY surface")) return { results: data.surfaces ?? [] };
          if (sql.includes("GROUP BY e.user_id")) return { results: data.users ?? [] };
          // Зведення читає вікно без `ORDER BY`; список — з ним.
          if (sql.includes("FROM user_events e") && !sql.includes("ORDER BY")) {
            return { results: data.summaryRows ?? [] };
          }
          return { results: data.events ?? [] };
        },
        run: async () => ({ meta: { changes: 1 } }),
      };
      return statement;
    },
  };
  return { calls, env: { DB: db } as unknown as Env };
}

const RANGE = "from=2026-10-01T00:00:00Z&to=2026-10-02T00:00:00Z";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.identity.mockResolvedValue(777);
});

describe("журнал дій платформи", () => {
  it("зміна стану пише метод і шлях", async () => {
    const db = database();
    await recordPlatformAction(
      new Request("https://example.com/api/user/trackers?day=2026-10-24", { method: "POST" }),
      db.env,
      200,
    );

    const insert = db.calls.find((call) => call.sql.startsWith("INSERT INTO user_events"));
    // Query не пишеться: поведінку описує дія, а не те, що людина шукала.
    expect(insert?.values.slice(0, 7)).toEqual([
      777,
      "platform",
      "request",
      "POST /api/user/trackers",
      null,
      "platform.trackers.trackers.create",
      "ok",
    ]);
  });

  it("читання не пише нічого — це система, а не людина", async () => {
    const db = database();
    // Екран «Трекери» тягне три списки: жоден не стає подією.
    for (const path of [
      "/api/user/trackers",
      "/api/user/trackers/templates",
      "/api/user/trackers/public",
      "/api/messages/badge",
    ]) {
      await recordPlatformAction(new Request(`https://example.com${path}`), db.env, 200);
    }

    expect(db.calls.some((call) => call.sql.startsWith("INSERT"))).toBe(false);
    expect(mocks.identity).not.toHaveBeenCalled();
  });

  it("відкрита сторінка — окрема подія з назвою з шапки", async () => {
    const db = database();
    const at = Date.UTC(2026, 9, 24, 12, 17, 25);

    await recordPlatformView(db.env, 777, "trackers", "Трекери", at);

    const insert = db.calls.find((call) => call.sql.startsWith("INSERT INTO user_events"));
    // Подробиць немає: назва екрана вже каже, що відкрили, а «сторінка» поруч
    // була б другим словом про те саме.
    expect(insert?.values.slice(0, 6)).toEqual([
      777,
      "platform",
      "view",
      "Трекери",
      null,
      "platform.trackers",
    ]);
    // Без підписаного ключа проєкту рядок — головний (`NULL`).
    expect(insert?.values[7]).toBeNull();
    expect(insert?.values[8]).toBe("2026-10-24 12:17:25.000");
  });

  it("час події береться з моменту запиту й пише мілісекунди", async () => {
    const db = database();
    const at = Date.UTC(2026, 8, 22, 22, 13, 20, 123);

    await recordPlatformAction(
      new Request("https://example.com/api/favorites", { method: "POST" }),
      db.env,
      200,
      at,
    );

    const insert = db.calls.find((call) => call.sql.startsWith("INSERT INTO user_events"));
    // Секунди — занадто груба сітка: два дотики в одну секунду мінялися б місцями.
    expect(insert?.values[8]).toBe("2026-09-22 22:13:20.123");
  });

  it("⛔ адмінка, бот і портал у журнал людей не потрапляють", async () => {
    const db = database();
    await recordPlatformAction(
      new Request("https://example.com/api/admin/users/update", { method: "POST" }),
      db.env,
      200,
    );

    expect(mocks.identity).not.toHaveBeenCalled();
    expect(db.calls.some((call) => call.sql.startsWith("INSERT"))).toBe(false);
  });

  it("без підписаної людини запису немає", async () => {
    mocks.identity.mockResolvedValue(null);
    const db = database();
    await recordPlatformAction(
      new Request("https://example.com/api/favorites", { method: "POST" }),
      db.env,
      200,
    );

    expect(db.calls.some((call) => call.sql.startsWith("INSERT"))).toBe(false);
  });

  it("подія несе проєкт, у якому її зробили", async () => {
    const db = database();

    await recordPlatformView(db.env, 777, "trackers", "Трекери", Date.now(), 12);

    const insert = db.calls.find((call) => call.sql.startsWith("INSERT INTO user_events"));
    expect(insert?.values[7]).toBe(12);
  });

  it("помилка запису не валить запит людини", async () => {
    const env = {
      DB: {
        prepare() {
          throw new Error("D1 недоступна");
        },
      },
    } as unknown as Env;

    await expect(
      recordPlatformAction(
        new Request("https://example.com/api/favorites", { method: "DELETE" }),
        env,
        200,
      ),
    ).resolves.toBeUndefined();
  });

  it("невдала відповідь лишається подією зі статусом error", async () => {
    const db = database();
    await recordPlatformAction(
      new Request("https://example.com/api/favorites", { method: "POST" }),
      db.env,
      500,
    );

    const insert = db.calls.find((call) => call.sql.startsWith("INSERT INTO user_events"));
    expect(insert?.values[6]).toBe("error");
  });
});

describe("читання журналу", () => {
  const range = { from: "2026-10-01 00:00:00", to: "2026-10-02 00:00:00" };

  it("зведення рахується одним проходом, імена — з рядка users", async () => {
    const person = {
      first_name: "Сергій",
      last_name: "Дискант",
      username: "DiskantSergiy",
    };
    const db = database({
      summaryRows: [
        { user_id: 7, surface: "bot", created_at: "2026-10-01 09:00:00", ...person },
        { user_id: 7, surface: "bot", created_at: "2026-10-01 10:00:00", ...person },
        { user_id: 7, surface: "platform", created_at: "2026-10-01 12:00:00", ...person },
        {
          user_id: 9,
          surface: "platform",
          created_at: "2026-10-01 11:00:00",
          first_name: null,
          last_name: null,
          username: null,
        },
      ],
    });

    const summary = await readEventSummary(db.env, range);

    expect(summary).toEqual({
      ...range,
      total: 4,
      bySurface: { bot: 2, platform: 2 },
      usersTotal: 2,
      users: [
        {
          userId: 7,
          firstName: "Сергій",
          lastName: "Дискант",
          username: "DiskantSergiy",
          count: 3,
          lastAt: "2026-10-01 12:00:00",
        },
        {
          userId: 9,
          firstName: null,
          lastName: null,
          username: null,
          count: 1,
          lastAt: "2026-10-01 11:00:00",
        },
      ],
    });

    // Один запит на зведення: раніше тут були `COUNT`, `GROUP BY surface` і `GROUP BY user_id`.
    const windowCalls = db.calls.filter(
      (call) => call.sql.includes("FROM user_events e") && !call.sql.includes("ORDER BY"),
    );
    expect(windowCalls).toHaveLength(1);
    expect(windowCalls[0]?.sql).toContain("LEFT JOIN users");
    expect(db.calls.some((call) => call.sql.includes("GROUP BY"))).toBe(false);
  });

  it("список однієї людини звужений у SQL, а не в памʼяті", async () => {
    const db = database({
      events: [
        {
          id: 1,
          user_id: 7,
          surface: "bot",
          kind: "command",
          action: "/start",
          details: null,
          status: "ok",
          created_at: "2026-10-01 12:00:00",
          first_name: "Сергій",
          last_name: null,
          username: null,
        },
      ],
    });

    const list = await readEvents(db.env, range, { userId: 7, limit: 100, offset: 0 });

    const select = db.calls.find(
      (call) => call.sql.includes("FROM user_events e") && call.sql.includes("ORDER BY"),
    );
    expect(select?.sql).toContain("e.user_id = ?");
    // Порядок — за часом дії, а не за номером запису: записи йдуть у `waitUntil`.
    expect(select?.sql).toContain("ORDER BY e.created_at DESC, e.id DESC");
    expect(select?.values).toEqual([range.from, range.to, 7, 100, 0]);
    expect(list.items[0]).toMatchObject({ userId: 7, action: "/start", firstName: "Сергій" });
  });

  it("контролер віддає зведення й список, а сміттєвий userId — 400", async () => {
    const db = database({ total: 0 });

    const summary = await handleEventSummary(
      new Request(`https://example.com/api/admin/events/summary?${RANGE}`),
      db.env,
    );
    expect(summary.status).toBe(200);
    expect(await summary.json()).toMatchObject({ total: 0, bySurface: { bot: 0, platform: 0 } });

    const list = await handleEventList(
      new Request(`https://example.com/api/admin/events?${RANGE}&userId=7&limit=999&offset=-5`),
      db.env,
    );
    expect(list.status).toBe(200);

    const beforeBad = db.calls.length;
    const bad = await handleEventList(
      new Request("https://example.com/api/admin/events?userId=abc"),
      db.env,
    );
    expect(bad.status).toBe(400);
    expect(db.calls).toHaveLength(beforeBad);
  });

  it("limit обмежений зверху, а offset не буває відʼємним", async () => {
    const db = database();
    await handleEventList(
      new Request(`https://example.com/api/admin/events?${RANGE}&limit=999&offset=-5`),
      db.env,
    );

    const select = db.calls.find(
      (call) => call.sql.includes("FROM user_events e") && call.sql.includes("ORDER BY"),
    );
    expect(select?.values.slice(-2)).toEqual([200, 0]);
  });

  it("проєкти й останні місця читаються окремими шляхами", async () => {
    const db = database({
      events: [
        {
          tenant_id: 1,
          key: "main",
          name: "Головний",
          total: 3,
          users: 1,
          last_at: "2026-10-01 12:00:00",
          user_id: 7,
          first_name: "Сергій",
          last_name: null,
          username: null,
          surface: "platform",
          kind: "view",
          node: "platform.trackers",
          action: "Трекери",
          details: null,
          created_at: "2026-10-01 12:00:00",
        },
      ],
    });

    const projects = await handleEventProjects(
      new Request(`https://example.com/api/admin/events/projects?${RANGE}`),
      db.env,
    );
    expect(projects.status).toBe(200);
    expect(await projects.json()).toMatchObject({ projects: [{ key: "main", total: 3 }] });

    const places = await handleEventPlaces(
      new Request(`https://example.com/api/admin/events/places?tenant=main&${RANGE}`),
      db.env,
    );
    expect(places.status).toBe(200);
    expect(await places.json()).toMatchObject({ places: [{ userId: 7, action: "Трекери" }] });
  });

  it("невідомий проєкт у фільтрі — 400, а не тихий «усі»", async () => {
    const db = database();
    const response = await handleEventSummary(
      new Request(`https://example.com/api/admin/events/summary?tenant=bad!key&${RANGE}`),
      db.env,
    );

    expect(response.status).toBe(400);
  });

  it("помилка бази — 500 із причиною без деталей D1", async () => {
    const env = {
      DB: {
        prepare() {
          throw new Error("no such table");
        },
      },
    } as unknown as Env;

    const response = await handleEventSummary(new Request("https://example.com/x"), env);
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain("no such table");
  });
});

describe("прибирання журналу", () => {
  const post = (body: unknown): Request =>
    new Request("https://example.com/api/admin/events/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  it("звужує вибір ознаками й пише їх у SQL", async () => {
    const db = database({ total: 12 });

    const response = await handleEventCleanup(
      post({
        userId: 7,
        from: "2026-10-20T00:00:00Z",
        to: "2026-10-21T00:00:00Z",
        surface: "platform",
        kind: "view",
      }),
      db.env,
    );

    expect(response.status).toBe(200);
    const remove = db.calls.find((call) => call.sql.startsWith("DELETE FROM user_events"));
    expect(remove?.sql).toContain("user_id = ?");
    expect(remove?.sql).toContain("surface = ?");
    expect(remove?.sql).toContain("kind = ?");
    expect(remove?.sql).toContain("created_at BETWEEN ? AND ?");
    expect(remove?.values).toEqual([
      7,
      "platform",
      "view",
      "2026-10-20 00:00:00",
      "2026-10-21 00:00:00",
    ]);
  });

  it("порожній набір ознак — 400, а не «стерти все»", async () => {
    const db = database();
    const response = await handleEventCleanup(post({ dryRun: true }), db.env);

    expect(response.status).toBe(400);
    expect(db.calls.some((call) => call.sql.startsWith("DELETE"))).toBe(false);
  });

  it("явне `all` стирає журнал цілком і без WHERE", async () => {
    const db = database();
    const response = await handleEventCleanup(post({ all: true }), db.env);

    expect(response.status).toBe(200);
    const remove = db.calls.find((call) => call.sql.startsWith("DELETE FROM user_events"));
    expect(remove?.sql).toBe("DELETE FROM user_events");
    expect(remove?.values).toEqual([]);
  });

  it("проєкт у тілі звужує видалення й сам є ознакою", async () => {
    const db = database({ total: 3 });
    const response = await handleEventCleanup(post({ tenant: "main", dryRun: true }), db.env);

    expect(response.status).toBe(200);
    const count = db.calls.find((call) => call.sql.startsWith("SELECT COUNT(*)"));
    expect(count?.sql).toContain("tenant_id");
    expect(count?.values).toContain(1);
  });

  it("кривий ключ проєкту — 400, а не прибирання всього", async () => {
    const db = database();
    const response = await handleEventCleanup(post({ tenant: "bad!key", dryRun: true }), db.env);

    expect(response.status).toBe(400);
    expect(db.calls.some((call) => call.sql.includes("COUNT(*)"))).toBe(false);
  });

  it("`dryRun` лише рахує: DELETE не виконується", async () => {
    const db = database({ total: 42 });
    const response = await handleEventCleanup(post({ userId: 7, dryRun: true }), db.env);

    expect(await response.json()).toEqual({ matched: 42 });
    expect(db.calls.some((call) => call.sql.startsWith("DELETE"))).toBe(false);
    expect(db.calls.some((call) => call.sql.includes("SELECT COUNT(*)"))).toBe(true);
  });

  it("крива дата — 400, а не тиха підміна на добу", async () => {
    const db = database();
    const response = await handleEventCleanup(post({ from: "вчора" }), db.env);

    expect(response.status).toBe(400);
    expect(db.calls.some((call) => call.sql.startsWith("DELETE"))).toBe(false);
  });
});
