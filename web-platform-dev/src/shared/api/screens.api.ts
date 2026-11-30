/**
 * Екрани платформи з `api-dev`: дерево й слова одного екрана.
 *
 * `403 tenant_forbidden` — стан («проєкт закритий»), а не збій мережі: саме з
 * нього будується екран входу (`docs/ENTRY_MODES.md`).
 *
 * @module web-platform-dev/src/shared/api/screens.api
 */

import type { ScreenRow, ScreenTexts } from "@wwwuabot/shared/screens";
import { apiFetch, apiFetchRaw } from "./client";

interface ScreensResponse {
  ok: boolean;
  screens?: ScreenRow[];
}

interface ScreenTextsResponse {
  ok: boolean;
  texts?: ScreenTexts;
}

/** Що дала спроба прочитати дерево. */
export interface ScreensLoad {
  /** Дерево приїхало. */
  ok: boolean;
  rows: ScreenRow[];
  /** `403 tenant_forbidden`: людини немає в проєкті, і це не помилка мережі. */
  denied: boolean;
}

/** Код помилки з тіла відповіді; `null` — тіло не наше. */
async function errorCode(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body.error === "string" ? body.error : null;
  } catch {
    return null;
  }
}

/** Дерево екранів: назви, батьки, меню й слова — усе однією відповіддю. */
export async function fetchScreens(): Promise<ScreensLoad> {
  const response = await apiFetchRaw("/api/screens");
  if (!response.ok) {
    const denied = response.status === 403 && (await errorCode(response)) === "tenant_forbidden";
    return { ok: false, rows: [], denied };
  }
  const data = (await response.json()) as ScreensResponse;
  return { ok: true, rows: data.screens ?? [], denied: false };
}

/** Слова одного екрана; лишається для сторінок, які читають їх самі. */
export async function fetchScreenTexts(key: string): Promise<ScreenTexts> {
  const data = await apiFetch<ScreenTextsResponse>(`/api/screens/${encodeURIComponent(key)}`);
  return data.texts ?? {};
}
