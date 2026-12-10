/**
 * База знань для адмінки: реєстр документів, пошук і один розділ.
 *
 * @module web-admin-dev/src/shared/api/kb.api
 */

import { apiFetch } from "./client";

export interface KbCodeRef {
  code: string;
  title: string;
  section_no: number;
}

export interface KbDoc {
  id: string;
  title: string;
  domain: string;
  status: string;
  updated_at: string;
  sections: KbCodeRef[];
}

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

export interface KbSection {
  code: string;
  title: string;
  doc_id: string;
  doc_title: string;
  domain: string;
  tags: string;
  updated_at: string;
  body: string;
  bytes: number;
  links: string[];
}

/** Усі документи з їхніми кодами в порядку читання. */
export async function listKbDocs(): Promise<KbDoc[]> {
  const res = await apiFetch<{ docs: KbDoc[] }>("/api/admin/kb/docs");
  return res.docs ?? [];
}

/** Пошук по тілах і заголовках. */
export async function searchKb(query: string, limit = 10): Promise<KbSearchResult[]> {
  const res = await apiFetch<{ results: KbSearchResult[] }>(
    `/api/admin/kb/search?q=${encodeURIComponent(query)}&limit=${limit}`,
  );
  return res.results ?? [];
}

/** Один розділ із тілом і пов'язаними кодами. */
export async function readKbSection(code: string): Promise<KbSection> {
  return apiFetch<KbSection>(`/api/admin/kb/section/${encodeURIComponent(code)}`);
}
