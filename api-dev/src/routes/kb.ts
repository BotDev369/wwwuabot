/**
 * База знань в адмінці: реєстр, пошук і один розділ.
 *
 * Читання лише: документи наповнює імпорт із репо, а не панель. Шляхи під
 * `/api/admin/`, тож їх закриває єдиний адмін-гейт (`api-dev/src/router.ts`).
 *
 * @module api-dev/src/routes/kb
 */

import {
  handleKbDocs,
  handleKbNode,
  handleKbSection,
  handleKbSearch,
  handleKbTree,
  handleKbTreeSearch,
} from "../controllers/kb-admin.controller";
import type { Env } from "../shared/types";

const SECTION_PREFIX = "/api/admin/kb/section/";
const NODE_PREFIX = "/api/admin/kb/node/";

/** `null` — шлях не наш; інакше відповідь контролера. */
export function matchKbRoute(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response> | null {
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
