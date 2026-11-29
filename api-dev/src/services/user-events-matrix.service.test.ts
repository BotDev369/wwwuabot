/**
 * Таблиця динаміки: проєкт → поверхня → екран → дія. Перевіряється те, від чого
 * залежить екран: дні-стовпчики, рівні групування, ботові місця з карти й те,
 * що шум (текст повідомлення, неоголошений запис) у таблицю не потрапляє.
 *
 * @module api-dev/src/services/user-events-matrix.service.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "../shared/types";
import { readEventMatrix } from "./user-events-matrix.service";

/** Мінімальна D1: `ensureTables` бачить порожню схему й створює її сама. */
function database(rows: unknown[]) {
  const db = {
    prepare(sql: string) {
      const statement = {
        bind: () => statement,
        all: async () => (sql.startsWith("PRAGMA") ? { results: [] } : { results: rows }),
        first: async () => null,
        run: async () => ({ meta: { changes: 0 } }),
      };
      return statement;
    },
  };
  return { DB: db } as unknown as Env;
}

const RANGE = { from: "2026-10-01 00:00:00", to: "2026-10-02 00:00:00" };
const MAIN = { id: 1, key: "main", name: "Головний", status: "active" };

/** Подія журналу в тому вигляді, у якому її віддає груповий запит. */
const row = (
  surface: string,
  kind: string,
  action: string,
  day: string,
  count: number,
  tenant = { id: 1, key: "main", name: "Головний" },
) => ({
  tenant_id: tenant.id,
  tenant_key: tenant.key,
  tenant_name: tenant.name,
  surface,
  kind,
  action,
  day,
  count,
});

describe("таблиця динаміки журналу", () => {
  it("групує проєкт → поверхню → екран → дію й показує бота", async () => {
    const env = database([
      row("platform", "view", "Трекери", "2026-10-01", 5),
      row("platform", "request", "POST /api/user/trackers/entry", "2026-10-02", 3),
      row("bot", "command", "/start", "2026-10-01", 9),
      row("bot", "callback", "next", "2026-10-01", 4),
      // Текст повідомлення й неоголошений запис місцем не є.
      row("bot", "message", "привіт", "2026-10-01", 11),
      row("platform", "request", "POST /api/unknown", "2026-10-01", 7),
    ]);

    const matrix = await readEventMatrix(env, RANGE, null, MAIN);

    expect(matrix.days).toEqual(["2026-10-01", "2026-10-02"]);
    expect(matrix.rows).toEqual([
      {
        key: "tenant:main",
        label: "Головний",
        depth: 0,
        kind: "project",
        total: 21,
        counts: [18, 3],
      },
      { key: "surface:bot", label: "Бот", depth: 1, kind: "surface", total: 13, counts: [13, 0] },
      { key: "bot.start", label: "Старт", depth: 2, kind: "screen", total: 9, counts: [9, 0] },
      {
        key: "bot.scenario:next",
        label: "next",
        depth: 2,
        kind: "screen",
        total: 4,
        counts: [4, 0],
      },
      {
        key: "surface:platform",
        label: "Платформа",
        depth: 1,
        kind: "surface",
        total: 8,
        counts: [5, 3],
      },
      {
        key: "platform.trackers",
        label: "Трекери",
        depth: 2,
        kind: "screen",
        total: 5,
        counts: [5, 0],
      },
      {
        key: "platform.trackers.trackers.entry",
        label: "Записав трекер",
        depth: 3,
        kind: "action",
        total: 3,
        counts: [0, 3],
      },
    ]);
    expect(matrix.total).toBe(21);
  });

  it("тримає проєкти окремо, навіть коли екран той самий", async () => {
    const shop = { id: 7, key: "shop", name: "Крамниця" };
    const env = database([
      row("bot", "command", "/start", "2026-10-01", 2),
      row("bot", "command", "/start", "2026-10-01", 6, shop),
    ]);

    const matrix = await readEventMatrix(env, RANGE, null, MAIN);

    expect(matrix.rows.filter((one) => one.kind === "project")).toEqual([
      {
        key: "tenant:shop",
        label: "Крамниця",
        depth: 0,
        kind: "project",
        total: 6,
        counts: [6, 0],
      },
      {
        key: "tenant:main",
        label: "Головний",
        depth: 0,
        kind: "project",
        total: 2,
        counts: [2, 0],
      },
    ]);
  });

  it("екран без подій не виводиться — таблиця про те, що відбувалося", async () => {
    const matrix = await readEventMatrix(database([]), RANGE, null, MAIN);

    expect(matrix.rows).toEqual([]);
    expect(matrix.total).toBe(0);
  });
});
