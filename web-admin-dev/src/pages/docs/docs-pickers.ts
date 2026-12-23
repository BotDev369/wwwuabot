import type { ToolbarPicker, ToolbarChip } from "@wwwuabot/ui/collection";
import type { KnowledgeKind } from "../../shared/api/kb.api";
import type { SortKey } from "./docs-helpers";
import { ABOUT_KEYS, KIND_TEXT, aboutValue, byCount, fieldLabel, placeValue } from "./docs-helpers";
import labels from "./docs-labels.json";

export interface PickerArgs {
  kind: KnowledgeKind | null;
  focus: 0 | 1 | null;
  filters: readonly { field: string; value: string }[];
  facets: {
    kinds: { kind: string; count: number }[];
    fields: { field: string; values: { value: string; count: number }[] }[];
    places?: { place: string; count: number }[];
    about?: { value: string; count: number }[];
  } | null;
  sort: SortKey;
  setKind: (k: KnowledgeKind | null) => void;
  setFocus: (f: 0 | 1 | null) => void;
  toggleFilter: (field: string, value: string) => void;
  setSort: (s: SortKey) => void;
}

export function buildPickers(args: PickerArgs): readonly ToolbarPicker[] {
  const { kind, focus, filters, facets, sort, setKind, setFocus, toggleFilter, setSort } = args;
  const kindValue = kind ? (KIND_TEXT[kind] ?? kind) : labels.filterAll;
  const focusValue =
    focus === 1 ? labels.focusOn : focus === 0 ? labels.focusOff : labels.filterAll;
  const placeFilter = filters.find((f) => f.field === "place");
  const aboutFilters = filters.filter((f) => f.field === "about").map((f) => f.value);
  const placeCounts = facets?.places ?? [];
  const aboutCounts = facets?.about ?? [];

  const base: ToolbarPicker[] = [];
  const kindValues: KnowledgeKind[] = ["fact", "plan", "process"];
  for (const item of facets?.kinds ?? []) {
    if (!kindValues.includes(item.kind as KnowledgeKind))
      kindValues.push(item.kind as KnowledgeKind);
  }

  // Порядок фільтрів — як у погодженому екрані: Місце, Тип, Фокус, Стосується,
  // а сортування останнім. Усі п'ять стоять у ряду від першого кадру: до
  // відповіді бази значення просто порожні, але смуга не стрибає й не
  // добудовується частинами.
  {
    const current = placeFilter?.value ?? "";
    const placeItems = [
      {
        key: "all",
        label: labels.filterAll,
        selected: current === "",
        onSelect: () => toggleFilter("place", ""),
      },
      ...(["github", "database"] as const).map((place) => {
        const count = placeCounts.find((item) => item.place === place)?.count ?? 0;
        return {
          key: place,
          label: `${placeValue(place)} (${count})`,
          selected: current === place,
          onSelect: () => toggleFilter("place", place),
        };
      }),
    ];
    base.push({
      key: "place",
      label: "Місце",
      icon: "folder",
      value: current ? placeValue(current) : labels.filterAll,
      active: current !== "",
      items: placeItems,
    });
  }

  base.push({
    key: "kind",
    label: labels.filterKind,
    icon: "layers",
    value: kindValue,
    active: kind !== null,
    items: [
      {
        key: "all",
        label: labels.filterAll,
        selected: kind === null,
        onSelect: () => setKind(null),
      },
      ...kindValues.map((k) => {
        return {
          key: k,
          label: KIND_TEXT[k] ?? k,
          selected: kind === k,
          onSelect: () => setKind(k),
        };
      }),
    ],
  });

  base.push({
    key: "focus",
    label: labels.filterFocus,
    icon: "star",
    value: focusValue,
    active: focus !== null,
    items: [
      {
        key: "all",
        label: labels.filterAll,
        selected: focus === null,
        onSelect: () => setFocus(null),
      },
      { key: "1", label: labels.focusOn, selected: focus === 1, onSelect: () => setFocus(1) },
      { key: "0", label: labels.focusOff, selected: focus === 0, onSelect: () => setFocus(0) },
    ],
  });

  {
    const sorted = byCount(aboutCounts);
    const countOf = (value: string) => sorted.find((item) => item.value === value)?.count ?? 0;
    base.push({
      key: "about",
      label: "Стосується",
      icon: "tag",
      value:
        aboutFilters.length > 0
          ? ABOUT_KEYS.filter((key) => aboutFilters.includes(key))
              .map(aboutValue)
              .join(", ")
          : labels.filterAll,
      active: aboutFilters.length > 0,
      items: [
        {
          key: "all",
          label: labels.filterAll,
          selected: aboutFilters.length === 0,
          onSelect: () => toggleFilter("about", ""),
        },
        ...ABOUT_KEYS.map((key) => ({
          key,
          label: `${aboutValue(key)} (${countOf(key)})`,
          selected: aboutFilters.includes(key),
          onSelect: () => toggleFilter("about", key),
        })),
      ],
    });
  }

  base.push({
    key: "sort",
    label: "Сортування",
    icon: "sort",
    value: (["updated-desc", "updated-asc", "name-asc", "name-desc"] as SortKey[]).includes(sort)
      ? {
          "updated-desc": "Оновлено ↓",
          "updated-asc": "Оновлено ↑",
          "name-asc": "Назва А-Я",
          "name-desc": "Назва Я-А",
        }[sort]
      : "Оновлено ↓",
    active: sort !== "updated-desc",
    items: [
      {
        key: "updated-desc",
        label: "Оновлено ↓",
        selected: sort === "updated-desc",
        onSelect: () => setSort("updated-desc"),
      },
      {
        key: "updated-asc",
        label: "Оновлено ↑",
        selected: sort === "updated-asc",
        onSelect: () => setSort("updated-asc"),
      },
      {
        key: "name-asc",
        label: "Назва А-Я",
        selected: sort === "name-asc",
        onSelect: () => setSort("name-asc"),
      },
      {
        key: "name-desc",
        label: "Назва Я-А",
        selected: sort === "name-desc",
        onSelect: () => setSort("name-desc"),
      },
    ],
  });

  return base;
}

export function buildChips(args: {
  kind: KnowledgeKind | null;
  focus: 0 | 1 | null;
  filters: readonly { field: string; value: string }[];
  setKind: (k: KnowledgeKind | null) => void;
  setFocus: (f: 0 | 1 | null) => void;
  toggleFilter: (field: string, value: string) => void;
}): readonly ToolbarChip[] {
  const { kind, focus, filters, setKind, setFocus, toggleFilter } = args;
  const list: ToolbarChip[] = [];
  if (kind) {
    list.push({
      key: "kind",
      label: `${labels.filterKind}: ${KIND_TEXT[kind]}`,
      action: `${labels.removeFilter}: ${labels.filterKind}`,
      onClear: () => setKind(null),
    });
  }
  if (focus !== null) {
    const v = focus === 1 ? labels.focusOn : labels.focusOff;
    list.push({
      key: "focus",
      label: `${labels.filterFocus}: ${v}`,
      action: `${labels.removeFilter}: ${labels.filterFocus}`,
      onClear: () => setFocus(null),
    });
  }
  for (const f of filters) {
    const displayField = fieldLabel(f.field);
    const displayValue =
      f.field === "place"
        ? placeValue(f.value)
        : f.field === "about"
          ? aboutValue(f.value)
          : f.value;
    list.push({
      key: `field:${f.field}:${f.value}`,
      label: `${displayField}: ${displayValue}`,
      action: `${labels.removeFilter}: ${displayField}`,
      onClear: () => toggleFilter(f.field, f.value),
    });
  }
  return list;
}
