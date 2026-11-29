/**
 * Перемикачі фіч проєкту з панелі: список і одна зміна — без SQL.
 *
 * Читач і писач — той самий, що й у гейті (`@wwwuabot/shared/features`), тож
 * адмінка не має другого правила «рядок вимикає». Правила — `docs/FEATURES.md`.
 * @module api-dev/src/controllers/features-admin.controller
 */

import { z } from "zod";
import { screenByKey } from "@wwwuabot/shared/screens";
import {
  FEATURES,
  featureByKey,
  readDisabledFeatures,
  setFeatureEnabled,
} from "@wwwuabot/shared/features";
import { readBody } from "../shared/body";
import { resolveAdminTenant } from "../shared/admin-tenant";
import type { Env } from "../shared/types";

const updateBody = z.object({
  feature: z.string(),
  enabled: z.boolean(),
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/** `GET /api/admin/features?tenant=<key>` — усі фічі зі станом для проєкту. */
export async function handleFeaturesList(request: Request, env: Env): Promise<Response> {
  const resolved = await resolveAdminTenant(request, env);
  if (!resolved.ok) return resolved.response;

  const disabled = await readDisabledFeatures(env.DB, resolved.tenant.id);
  const features = FEATURES.map((feature) => ({
    key: feature.key,
    title: screenByKey(feature.key)?.title ?? feature.key,
    enabled: !disabled.has(feature.key),
  }));

  return json({ tenant: resolved.tenant, features });
}

/** `POST /api/admin/features?tenant=<key>` — увімкнути або вимкнути одну фічу. */
export async function handleFeatureUpdate(request: Request, env: Env): Promise<Response> {
  const resolved = await resolveAdminTenant(request, env);
  if (!resolved.ok) return resolved.response;

  const parsed = await readBody(request, updateBody);
  if (!parsed.ok) return parsed.response;
  if (!featureByKey(parsed.body.feature)) return json({ error: "unknown_feature" }, 400);

  await setFeatureEnabled(env.DB, resolved.tenant.id, parsed.body.feature, parsed.body.enabled);
  return json({ ok: true, feature: parsed.body.feature, enabled: parsed.body.enabled });
}
