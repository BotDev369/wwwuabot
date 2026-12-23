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
  listKbDocs,
  listKbTree,
  readKnowledge,
  readKnowledgeFacets,
  readKbNode,
  readKbSection,
  saveKnowledge,
  searchKb,
  searchKbTree,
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
  it("список читається з адмін-шляху", async () => {
    const seen = stub({ docs: [{ id: "gate", title: "Гейти", domain: "GATE", sections: [] }] });
    const docs = await listKbDocs();
    expect(seen[0].url).toBe("/api/admin/kb/docs");
    expect(docs[0].id).toBe("gate");
  });

  it("пошук кодує запит і ліміт", async () => {
    const seen = stub({ results: [] });
    await searchKb("база знань", 5);
    expect(seen[0].url).toBe(
      "/api/admin/kb/search?q=%D0%B1%D0%B0%D0%B7%D0%B0%20%D0%B7%D0%BD%D0%B0%D0%BD%D1%8C&limit=5",
    );
  });

  it("розділ читається за кодом", async () => {
    const seen = stub({ code: "GATE-01", body: "текст", links: [] });
    const section = await readKbSection("GATE-01");
    expect(seen[0].url).toBe("/api/admin/kb/section/GATE-01");
    expect(section.body).toBe("текст");
  });

  it("порожня відповідь не ламає список", async () => {
    stub({});
    expect(await listKbDocs()).toEqual([]);
    expect(await searchKb("ab")).toEqual([]);
  });

  it("помилку сервера віддає текстом", async () => {
    stub({ error: "kb_unavailable" }, false);
    await expect(listKbDocs()).rejects.toThrow("kb_unavailable");
  });

  it("дерево читається з адмін-шляху", async () => {
    const seen = stub({
      nodes: [{ id: "osnova", parent_id: null, title: "Основа", position: 1 }],
    });
    const nodes = await listKbTree();
    expect(seen[0].url).toBe("/api/admin/kb/tree");
    expect(nodes[0].title).toBe("Основа");
  });

  it("пошук по дереву кодує запит і ліміт", async () => {
    const seen = stub({ results: [{ id: "slovnyk", title: "Словник" }] });
    const hits = await searchKbTree("словник", 3);
    expect(seen[0].url).toBe(
      "/api/admin/kb/tree/search?q=%D1%81%D0%BB%D0%BE%D0%B2%D0%BD%D0%B8%D0%BA&limit=3",
    );
    expect(hits[0].id).toBe("slovnyk");
  });

  it("один запис читається за id з тілом і шляхом", async () => {
    const seen = stub({ id: "osnova", title: "Основа", body: "текст", path: ["Основа"] });
    const node = await readKbNode("osnova");
    expect(seen[0].url).toBe("/api/admin/kb/node/osnova");
    expect(node.body).toBe("текст");
  });

  it("порожня відповідь дерева не ламає список", async () => {
    stub({});
    expect(await listKbTree()).toEqual([]);
    expect(await searchKbTree("ab")).toEqual([]);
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
