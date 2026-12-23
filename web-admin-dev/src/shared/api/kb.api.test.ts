/**
 * Клієнт бази знань: адреси й форма відповіді — без живих даних.
 *
 * @module web-admin-dev/src/shared/api/kb.api.test
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createKnowledge,
  deleteKnowledge,
  listAllKnowledge,
  listKnowledge,
  readKnowledge,
  readKnowledgeFacets,
  saveKnowledge,
  searchKb,
} from "./kb.api";

interface Seen {
  url: string;
}

function stub(payload: unknown, ok = true): Seen[] {
  const seen: Seen[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    seen.push({ url: String(url) });
    return {
      ok,
      status: ok ? 200 : 400,
      json: async () => payload,
    } as Response;
  });
  return seen;
}

afterEach(() => vi.unstubAllGlobals());

describe("kb.api", () => {
  it("пошук кодує запит і ліміт", async () => {
    const seen = stub({ results: [] });
    await searchKb("база знань", 5);
    expect(seen[0].url).toBe(
      "/api/admin/kb/search?q=%D0%B1%D0%B0%D0%B7%D0%B0%20%D0%B7%D0%BD%D0%B0%D0%BD%D1%8C&limit=5",
    );
  });

  it("порожня відповідь не ламає пошук", async () => {
    stub({});
    expect(await searchKb("ab")).toEqual([]);
  });

  it("помилку сервера віддає текстом", async () => {
    stub({ error: "kb_unavailable" }, false);
    await expect(searchKb("ab")).rejects.toThrow("kb_unavailable");
  });

  it("знання: список із фільтрами кодує параметри", async () => {
    const seen = stub({ total: 1, records: [] });
    await listKnowledge({
      filters: [{ field: "file", value: "docs/KB.md" }],
      place: "database",
      about: ["bot", "api"],
      kind: "fact",
      focus: 1,
      q: "деплой",
      limit: 25,
      offset: 10,
    });
    expect(seen[0].url).toBe(
      "/api/admin/kb/knowledge?label=file%3Adocs%2FKB.md&place=database&about=bot&about=api&kind=fact&focus=1&q=%D0%B4%D0%B5%D0%BF%D0%BB%D0%BE%D0%B9&limit=25&offset=10",
    );
  });

  it("знання: увесь список читається з одного рядка кеша", async () => {
    const seen = stub({ total: 0, records: [] });
    await listAllKnowledge();
    expect(seen[0].url).toBe("/api/admin/kb/knowledge/all");
  });

  it("знання: facets, read, save, create, delete", async () => {
    const seen = stub({ ok: true, id: "x" });
    await readKnowledgeFacets();
    await readKnowledge("x/1");
    await saveKnowledge("x/1", {
      title: "t",
      body: "b",
      kind: "plan",
      focus: 0,
      place: "github",
      labels: {},
    });
    await createKnowledge({
      title: "n",
      body: "b",
      kind: "process",
      focus: 1,
      place: "database",
      labels: { about: ["bot"] },
    });
    await deleteKnowledge("x/1");
    expect(seen[0].url).toBe("/api/admin/kb/knowledge/facets");
    expect(seen[1].url).toBe("/api/admin/kb/knowledge/x%2F1");
    expect(seen[2].url).toBe("/api/admin/kb/knowledge/x%2F1");
    expect(seen[3].url).toBe("/api/admin/kb/knowledge");
    expect(seen[4].url).toBe("/api/admin/kb/knowledge/x%2F1");
  });
});
