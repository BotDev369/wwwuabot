/**
 * Каталог спільнот і вступ одним дотиком (`docs/COMMUNITIES.md`, P4).
 *
 * Клієнт не знає правила ліміту: сервер каже `429` і чия стеля вичерпана, а
 * екран показує це словами. Другого «скільки можна» в браузері немає.
 *
 * @module web-platform-dev/src/shared/api/communities.api
 */

import { TENANT_KEY_HEADER } from "@wwwuabot/shared/tenants";
import { apiFetchRaw } from "./client";

/** Спільнота в каталозі: рівно безпечні поля, без тексту оголошення. */
export interface CatalogCommunity {
  key: string;
  name: string;
  /** Опис для картки; `""` — власник ще не написав. */
  description: string;
  /** Ціна за місяць у копійках; `0` — безкоштовно. */
  price: number;
  /** Обкладинка (`/media/…`); `""` — картка малює градієнт. */
  cover: string;
  mode: "open" | "request";
  members: number;
  features: string[];
  member: boolean;
  /** Скільком запрошеним мною вдалося зайти саме сюди. */
  invited: number;
  /** Середня оцінка з відгуків; `null` — відгуків ще немає. */
  rating: number | null;
  /** Скільки відгуків стоїть за середнім — число в дужках, як у Skool. */
  reviews: number;
  /** Ім'я власника спільноти; `""` — ще невідоме. */
  owner: string;
}

/** Скільки символів приймає текст відгуку — те саме число, що й на сервері. */
export const REVIEW_BODY_MAX = 600;

/** Один відгук на головній спільноти. */
export interface CommunityReview {
  id: number;
  rating: number;
  body: string;
  createdAt: string;
  author: { name: string; photo: string };
}

/** Зірки й самі відгуки однієї спільноти. */
export interface ReviewSummary {
  average: number | null;
  count: number;
  reviews: CommunityReview[];
}

/** Лінк-запрошення в спільноту: бот впускає і в продукт, і сюди. */
export interface CommunityInvite {
  key: string;
  code: string;
  deepLink: string;
  invited: number;
}

/** Вихід не вдався з причини, яку знає сервер: власник, головний простір, не член. */
export class CannotLeaveError extends Error {
  constructor(readonly reason: string) {
    super(reason);
    this.name = "CannotLeaveError";
  }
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

/** Новий лінк-запрошення; кожен виклик — новий слот на одну людину. */
export async function createInvite(key: string): Promise<CommunityInvite> {
  const response = await apiFetchRaw("/api/user/communities/invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key }),
  });
  const body = await readJson(response);
  if (!response.ok) throw new Error(errorOf(body) || `HTTP ${response.status}`);
  const invite = body as Partial<CommunityInvite>;
  if (typeof invite.deepLink !== "string") throw new Error("invite_link_unavailable");
  return {
    key: typeof invite.key === "string" ? invite.key : key,
    code: typeof invite.code === "string" ? invite.code : "",
    deepLink: invite.deepLink,
    invited: Number(invite.invited ?? 0),
  };
}

/** Відгуки спільноти за ключем: зірки рахує сервер, а не браузер. */
export async function fetchReviews(key: string): Promise<ReviewSummary> {
  const response = await apiFetchRaw(
    `/api/user/communities/reviews?key=${encodeURIComponent(key)}`,
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = (await readJson(response)) as Partial<ReviewSummary>;
  return {
    average: typeof body.average === "number" ? body.average : null,
    count: Number(body.count ?? 0),
    reviews: Array.isArray(body.reviews) ? body.reviews : [],
  };
}

/** Свій відгук: пише лише учасник, повторний дотик правит той самий рядок. */
export async function saveReview(key: string, rating: number, body: string): Promise<void> {
  const response = await apiFetchRaw("/api/user/communities/reviews", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, rating, body }),
  });
  if (response.ok) return;
  const parsed = await readJson(response);
  throw new Error(errorOf(parsed) || `HTTP ${response.status}`);
}

/**
 * Вихід із конкретної спільноти.
 *
 * Ключ їде заголовком, а не `start_param`: людина стоїть у каталозі, і вибір
 * сесії може вказувати на іншу спільноту — виходити треба з тієї, на яку
 * натиснули.
 */
export async function leaveCommunity(key: string): Promise<void> {
  const response = await apiFetchRaw("/api/user/tenant/leave", {
    method: "DELETE",
    headers: { [TENANT_KEY_HEADER]: key },
  });
  if (response.ok) return;
  const body = await readJson(response);
  throw new CannotLeaveError(errorOf(body) || `HTTP ${response.status}`);
}
