/**
 * Каталог спільнот — один домен шляхів (`docs/COMMUNITIES.md`, P4).
 *
 * @module api-dev/src/routes/communities
 */

import type { Env } from "../shared/types";
import {
  handleCommunitiesCatalog,
  handleCommunityInvite,
  handleCommunityJoin,
} from "../controllers/communities.controller";
import {
  handleCommunityReviewSave,
  handleCommunityReviews,
} from "../controllers/community-reviews.controller";

/** `null` — шлях не наш; інакше — готова відповідь. */
export function matchCommunitiesRoute(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response> | null {
  if (pathname === "/api/user/communities" && request.method === "GET") {
    return handleCommunitiesCatalog(request, env);
  }
  if (pathname === "/api/user/communities/join" && request.method === "POST") {
    return handleCommunityJoin(request, env);
  }
  if (pathname === "/api/user/communities/invite" && request.method === "POST") {
    return handleCommunityInvite(request, env);
  }
  if (pathname === "/api/user/communities/reviews") {
    if (request.method === "GET") return handleCommunityReviews(request, env);
    if (request.method === "POST") return handleCommunityReviewSave(request, env);
  }
  return null;
}
