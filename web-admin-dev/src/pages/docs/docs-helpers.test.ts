/**
 * «Знання»: помічники списку й побудова фільтрів.
 *
 * @module web-admin-dev/src/pages/docs/docs-helpers.test
 */

import { describe, expect, it, vi } from "vitest";
import type { KnowledgeRecord } from "../../shared/api/kb.api";
import {
  byCount,
  fieldLabel,
  formatDate,
  groupKey,
  groupRecords,
  placeValue,
  recordPlace,
  sortRecords,
  type SortKey,
} from "./docs-helpers";
import { buildChips, buildPickers } from "./docs-pickers";

const rec = (over: Partial<KnowledgeRecord> = {}): KnowledgeRecord => ({
  id: "r1",
  title: "Запис",
  kind: "fact",
  focus: 0,
  body_bytes: 10,
  updated_at: "2026-12-14",
  labels: { source: ["document"], topic: ["правила"] },
  ...over,
});

describe("docs-helpers", () => {
  it("підписує відомі поля й вигадує підпис для невідомих", () => {
    expect(fieldLabel("source")).toBe("Місце");
    expect(fieldLabel("невідоме")).toBe("Невідоме");
  });

  it("перекладає «Місце» й лишає невідоме значення як є", () => {
    expect(placeValue("document")).toBe("GitHub");
    expect(placeValue("TREE")).toBe("База");
    expect(placeValue("інше")).toBe("інше");
  });

  it("сортує значення за кількістю, а при рівності — за алфавітом", () => {
    expect(
      byCount([
        { value: "b", count: 1 },
        { value: "a", count: 1 },
        { value: "c", count: 5 },
      ]),
    ).toEqual([
      { value: "c", count: 5 },
      { value: "a", count: 1 },
      { value: "b", count: 1 },
    ]);
  });

  it("виводить «Місце» з міток або риску", () => {
    expect(recordPlace(rec())).toBe("GitHub");
    expect(recordPlace(rec({ labels: { місце: ["tree"] } }))).toBe("База");
    expect(recordPlace(rec({ labels: {} }))).toBe("—");
  });

  it("рахує ключ групи для кожного поля", () => {
    expect(groupKey(rec(), "place")).toBe("GitHub");
    expect(groupKey(rec({ labels: {} }), "place")).toBe("—");
    expect(groupKey(rec(), "topic")).toBe("правила");
    expect(groupKey(rec({ labels: {} }), "topic")).toBe("—");
    expect(groupKey(rec({ kind: "plan" }), "kind")).toBe("План");
    expect(groupKey(rec({ focus: 1 }), "focus")).toBe("У фокусі");
    expect(groupKey(rec(), "focus")).toBe("Без фокуса");
    expect(groupKey(rec({ updated_at: "" }), "date")).toBe("—");
    expect(groupKey(rec({ updated_at: "не дата" }), "date")).toBe("не дата");
    expect(groupKey(rec(), "date")).not.toBe("—");
    expect(groupKey(rec(), "інше")).toBe("");
  });

  it("групує записи й повертає один список для «Без груп»", () => {
    const a = rec({ id: "a", labels: { source: ["document"] } });
    const b = rec({ id: "b", labels: { source: ["tree"] } });
    expect(groupRecords([a, b], "none")).toEqual([{ name: "", items: [a, b] }]);
    const groups = groupRecords([a, b, rec({ id: "c", labels: { source: ["tree"] } })], "place");
    expect(groups.map((g) => [g.name, g.items.length])).toEqual([
      ["GitHub", 1],
      ["База", 2],
    ]);
  });

  it("сортує записи за датою й назвою в обидва боки", () => {
    const old = rec({ id: "old", title: "Я", updated_at: "2026-01-01" });
    const fresh = rec({ id: "fresh", title: "А", updated_at: "2026-12-14" });
    const by = (sort: SortKey) => sortRecords([old, fresh], sort).map((r) => r.id);
    expect(by("updated-desc")).toEqual(["fresh", "old"]);
    expect(by("updated-asc")).toEqual(["old", "fresh"]);
    expect(by("name-asc")).toEqual(["fresh", "old"]);
    expect(by("name-desc")).toEqual(["old", "fresh"]);
    expect(by("інше" as SortKey)).toEqual(["old", "fresh"]);
  });

  it("форматує дату й лишає порожню або некоректну як є", () => {
    expect(formatDate("")).toBe("");
    expect(formatDate("не дата")).toBe("не дата");
    expect(formatDate("2026-12-14")).not.toBe("");
  });
});

describe("docs-pickers", () => {
  const facets = {
    kinds: [
      { kind: "fact", count: 2 },
      { kind: "plan", count: 1 },
    ],
    fields: [
      {
        field: "source",
        values: [
          { value: "document", count: 2 },
          { value: "tree", count: 1 },
        ],
      },
      {
        field: "topic",
        values: [{ value: "правила", count: 2 }],
      },
    ],
  };

  const baseArgs = () => ({
    kind: null,
    focus: null,
    filters: [],
    facets,
    sort: "updated-desc" as SortKey,
    setKind: vi.fn(),
    setFocus: vi.fn(),
    toggleFilter: vi.fn(),
    setSort: vi.fn(),
  });

  it("будує фільтри типу, фокусу, місця, теми й сортування", () => {
    const args = baseArgs();
    const pickers = buildPickers(args);
    expect(pickers.map((p) => p.key)).toEqual(["place", "kind", "focus", "topic", "sort"]);

    const kind = pickers.find((p) => p.key === "kind")!;
    kind.items[1].onSelect();
    expect(args.setKind).toHaveBeenCalledWith("fact");
    kind.items[0].onSelect();
    expect(args.setKind).toHaveBeenCalledWith(null);

    const focus = pickers.find((p) => p.key === "focus")!;
    focus.items[1].onSelect();
    expect(args.setFocus).toHaveBeenCalledWith(1);
    focus.items[2].onSelect();
    expect(args.setFocus).toHaveBeenCalledWith(0);
    focus.items[0].onSelect();
    expect(args.setFocus).toHaveBeenCalledWith(null);

    const place = pickers.find((p) => p.key === "place")!;
    expect(place.items[1].label).toBe("GitHub (2)");
    expect(place.items[2].label).toBe("База (1)");
    place.items[1].onSelect();
    expect(args.toggleFilter).toHaveBeenCalledWith("source", "document");
    place.items[0].onSelect();
    expect(args.toggleFilter).toHaveBeenCalledWith("source", "");

    const topic = pickers.find((p) => p.key === "topic")!;
    expect(topic.items[1].label).toBe("правила (2)");
    topic.items[1].onSelect();
    expect(args.toggleFilter).toHaveBeenCalledWith("topic", "правила");

    const sort = pickers.find((p) => p.key === "sort")!;
    sort.items[3].onSelect();
    expect(args.setSort).toHaveBeenCalledWith("name-desc");
  });

  it("показує вибране значення й активність фільтрів", () => {
    const pickers = buildPickers({
      ...baseArgs(),
      kind: "plan",
      focus: 1,
      filters: [
        { field: "source", value: "tree" },
        { field: "topic", value: "правила" },
      ],
      sort: "name-asc",
    });
    expect(pickers.find((p) => p.key === "kind")!.value).toBe("План");
    expect(pickers.find((p) => p.key === "focus")!.value).toBe("У фокусі");
    expect(pickers.find((p) => p.key === "place")!.value).toBe("База");
    expect(pickers.find((p) => p.key === "topic")!.value).toBe("правила");
    expect(pickers.find((p) => p.key === "sort")!.value).toBe("Назва А-Я");
    expect(pickers.every((p) => p.active)).toBe(true);
  });

  it("без фасетів лишає всі п'ять фільтрів у сталому порядку", () => {
    const pickers = buildPickers({ ...baseArgs(), facets: null });
    expect(pickers.map((p) => p.key)).toEqual(["place", "kind", "focus", "topic", "sort"]);
    expect(pickers.find((p) => p.key === "kind")!.items.length).toBe(4);
    expect(pickers.find((p) => p.key === "place")!.items.length).toBe(1);
  });

  it("будує чипси фільтрів і знімає їх", () => {
    const setKind = vi.fn();
    const setFocus = vi.fn();
    const toggleFilter = vi.fn();
    const chips = buildChips({
      kind: "plan",
      focus: 0,
      filters: [
        { field: "source", value: "document" },
        { field: "source", value: "tree" },
        { field: "source", value: "інше" },
        { field: "невідоме", value: "x" },
      ],
      setKind,
      setFocus,
      toggleFilter,
    });
    expect(chips.map((c) => c.label)).toEqual([
      "Тип: План",
      "Фокус: Без фокуса",
      "Місце: GitHub",
      "Місце: База",
      "Місце: інше",
      "Невідоме: x",
    ]);
    chips[0].onClear();
    expect(setKind).toHaveBeenCalledWith(null);
    chips[1].onClear();
    expect(setFocus).toHaveBeenCalledWith(null);
    chips[2].onClear();
    expect(toggleFilter).toHaveBeenCalledWith("source", "document");
  });
});
