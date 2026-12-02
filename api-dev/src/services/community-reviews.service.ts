/**
 * Відгуки про спільноту (`docs/COMMUNITIES.md`, P6): список для головної,
 * запис свого відгуку й середнє для картки. Один рядок на людину — повторний
 * дотик правит свій відгук, а не додає другий.
 *
 * @module api-dev/src/services/community-reviews.service
 */

import { ensureTables } from "@wwwuabot/shared/database/ensure-tables";
import type { Env } from "../shared/types";

/** Стеля тексту відгуку: більше — це вже стаття, а не відгук. */
export const REVIEW_BODY_MAX = 600;

/** Скільки відгуків показує головна: решта — у списку за посиланням. */
export const REVIEWS_LIMIT = 12;

/** Один відгук у тому вигляді, у якому його бачить екран. */
export interface CommunityReview {
  id: number;
  rating: number;
  body: string;
  createdAt: string;
  author: { name: string; photo: string };
}

/** Середнє й кількість — те, що читає картка каталогу. */
export interface ReviewSummary {
  average: number | null;
  count: number;
}

interface ReviewRow {
  id: number;
  rating: number;
  body: string | null;
  created_at: string;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
  platform_username: string | null;
  photo_url: string | null;
}

/** Підпис автора: ім'я на платформі, далі Telegram-ім'я, далі номер. */
function authorName(row: ReviewRow): string {
  const full = [row.first_name, row.last_name].filter(Boolean).join(" ").trim();
  const handle = row.platform_username?.trim() || row.username?.trim();
  return (
    row.platform_username?.trim() || full || (handle ? `@${handle.replace(/^@/, "")}` : "Учасник")
  );
}

/** Відгуки спільноти, найсвіжіші першими. */
export async function listReviews(env: Env, tenantId: number): Promise<CommunityReview[]> {
  await ensureTables(env.DB, ["community_reviews", "users"]);
  const result = await env.DB.prepare(
    `SELECT r.id, r.rating, r.body, r.created_at,
            u.first_name, u.last_name, u.username, u.platform_username, u.photo_url
       FROM community_reviews r
       LEFT JOIN users u ON u.user_id = r.user_id
      WHERE r.tenant_id = ?
      ORDER BY r.created_at DESC, r.id DESC
      LIMIT ?`,
  )
    .bind(tenantId, REVIEWS_LIMIT)
    .all<ReviewRow>();

  return (result.results ?? []).map((row) => ({
    id: Number(row.id),
    rating: Number(row.rating),
    body: String(row.body ?? ""),
    createdAt: String(row.created_at ?? ""),
    author: { name: authorName(row), photo: String(row.photo_url ?? "") },
  }));
}

/** Середнє й кількість відгуків спільноти; порожньо — `average: null`. */
export async function reviewSummary(env: Env, tenantId: number): Promise<ReviewSummary> {
  await ensureTables(env.DB, ["community_reviews"]);
  const row = await env.DB.prepare(
    `SELECT ROUND(AVG(rating), 1) AS average, COUNT(*) AS count
       FROM community_reviews WHERE tenant_id = ?`,
  )
    .bind(tenantId)
    .first<{ average: number | null; count: number }>();
  const count = Number(row?.count ?? 0);
  return { average: count > 0 ? Number(row?.average ?? 0) : null, count };
}

/**
 * Записати свій відгук. Повторний виклик правит той самий рядок: `UNIQUE`
 * тримає одного автора в спільноті, а не низку його думок.
 */
export async function saveReview(
  env: Env,
  tenantId: number,
  userId: number,
  rating: number,
  body: string,
): Promise<void> {
  await ensureTables(env.DB, ["community_reviews"]);
  await env.DB.prepare(
    `INSERT INTO community_reviews (tenant_id, user_id, rating, body)
          VALUES (?, ?, ?, ?)
     ON CONFLICT (tenant_id, user_id)
     DO UPDATE SET rating = excluded.rating, body = excluded.body, updated_at = datetime('now')`,
  )
    .bind(tenantId, userId, rating, body)
    .run();
}
