/**
 * «Знання»: помічники списку й побудова фільтрів.
 *
 * @module web-admin-dev/src/pages/docs/docs-helpers.test
 */

import { describe, expect, it, vi } from "vitest";
import type { KnowledgeRecord } from "../../shared/api/kb.api";
import {
  aboutValue,
  byCount,
  fieldLabel,
  formatDate,
  groupKey,
  groupRecords,
  placeValue,
  recordPlace,
  recordPlaceKey,
  sortRecords,
  type SortKey,
} from "./docs-helpers";
import { buildChips, buildPickers } from "./docs-pickers";

const rec = (over: Partial<KnowledgeRecord> = {}): KnowledgeRecord => ({
  id: "r1",
  title: "Запис",
  kind: "fact",
  focus: 0,
  place: "github",
  body_bytes: 10,
  updated_at: "2026-12-14",
  labels: { about: ["bot"], file: ["docs/TEST.md"] },
  ...over,
});

describe("docs-helpers", () => {
  it("підписує відомі поля й вигадує підпис для невідомих", () => {
    expect(fieldLabel("about")).toBe("Стосується");
    expect(fieldLabel("place")).toBe("Місце");
    expect(fieldLabel("тема")).toBe("Тема");
    expect(fieldLabel("невідоме")).toBe("Невідоме");
  });

  it("перекладає «Місце» й «Стосується», лишає невідоме як є", () => {
    expect(placeValue("github")).toBe("GitHub");
    expect(placeValue("database")).toBe("База");
    expect(placeValue("TREE")).toBe("База");
    expect(placeValue("інше")).toBe("інше");
    expect(aboutValue("whole-project")).toBe("Весь проєкт");
    expect(aboutValue("api")).toBe("API");
    expect(aboutValue("інше")).toBe("інше");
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

  it("виводить «Місце» з поля запису або риску", () => {
    expect(recordPlace(rec())).toBe("GitHub");
    expect(recordPlace(rec({ place: "database" }))).toBe("База");
    expect(recordPlaceKey(rec({ place: "database" }))).toBe("database");
    expect(recordPlace(rec({ place: undefined as unknown as "github", labels: {} }))).toBe("—");
  });

  it("рахує ключ групи для кожного поля", () => {
    expect(groupKey(rec(), "place")).toBe("GitHub");
    expect(groupKey(rec({ labels: {} }), "place")).toBe("GitHub");
    expect(groupKey(rec({ labels: { about: ["bot", "api"] } }), "about")).toBe("Бот, API");
    expect(groupKey(rec({ labels: {} }), "about")).toBe("—");
    expect(groupKey(rec({ kind: "plan" }), "kind")).toBe("План");
    expect(groupKey(rec({ focus: 1 }), "focus")).toBe("У фокусі");
    expect(groupKey(rec(), "focus")).toBe("Без фокуса");
    expect(groupKey(rec({ updated_at: "" }), "date")).toBe("—");
    expect(groupKey(rec({ updated_at: "не дата" }), "date")).toBe("не дата");
    expect(groupKey(rec(), "date")).not.toBe("—");
    expect(groupKey(rec(), "інше")).toBe("");
  });

  it("групує записи й повертає один список для «Без груп»", () => {
    const a = rec({ id: "a", place: "github" });
    const b = rec({ id: "b", place: "database" });
    expect(groupRecords([a, b], "none")).toEqual([{ name: "", items: [a, b] }]);
    const groups = groupRecords([a, b, rec({ id: "c", place: "database" })], "place");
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
    fields: [],
    places: [
      { place: "github", count: 2 },
      { place: "database", count: 1 },
    ],
    about: [{ value: "bot", count: 2 }],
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

  it("будує фільтри місця, типу, фокусу, «стосується» й сортування", () => {
    const args = baseArgs();
    const pickers = buildPickers(args);
    expect(pickers.map((p) => p.key)).toEqual(["place", "kind", "focus", "about", "sort"]);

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
    expect(args.toggleFilter).toHaveBeenCalledWith("place", "github");
    place.items[0].onSelect();
    expect(args.toggleFilter).toHaveBeenCalledWith("place", "");

    const about = pickers.find((p) => p.key === "about")!;
    expect(about.items.map((item) => item.label)).toEqual([
      "Усі",
      "Весь проєкт (0)",
      "Бот (2)",
      "Платформа (0)",
      "Адмінка (0)",
      "API (0)",
    ]);
    about.items[2].onSelect();
    expect(args.toggleFilter).toHaveBeenCalledWith("about", "bot");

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
        { field: "place", value: "database" },
        { field: "about", value: "bot" },
        { field: "about", value: "api" },
      ],
      sort: "name-asc",
    });
    expect(pickers.find((p) => p.key === "kind")!.value).toBe("План");
    expect(pickers.find((p) => p.key === "focus")!.value).toBe("У фокусі");
    expect(pickers.find((p) => p.key === "place")!.value).toBe("База");
    expect(pickers.find((p) => p.key === "about")!.value).toBe("Бот, API");
    expect(pickers.find((p) => p.key === "sort")!.value).toBe("Назва А-Я");
    expect(pickers.every((p) => p.active)).toBe(true);
  });

  it("без фасетів лишає всі п'ять фільтрів у сталому порядку", () => {
    const pickers = buildPickers({ ...baseArgs(), facets: null });
    expect(pickers.map((p) => p.key)).toEqual(["place", "kind", "focus", "about", "sort"]);
    expect(pickers.find((p) => p.key === "kind")!.items.length).toBe(4);
    expect(pickers.find((p) => p.key === "place")!.items.length).toBe(3);
    expect(pickers.find((p) => p.key === "about")!.items.length).toBe(6);
  });

  it("будує чипси фільтрів і знімає їх", () => {
    const setKind = vi.fn();
    const setFocus = vi.fn();
    const toggleFilter = vi.fn();
    const chips = buildChips({
      kind: "plan",
      focus: 0,
      filters: [
        { field: "place", value: "github" },
        { field: "about", value: "bot" },
        { field: "about", value: "api" },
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
      "Стосується: Бот",
      "Стосується: API",
      "Невідоме: x",
    ]);
    chips[0].onClear();
    expect(setKind).toHaveBeenCalledWith(null);
    chips[1].onClear();
    expect(setFocus).toHaveBeenCalledWith(null);
    chips[2].onClear();
    expect(toggleFilter).toHaveBeenCalledWith("place", "github");
    chips[3].onClear();
    expect(toggleFilter).toHaveBeenCalledWith("about", "bot");
  });
});
