/**
 * Перемикачі фіч проєкту — один домен шляхів адмінки (`/api/admin/features`).
 *
 * @module api-dev/src/routes/features
 */

import type { Env } from "../shared/types";
import { handleFeaturesList, handleFeatureUpdate } from "../controllers/features-admin.controller";

/** `null` — шлях не наш; інакше — готова відповідь. */
export function matchFeaturesRoute(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response> | null {
  if (pathname === "/api/admin/features" && request.method === "GET") {
    return handleFeaturesList(request, env);
  }
  if (pathname === "/api/admin/features" && request.method === "POST") {
    return handleFeatureUpdate(request, env);
  }
  return null;
}
