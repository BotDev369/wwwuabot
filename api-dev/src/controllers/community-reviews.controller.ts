/**
 * Відгуки спільноти — читання для будь-кого з підписом і запис для учасника
 * (`docs/COMMUNITIES.md`, P6). Головна спільноти й картка каталогу живуть із
 * цих рядків, тож середнє рахує сервер, а не клієнт.
 *
 * @module api-dev/src/controllers/community-reviews.controller
 */

import { z } from "zod";
import { DEFAULT_TENANT_KEY, parseTenantKey } from "@wwwuabot/shared/tenants";
import { readBody } from "../shared/body";
import { readVerifiedPayload } from "../shared/identity";
import { apiLog } from "../shared/logger";
import type { Env } from "../shared/types";
import { isTenantMember, readTenantByKey } from "../services/tenants.service";
import {
  REVIEW_BODY_MAX,
  listReviews,
  reviewSummary,
  saveReview,
} from "../services/community-reviews.service";

/** Тіло свого відгуку: оцінка 1–5 і необов'язковий текст. */
const reviewBody = z.object({
  key: z.string(),
  rating: z.number().int().min(1).max(5),
  body: z.string().max(REVIEW_BODY_MAX).optional(),
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/** `GET /api/user/communities/reviews?key=` — зірки й відгуки однієї спільноти. */
export async function handleCommunityReviews(request: Request, env: Env): Promise<Response> {
  const payload = await readVerifiedPayload(request, env);
  if (!payload) return json({ error: "Unauthorized" }, 401);

  const key = parseTenantKey(new URL(request.url).searchParams.get("key") ?? "");
  if (!key || key === DEFAULT_TENANT_KEY) return json({ error: "tenant_not_found" }, 404);

  const tenant = await readTenantByKey(env.DB, key);
  if (!tenant || tenant.status !== "active") return json({ error: "tenant_not_found" }, 404);

  try {
    const [summary, reviews] = await Promise.all([
      reviewSummary(env, tenant.id),
      listReviews(env, tenant.id),
    ]);
    return json({ ok: true, ...summary, reviews });
  } catch (error: unknown) {
    apiLog.error("community reviews failed", error);
    return json({ error: "Internal error" }, 500);
  }
}

/**
 * `POST /api/user/communities/reviews` — свій відгук.
 *
 * Пише лише учасник: оцінка ззовні була б голосом людини, яка не бачила
 * спільноти (`403 tenant_member_required`).
 */
export async function handleCommunityReviewSave(request: Request, env: Env): Promise<Response> {
  const payload = await readVerifiedPayload(request, env);
  if (!payload) return json({ error: "Unauthorized" }, 401);

  const parsed = await readBody(request, reviewBody);
  if (!parsed.ok) return parsed.response;

  const key = parseTenantKey(parsed.body.key);
  if (!key || key === DEFAULT_TENANT_KEY) return json({ error: "tenant_not_found" }, 404);

  const tenant = await readTenantByKey(env.DB, key);
  if (!tenant || tenant.status !== "active") return json({ error: "tenant_not_found" }, 404);

  if (!(await isTenantMember(env.DB, tenant.id, payload.userId))) {
    return json({ error: "tenant_member_required" }, 403);
  }

  try {
    await saveReview(
      env,
      tenant.id,
      payload.userId,
      parsed.body.rating,
      (parsed.body.body ?? "").trim(),
    );
    const [summary, reviews] = await Promise.all([
      reviewSummary(env, tenant.id),
      listReviews(env, tenant.id),
    ]);
    return json({ ok: true, ...summary, reviews });
  } catch (error: unknown) {
    apiLog.error("community review save failed", error);
    return json({ error: "Internal error" }, 500);
  }
}
