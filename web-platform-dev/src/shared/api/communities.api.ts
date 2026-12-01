/**
 * Каталог спільнот і вступ одним дотиком (`docs/COMMUNITIES.md`, P4).
 *
 * Клієнт не знає правила ліміту: сервер каже `429` і чия стеля вичерпана, а
 * екран показує це словами. Другого «скільки можна» в браузері немає.
 *
 * @module web-platform-dev/src/shared/api/communities.api
 */

import { apiFetchRaw } from "./client";

/** Спільнота в каталозі: рівно безпечні поля, без тексту оголошення. */
export interface CatalogCommunity {
  key: string;
  name: string;
  mode: "open" | "request";
  members: number;
  features: string[];
  member: boolean;
}

/** Чим закінчився вступ. */
export interface JoinResult {
  status: "member" | "requested";
  created: boolean;
}

/** Стеля ліміту вичерпана: чия саме й коли пробувати знову. */
export class JoinRateLimitedError extends Error {
  constructor(
    readonly scope: "user" | "community",
    readonly retryAfterSeconds: number,
  ) {
    super("join_rate_limited");
    this.name = "JoinRateLimitedError";
  }
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => ({}));
}

function errorOf(body: unknown): string {
  const error = (body as { error?: unknown }).error;
  return typeof error === "string" ? error : "";
}

/** Каталог; порожній список — нормальний стан нового продукту. */
export async function fetchCatalog(): Promise<CatalogCommunity[]> {
  const response = await apiFetchRaw("/api/user/communities");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = (await readJson(response)) as { communities?: CatalogCommunity[] };
  return body.communities ?? [];
}

/** Вступ за ключем; `429` — окремий тип, щоб екран сказав причину. */
export async function joinCommunity(key: string): Promise<JoinResult> {
  const response = await apiFetchRaw("/api/user/communities/join", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key }),
  });
  const body = await readJson(response);
  if (response.status === 429) {
    const limited = body as { scope?: string; retry_after_seconds?: number };
    throw new JoinRateLimitedError(
      limited.scope === "community" ? "community" : "user",
      Number(limited.retry_after_seconds ?? 3600),
    );
  }
  if (!response.ok) throw new Error(errorOf(body) || `HTTP ${response.status}`);
  const result = body as Partial<JoinResult>;
  return {
    status: result.status === "requested" ? "requested" : "member",
    created: result.created === true,
  };
}
