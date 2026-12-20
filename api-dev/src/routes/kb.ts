/**
 * База знань в адмінці: записи з мітками, реєстр, пошук і один розділ.
 *
 * Нові шляхи `/api/admin/kb/knowledge*` читають і пишуть таблицю `knowledge`.
 * Старі — лише читання. Усі шляхи під `/api/admin/`, тож їх закриває єдиний
 * адмін-гейт (`api-dev/src/router.ts`).
 *
 * @module api-dev/src/routes/kb
 */

import {
  handleKbDocs,
  handleKbKnowledgeAll,
  handleKbKnowledgeCreate,
  handleKbKnowledgeFacets,
  handleKbKnowledgeList,
  handleKbKnowledgeRecord,
  handleKbNode,
  handleKbSection,
  handleKbSearch,
  handleKbTree,
  handleKbTreeSearch,
} from "../controllers/kb-admin.controller";
import type { Env } from "../shared/types";

const SECTION_PREFIX = "/api/admin/kb/section/";
const NODE_PREFIX = "/api/admin/kb/node/";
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
  if (pathname === "/api/admin/kb/docs") return handleKbDocs(request, env);
  if (pathname === "/api/admin/kb/tree") return handleKbTree(request, env);
  if (pathname === "/api/admin/kb/tree/search") return handleKbTreeSearch(request, env);
  if (pathname.startsWith(NODE_PREFIX)) {
    return handleKbNode(request, env, pathname.slice(NODE_PREFIX.length));
  }
  if (pathname === "/api/admin/kb/search") return handleKbSearch(request, env);
  if (pathname.startsWith(SECTION_PREFIX)) {
    return handleKbSection(request, env, pathname.slice(SECTION_PREFIX.length));
  }
  return null;
}
