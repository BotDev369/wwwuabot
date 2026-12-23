/**
 * База знань в адмінці: записи з мітками, реєстр, пошук і один розділ.
 *
 * Нові шляхи `/api/admin/kb/knowledge*` читають і пишуть таблицю `knowledge`.
 * Усі шляхи під `/api/admin/`, тож їх закриває єдиний адмін-гейт
 * (`api-dev/src/router.ts`).
 *
 * @module api-dev/src/routes/kb
 */

import {
  handleKbKnowledgeAll,
  handleKbKnowledgeCreate,
  handleKbKnowledgeFacets,
  handleKbKnowledgeList,
  handleKbKnowledgeRecord,
  handleKbSearch,
} from "../controllers/kb-admin.controller";
import type { Env } from "../shared/types";

const KNOWLEDGE = "/api/admin/kb/knowledge";
const KNOWLEDGE_PREFIX = `${KNOWLEDGE}/`;

/** `null` — шлях не наш; інакше відповідь контролера. */
export function matchKbRoute(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response> | null {
  if (pathname === KNOWLEDGE) {
    if (request.method === "GET") return handleKbKnowledgeList(request, env);
    if (request.method === "POST") return handleKbKnowledgeCreate(request, env);
    return null;
  }
  if (pathname === `${KNOWLEDGE}/all`) {
    if (request.method === "GET") return handleKbKnowledgeAll(request, env);
    return null;
  }
  if (pathname === `${KNOWLEDGE}/facets`) {
    if (request.method === "GET") return handleKbKnowledgeFacets(request, env);
    return null;
  }
  if (pathname.startsWith(KNOWLEDGE_PREFIX)) {
    const id = decodeURIComponent(pathname.slice(KNOWLEDGE_PREFIX.length));
    if (request.method === "GET" || request.method === "PUT" || request.method === "DELETE") {
      return handleKbKnowledgeRecord(request, env, id);
    }
    return null;
  }

  if (request.method !== "GET") return null;
  if (pathname === "/api/admin/kb/search") return handleKbSearch(request, env);
  return null;
}
