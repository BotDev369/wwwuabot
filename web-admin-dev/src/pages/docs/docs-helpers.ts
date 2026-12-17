import type { IconName } from "@wwwuabot/shared";
import type { KnowledgeFull, KnowledgeKind, KnowledgeRecord } from "../../shared/api/kb.api";
import labels from "./docs-labels.json";

export const KIND_TEXT: Record<KnowledgeKind, string> = {
  fact: labels.kindFact,
  plan: labels.kindPlan,
  process: labels.kindProcess,
};

export const FIELD_ICONS: Record<string, IconName> = {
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
  labels: { місце: [], тема: [] },
};

export function fieldLabel(field: string): string {
  return field.charAt(0).toLocaleUpperCase("uk") + field.slice(1);
}

export function byCount(values: readonly { value: string; count: number }[]) {
  return [...values].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

export function groupRecords(
  records: readonly KnowledgeRecord[],
  grouping: "place" | "topic" | "none",
): { name: string; items: KnowledgeRecord[] }[] {
  if (grouping === "none") return [{ name: "", items: [...records] }];
  const field = grouping === "place" ? "місце" : "тема";
  const groups = new Map<string, KnowledgeRecord[]>();
  for (const record of records) {
    const vals = record.labels?.[field] ?? [];
    const key = vals.length > 0 ? vals[0] : "—";
    const bucket = groups.get(key);
    if (bucket) bucket.push(record);
    else groups.set(key, [record]);
  }
  return [...groups.entries()].map(([name, items]) => ({ name, items }));
}

export function formatDate(value: string): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("uk");
}
