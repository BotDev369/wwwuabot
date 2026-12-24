/**
 * База знань для адмінки: записи з мітками (читання й запис) і пошук.
 *
 * @module web-admin-dev/src/shared/api/kb.api
 */

import { apiFetch } from "./client";

export interface KbSearchResult {
  code: string;
  title: string;
  doc_id: string;
  domain: string;
  updated_at: string;
  snippet: string;
  score: number;
  exact?: boolean;
}

/** Пошук по тілах і заголовках. */
export async function searchKb(query: string, limit = 10): Promise<KbSearchResult[]> {
  const res = await apiFetch<{ results: KbSearchResult[] }>(
    `/api/admin/kb/search?q=${encodeURIComponent(query)}&limit=${limit}`,
  );
  return res.results ?? [];
}

/* ─── Записи знань: одна таблиця, мітки замість батька ──────────────────────── */

/** Що це за запис: факт виконаного, план чи фіксація процесу. */
export type KnowledgeKind = "fact" | "plan" | "process";

/** Місце запису: GitHub (3 файли) або База (усе інше). */
export type KnowledgePlace = "github" | "database";

/** Один запис у списку: тіло обрізане до початку, мітки — усі. */
export interface KnowledgeRecord {
  id: string;
  parent_id?: string | null;
  title: string;
  kind: KnowledgeKind;
  /** 1 — запис у фокусі. */
  focus: number;
  /** GitHub або База. */
  place: KnowledgePlace;
  position?: number;
  body_bytes: number;
  updated_at: string;
  note?: string;
  labels: Record<string, string[]>;
}

/** Один запис цілком: тіло й мітки. */
export interface KnowledgeFull extends KnowledgeRecord {
  body: string;
  created_at: string;
}

/** Що дають фільтри: поле, значення й скільки записів має кожне. */
export interface KnowledgeFacets {
  fields: { field: string; values: { value: string; count: number }[] }[];
  kinds: { kind: string; count: number }[];
  focus: { focus: number; count: number }[];
  places?: { place: string; count: number }[];
  about?: { value: string; count: number }[];
  total: number;
}

/** Пара «поле мітки: значення» — один вибраний фільтр. */
export interface KnowledgeFilter {
  field: string;
  value: string;
}

/** Те, що зберігається зі сторінки редагування. */
export interface KnowledgeInput {
  title: string;
  body: string;
  kind: KnowledgeKind;
  focus: 0 | 1;
  place: KnowledgePlace;
  labels: Record<string, string[]>;
}

export interface KnowledgeQuery {
  filters?: readonly KnowledgeFilter[];
  place?: KnowledgePlace | null;
  /** Кілька значень «Стосується»: хоч одне має збігтися. */
  about?: readonly string[];
  kind?: KnowledgeKind | null;
  focus?: 0 | 1 | null;
  q?: string;
  limit?: number;
  offset?: number;
}

/** Список записів із фільтрами по мітках, типу й фокусу. */
export async function listKnowledge(
  query: KnowledgeQuery = {},
): Promise<{ total: number; records: KnowledgeRecord[] }> {
  const params = new URLSearchParams();
  for (const filter of query.filters ?? [])
    params.append("label", `${filter.field}:${filter.value}`);
  if (query.place) params.set("place", query.place);
  for (const value of query.about ?? []) params.append("about", value);
  if (query.kind) params.set("kind", query.kind);
  if (query.focus !== null && query.focus !== undefined) params.set("focus", String(query.focus));
  if (query.q) params.set("q", query.q);
  if (query.limit) params.set("limit", String(query.limit));
  if (query.offset) params.set("offset", String(query.offset));
  const tail = params.toString();
  return apiFetch<{ total: number; records: KnowledgeRecord[] }>(
    `/api/admin/kb/knowledge${tail ? `?${tail}` : ""}`,
  );
}

/**
 * Усі записи разом одним рядком кеша бази: список, мітки й тіла.
 * Сторінка «Знання» робить лише цей один запит.
 */
export async function listAllKnowledge(): Promise<{
  total: number;
  records: KnowledgeFull[];
}> {
  return apiFetch<{ total: number; records: KnowledgeFull[] }>("/api/admin/kb/knowledge/all");
}

/** Значення фільтрів із лічбами: чіпи сторінки. */
export async function readKnowledgeFacets(): Promise<KnowledgeFacets> {
  return apiFetch<KnowledgeFacets>("/api/admin/kb/knowledge/facets");
}

/** Один запис із тілом і мітками. */
export async function readKnowledge(id: string): Promise<KnowledgeFull> {
  return apiFetch<KnowledgeFull>(`/api/admin/kb/knowledge/${encodeURIComponent(id)}`);
}

/** Зберегти запис цілком. */
export async function saveKnowledge(id: string, input: KnowledgeInput): Promise<KnowledgeFull> {
  return apiFetch<KnowledgeFull>(`/api/admin/kb/knowledge/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(input),
  });
}

/** Новий запис; id дає база. */
export async function createKnowledge(input: KnowledgeInput): Promise<KnowledgeFull> {
  return apiFetch<KnowledgeFull>("/api/admin/kb/knowledge", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(input),
  });
}

/** Видалити запис разом із мітками. */
export async function deleteKnowledge(id: string): Promise<{ ok: boolean; id: string }> {
  return apiFetch<{ ok: boolean; id: string }>(
    `/api/admin/kb/knowledge/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}
