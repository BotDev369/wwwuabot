/**
 * Головна спільноти й фічі власника — один домен шляхів.
 *
 * Роутер лишається списком доменів (`docs/PROJECT_RULES.md` §3): три шляхи спільноти живуть
 * тут, поруч зі своїм резолвером, а не серед усіх шляхів продукту.
 *
 * @module api-dev/src/routes/community
 */

import type { Env } from "../shared/types";
import {
  handleCommunityAnnouncementUpdate,
  handleCommunityFeatureUpdate,
  handleCommunityFeatures,
  handleCommunityHome,
} from "../controllers/community.controller";

/** `null` — шлях не наш; інакше — готова відповідь. */
export function matchCommunityRoute(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response> | null {
  if (pathname === "/api/user/community" && request.method === "GET") {
    return handleCommunityHome(request, env);
  }
  if (pathname === "/api/user/community/announcement" && request.method === "PUT") {
    return handleCommunityAnnouncementUpdate(request, env);
  }
  // Фічі — дія власника спільноти, а не адміна платформи (P3).
  if (pathname === "/api/user/community/features" && request.method === "GET") {
    return handleCommunityFeatures(request, env);
  }
  if (pathname === "/api/user/community/features" && request.method === "PUT") {
    return handleCommunityFeatureUpdate(request, env);
  }
  return null;
}
