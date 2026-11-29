/**
 * Екрани й вимкнена фіча: дерево не містить її підсторінок, слова екрана — `404`.
 *
 * @module api-dev/src/controllers/screens.features.test
 */

import { describe, expect, it, vi } from "vitest";
import type { Env } from "../shared/types";

vi.mock("../shared/tenant", () => ({
  resolveTenant: async () => ({
    ok: true as const,
    tenant: { id: 7, key: "qa", name: "qa", status: "active", source: "start" as const },
  }),
}));

const { handleScreenTexts, handleScreens } = await import("./screens.controller");

const SCREEN_ROWS = [
  { key: "shops", parent_key: null, title: "Shops", icon: "shop", sort_order: 10, in_menu: 1 },
  {
    key: "scenarios.products",
    parent_key: "shops",
    title: "Products",
    icon: null,
    sort_order: 0,
    in_menu: 0,
  },
  {
    key: "trackers",
    parent_key: null,
    title: "Trackers",
    icon: "bar-chart",
    sort_order: 20,
    in_menu: 1,
  },
];

/** D1, який віддає вимкнені фічі й дерево екранів; решта — порожньо. */
function makeEnv(): { env: Env; log: string[] } {
  const log: string[] = [];
  let sql = "";
  const statement = {
    bind: () => statement,
    first: async () => (/FROM tenant_features/.test(sql) ? { enabled: 0 } : null),
    all: async () => {
      if (/FROM tenant_features/.test(sql)) return { results: [{ feature_key: "shops" }] };
      if (/FROM platform_screens/.test(sql)) return { results: SCREEN_ROWS };
      return { results: [] };
    },
    run: async () => ({ success: true }),
  };
  const db = {
    prepare(query: string) {
      sql = query;
      log.push(query);
      return statement;
    },
  };
  return { env: { DB: db } as unknown as Env, log };
}

describe("екрани проєкту з вимкненою фічею", () => {
  it("дерево не містить ні кореня вимкненої фічі, ні її підсторінок", async () => {
    const { env } = makeEnv();
    const response = await handleScreens(new Request("https://api.test/api/screens"), env);
    const body = (await response.json()) as { screens: { key: string }[] };

    expect(response.status).toBe(200);
    expect(body.screens.map((screen) => screen.key)).toEqual(["trackers"]);
  });

  it("слова вимкненого екрана — 404, і таблиця екранів не читається", async () => {
    const { env, log } = makeEnv();
    const response = await handleScreenTexts(
      new Request("https://api.test/api/screens/shops"),
      env,
      "shops",
    );

    expect(response.status).toBe(404);
    expect(log.some((query) => /FROM platform_screens/.test(query))).toBe(false);
  });
});
