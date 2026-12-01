/**
 * Головна спільноти й фічі власника (`docs/COMMUNITIES.md`, P2–P3). Гостю
 * оголошення не віддається — резолвер проєкту відмовляє йому `403` до контролера.
 * Фічі перемикає власник і лише з реєстру (`isOwnerToggleable`), тим самим
 * `setFeatureEnabled`, що й адмінка.
 *
 * @module api-dev/src/controllers/community.controller
 */

import { z } from "zod";
import {
  isOwnerToggleable,
  ownerToggleableFeatures,
  readDisabledFeatures,
  setFeatureEnabled,
} from "@wwwuabot/shared/features";
import { screenByKey } from "@wwwuabot/shared/screens";
import { parseOwnerTelegramId } from "@wwwuabot/shared/security/access";
import { readBody } from "../shared/body";
import { readVerifiedPayload } from "../shared/identity";
import { apiLog } from "../shared/logger";
import { resolveTenant } from "../shared/tenant";
import type { Env } from "../shared/types";
import { isTenantOwner } from "../services/tenants.service";
import {
  ANNOUNCEMENT_LIMITS,
  announcementFits,
  readAnnouncement,
  saveAnnouncement,
} from "../services/community.service";

/** Тіло оголошення: два тексти, обидва необов'язкові — порожнє прибирає блок. */
const announcementBody = z.object({
  title: z.string().optional(),
  body: z.string().optional(),
});

/** Тіло перемикача: фіча з реєстру й новий стан. */
const featureBody = z.object({
  feature: z.string(),
  enabled: z.boolean(),
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/** Чи людина — власник: роль спільноти плюс власник платформи як дефолт (D42). */
async function isOwner(env: Env, tenantId: number, userId: number): Promise<boolean> {
  if (parseOwnerTelegramId(env.ADMIN_TELEGRAM_ID) === userId) return true;
  return isTenantOwner(env.DB, tenantId, userId);
}

/**
 * `GET /api/user/community` — головна спільноти для її члена.
 *
 * Гість не дістає ні тексту, ні кількості людей: вступ — окремий крок
 * (`docs/ENTRY_MODES.md`), і до нього спільнота не показує свого нутра.
 */
export async function handleCommunityHome(request: Request, env: Env): Promise<Response> {
  const payload = await readVerifiedPayload(request, env);
  if (!payload) return json({ error: "Unauthorized" }, 401);

  const resolved = await resolveTenant(request, env);
  if (!resolved.ok) return resolved.response;
  const tenant = resolved.tenant;

  try {
    const [announcement, owner] = await Promise.all([
      readAnnouncement(env, tenant.id),
      isOwner(env, tenant.id, payload.userId),
    ]);
    return json({
      ok: true,
      member: true,
      owner,
      tenant: { key: tenant.key, name: tenant.name },
      announcement,
      limits: ANNOUNCEMENT_LIMITS,
    });
  } catch (error: unknown) {
    apiLog.error("community home read failed", error);
    return json({ ok: true, member: true, announcement: null });
  }
}

/** `PUT /api/user/community/announcement` — власник пише головну своєї спільноти. */
export async function handleCommunityAnnouncementUpdate(
  request: Request,
  env: Env,
): Promise<Response> {
  const payload = await readVerifiedPayload(request, env);
  if (!payload) return json({ error: "Unauthorized" }, 401);

  const resolved = await resolveTenant(request, env);
  if (!resolved.ok) return resolved.response;
  const tenant = resolved.tenant;

  if (!(await isOwner(env, tenant.id, payload.userId))) {
    return json({ error: "tenant_owner_required" }, 403);
  }

  const parsed = await readBody(request, announcementBody);
  if (!parsed.ok) return parsed.response;
  if (!announcementFits(parsed.body)) return json({ error: "announcement_too_long" }, 400);

  try {
    const announcement = await saveAnnouncement(env, tenant.id, payload.userId, parsed.body);
    return json({ ok: true, announcement, limits: ANNOUNCEMENT_LIMITS });
  } catch (error: unknown) {
    apiLog.error("community announcement save failed", error);
    return json({ error: "Internal error" }, 500);
  }
}

/**
 * `GET /api/user/community/features` — фічі, які власник перемикає.
 *
 * Той самий гейт, що й у запису: перелік потрібен рівно для того, щоб було що
 * перемикати, і не-власник не має бачити навіть його.
 */
export async function handleCommunityFeatures(request: Request, env: Env): Promise<Response> {
  const payload = await readVerifiedPayload(request, env);
  if (!payload) return json({ error: "Unauthorized" }, 401);

  const resolved = await resolveTenant(request, env);
  if (!resolved.ok) return resolved.response;
  const tenant = resolved.tenant;

  if (!(await isOwner(env, tenant.id, payload.userId))) {
    return json({ error: "tenant_owner_required" }, 403);
  }

  try {
    const disabled = await readDisabledFeatures(env.DB, tenant.id);
    const features = ownerToggleableFeatures().map((feature) => ({
      key: feature.key,
      title: screenByKey(feature.key)?.title ?? feature.key,
      enabled: !disabled.has(feature.key),
    }));
    return json({ ok: true, tenant: { key: tenant.key, name: tenant.name }, features });
  } catch (error: unknown) {
    apiLog.error("community features read failed", error);
    return json({ error: "Internal error" }, 500);
  }
}

/** `PUT /api/user/community/features` — увімкнути або вимкнути одну фічу. */
export async function handleCommunityFeatureUpdate(request: Request, env: Env): Promise<Response> {
  const payload = await readVerifiedPayload(request, env);
  if (!payload) return json({ error: "Unauthorized" }, 401);

  const resolved = await resolveTenant(request, env);
  if (!resolved.ok) return resolved.response;
  const tenant = resolved.tenant;

  if (!(await isOwner(env, tenant.id, payload.userId))) {
    return json({ error: "tenant_owner_required" }, 403);
  }

  const parsed = await readBody(request, featureBody);
  if (!parsed.ok) return parsed.response;
  if (!isOwnerToggleable(parsed.body.feature)) {
    // Ключ поза реєстром — одрук у запиті; ключ із реєстру, але закріплений за
    // платформою — саме заборона, а не помилка форми.
    return json(
      { error: screenByKey(parsed.body.feature) ? "feature_locked" : "unknown_feature" },
      screenByKey(parsed.body.feature) ? 403 : 400,
    );
  }

  try {
    await setFeatureEnabled(env.DB, tenant.id, parsed.body.feature, parsed.body.enabled);
    return json({ ok: true, feature: parsed.body.feature, enabled: parsed.body.enabled });
  } catch (error: unknown) {
    apiLog.error("community feature update failed", error);
    return json({ error: "Internal error" }, 500);
  }
}
