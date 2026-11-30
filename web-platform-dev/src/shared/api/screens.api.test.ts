/**
 * Дерево екранів: `403 tenant_forbidden` — стан, звичайна помилка — «ще не знаю».
 *
 * Саме від цієї межі залежить, чи людина побачить екран входу в проєкт, чи
 * порожній каркас (`docs/ENTRY_MODES.md`).
 *
 * @module web-platform-dev/src/shared/api/screens.api.test
 */

import { describe, expect, it, vi, beforeEach } from "vitest";
import type { ScreenRow } from "@wwwuabot/shared/screens";

const mocks = vi.hoisted(() => ({ raw: vi.fn(), request: vi.fn() }));
vi.mock("./client", () => ({ apiFetchRaw: mocks.raw, apiFetch: mocks.request }));

const { fetchScreens } = await import("./screens.api");

const ROW: ScreenRow = {
  key: "entry",
  parentKey: null,
  title: "Головна",
  icon: null,
  sortOrder: 10,
  inMenu: true,
  texts: {},
};

function response(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  mocks.raw.mockReset();
});

describe("читання дерева", () => {
  it("успіх — рядки й жодної відмови", async () => {
    mocks.raw.mockResolvedValue(response(200, { ok: true, screens: [ROW] }));

    expect(await fetchScreens()).toEqual({ ok: true, rows: [ROW], denied: false });
  });

  it("403 tenant_forbidden — це «проєкт закритий», а не збій", async () => {
    mocks.raw.mockResolvedValue(response(403, { error: "tenant_forbidden" }));

    expect(await fetchScreens()).toEqual({ ok: false, rows: [], denied: true });
  });

  it("інший 403 — не привід показувати екран входу", async () => {
    mocks.raw.mockResolvedValue(response(403, { error: "За запрошенням" }));

    expect(await fetchScreens()).toEqual({ ok: false, rows: [], denied: false });
  });

  it("500 лишає каркас як є", async () => {
    mocks.raw.mockResolvedValue(response(500, { error: "Internal error" }));

    expect(await fetchScreens()).toEqual({ ok: false, rows: [], denied: false });
  });
});
