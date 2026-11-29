/**
 * Гейт фіч для API: вимкнена фіча відповідає `404`, а не «порожньо».
 *
 * Стоїть до маршрутизації, інакше вимкнений розділ лишався б доступним прямим
 * запитом. Перевіряються лише шляхи з `features.json`, тож решта запитів не
 * платить за резолвер проєкту. Правила — `docs/FEATURES.md`.
 * @module api-dev/src/shared/features
 */

import { featureOfApiPath, isFeatureEnabled } from "@wwwuabot/shared/features";
import { apiLog } from "./logger";
import { resolveTenant } from "./tenant";
import type { Env } from "./types";

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Відмова для вимкненої фічі; `null` — шлях не наш або фіча ввімкнена.
 *
 * Резолвер відмовив — це не наша відповідь: інакше `404` фічі підмінив би
 * `401`/`403`. Падіння бази пропускає запит: перемикачі — не замок безпеки.
 */
export async function enforceFeatureAccess(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response | null> {
  const feature = featureOfApiPath(pathname);
  if (!feature) return null;

  try {
    const tenant = await resolveTenant(request, env);
    if (!tenant.ok) return null;
    if (await isFeatureEnabled(env.DB, tenant.tenant.id, feature)) return null;
    return json({ ok: false, error: "feature_disabled" }, 404);
  } catch (e: unknown) {
    apiLog.error("Feature gate error", e);
    return null;
  }
}
