import type { IconName } from "@wwwuabot/shared";
import type { KnowledgeFull, KnowledgeKind, KnowledgeRecord } from "../../shared/api/kb.api";
import labels from "./docs-labels.json";

export const KIND_TEXT: Record<KnowledgeKind, string> = {
  fact: labels.kindFact,
  plan: labels.kindPlan,
  process: labels.kindProcess,
};

/** Відображення назв полів міток. */
export const FIELD_LABELS: Record<string, string> = {
  source: "Місце",
  topic: "Тема",
  file: "Файл",
  group: "Група",
  місце: "Місце",
  тема: "Тема",
  файл: "Файл",
};

/** Відображення значень для поля «Місце» (source). */
export const PLACE_VALUES: Record<string, string> = {
  document: "GitHub",
  tree: "База",
  github: "GitHub",
  база: "База",
};

export const FIELD_ICONS: Record<string, IconName> = {
  source: "folder",
  topic: "tag",
  file: "page",
  group: "layers",
  місце: "folder",
  тема: "tag",
  файл: "page",
};

export const FALLBACK_ICONS: readonly IconName[] = ["filter", "sliders", "book", "hash", "globe"];

export const BLANK: KnowledgeFull = {
  id: "",
  title: "",
  body: "",
  kind: "fact",
  focus: 0,
  body_bytes: 0,
  created_at: "",
  updated_at: "",
  labels: { source: [], topic: [] },
};

export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field.charAt(0).toLocaleUpperCase("uk") + field.slice(1);
}

export function placeValue(value: string): string {
  return PLACE_VALUES[value.toLowerCase()] ?? value;
}

export function byCount(values: readonly { value: string; count: number }[]) {
  return [...values].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/** Вивести «Місце» з міток запису. */
export function recordPlace(record: KnowledgeRecord): string {
  const vals = record.labels?.source ?? record.labels?.місце ?? [];
  if (vals.length === 0) return "—";
  return placeValue(vals[0]);
}

/** Поле для групування → ключ групи. */
export function groupKey(record: KnowledgeRecord, grouping: string): string {
  switch (grouping) {
    case "place": {
      const vals = record.labels?.source ?? record.labels?.місце ?? [];
      return vals.length > 0 ? placeValue(vals[0]) : "—";
    }
    case "topic": {
      const vals = record.labels?.topic ?? record.labels?.тема ?? [];
      return vals.length > 0 ? vals[0] : "—";
    }
    case "kind":
      return KIND_TEXT[record.kind] ?? record.kind;
    case "focus":
      return record.focus === 1 ? labels.focusOn : labels.focusOff;
    case "date": {
      if (!record.updated_at) return "—";
      const d = new Date(record.updated_at);
      if (Number.isNaN(d.getTime())) return record.updated_at;
      return d.toLocaleDateString("uk");
    }
    default:
      return "";
  }
}

export function groupRecords(
  records: readonly KnowledgeRecord[],
  grouping: string,
): { name: string; items: KnowledgeRecord[] }[] {
  if (grouping === "none") return [{ name: "", items: [...records] }];
  const groups = new Map<string, KnowledgeRecord[]>();
  for (const record of records) {
    const key = groupKey(record, grouping);
    const bucket = groups.get(key);
    if (bucket) bucket.push(record);
    else groups.set(key, [record]);
  }
  return [...groups.entries()].map(([name, items]) => ({ name, items }));
}

export type SortKey = "updated-desc" | "updated-asc" | "name-asc" | "name-desc";

export const GROUP_OPTIONS: { key: string; label: string }[] = [
  { key: "place", label: "Місце" },
  { key: "topic", label: "Тема" },
  { key: "kind", label: "Тип" },
  { key: "focus", label: "Фокус" },
  { key: "date", label: "Дата" },
  { key: "none", label: "Без груп" },
];

export const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "updated-desc", label: "Оновлено ↓" },
  { key: "updated-asc", label: "Оновлено ↑" },
  { key: "name-asc", label: "Назва А-Я" },
  { key: "name-desc", label: "Назва Я-А" },
];

export function sortRecords(records: readonly KnowledgeRecord[], sort: SortKey): KnowledgeRecord[] {
  const copy = [...records];
  switch (sort) {
    case "updated-desc":
      return copy.sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""));
    case "updated-asc":
      return copy.sort((a, b) => (a.updated_at || "").localeCompare(b.updated_at || ""));
    case "name-asc":
      return copy.sort((a, b) => a.title.localeCompare(b.title));
    case "name-desc":
      return copy.sort((a, b) => b.title.localeCompare(a.title));
    default:
      return copy;
  }
}

export function formatDate(value: string): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("uk");
}
