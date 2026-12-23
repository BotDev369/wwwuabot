import type { IconName } from "@wwwuabot/shared";
import type {
  KnowledgeFull,
  KnowledgeKind,
  KnowledgePlace,
  KnowledgeRecord,
} from "../../shared/api/kb.api";
import labels from "./docs-labels.json";

export const KIND_TEXT: Record<KnowledgeKind, string> = {
  fact: labels.kindFact,
  plan: labels.kindPlan,
  process: labels.kindProcess,
};

/** Відображення назв полів міток. Поля «тема» більше немає. */
export const FIELD_LABELS: Record<string, string> = {
  about: "Стосується",
  place: "Місце",
  file: "Файл",
  group: "Група",
  doc: "Документ",
  source: "Місце",
  файл: "Файл",
};

/** Відображення значень поля «Місце» (`place`). */
export const PLACE_VALUES: Record<string, string> = {
  github: "GitHub",
  database: "База",
  document: "GitHub",
  tree: "База",
};

/** Значення «Стосується» (`about`): множинний вибір, сталий порядок. */
export const ABOUT_KEYS = ["whole-project", "bot", "platform", "admin", "api"] as const;
export type KnowledgeAbout = (typeof ABOUT_KEYS)[number];

export const ABOUT_TEXT: Record<string, string> = {
  "whole-project": "Весь проєкт",
  bot: "Бот",
  platform: "Платформа",
  admin: "Адмінка",
  api: "API",
};

export const FIELD_ICONS: Record<string, IconName> = {
  about: "tag",
  place: "folder",
  file: "page",
  group: "layers",
  source: "folder",
  файл: "page",
};

export const FALLBACK_ICONS: readonly IconName[] = ["filter", "sliders", "book", "hash", "globe"];

export const BLANK: KnowledgeFull = {
  id: "",
  parent_id: null,
  title: "",
  body: "",
  kind: "fact",
  focus: 0,
  place: "database",
  position: 0,
  body_bytes: 0,
  created_at: "",
  updated_at: "",
  labels: { about: [] },
};

export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field.charAt(0).toLocaleUpperCase("uk") + field.slice(1);
}

export function placeValue(value: string): string {
  return PLACE_VALUES[value.toLowerCase()] ?? value;
}

export function aboutValue(value: string): string {
  return ABOUT_TEXT[value] ?? value;
}

export function isAbout(value: string): value is KnowledgeAbout {
  return (ABOUT_KEYS as readonly string[]).includes(value);
}

export function byCount(values: readonly { value: string; count: number }[]) {
  return [...values].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/** Ключ місця запису: `github` / `database`; порожньо — невідомо. */
export function recordPlaceKey(record: KnowledgeRecord): KnowledgePlace | "" {
  if (record.place === "github" || record.place === "database") return record.place;
  const vals = record.labels?.source ?? record.labels?.місце ?? [];
  const raw = vals[0];
  if (!raw) return "";
  const value = raw.toLowerCase();
  if (value === "document" || value === "github") return "github";
  if (value === "tree" || value === "database" || value === "база") return "database";
  return "";
}

/** Вивести «Місце» з поля запису (а для старих даних — з міток). */
export function recordPlace(record: KnowledgeRecord): string {
  const key = recordPlaceKey(record);
  if (key) return placeValue(key);
  const vals = record.labels?.source ?? record.labels?.місце ?? [];
  if (vals.length === 0) return "—";
  return placeValue(vals[0]);
}

/** Поле для групування → ключ групи. */
export function groupKey(record: KnowledgeRecord, grouping: string): string {
  switch (grouping) {
    case "place":
      return recordPlace(record);
    case "about": {
      const vals = record.labels?.about ?? [];
      const known = ABOUT_KEYS.filter((key) => vals.includes(key));
      return known.length > 0 ? known.map(aboutValue).join(", ") : "—";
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
  { key: "about", label: "Стосується" },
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
