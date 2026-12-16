/**
 * Адмін-межа api-dev: префікси нижче вимагають підпису сесії. ЄДИНЕ місце межі:
 * шлях поза префіксами проходить повз гейт і стає публічним мовчки
 * (docs/PROJECT_RULES.md §7).
 *
 * @module api-dev/src/shared/admin-gate
 */

import { hasValidSession } from "@wwwuabot/shared/security/session";
import type { Env } from "./types";

/** Префікси шляхів, доступ до яких вимагає підпису cookie-сесії. */
export const ADMIN_PATH_PREFIXES = ["/api/admin/", "/api/portal/", "/api/bot/"] as const;

function jsonError(error: string, status: number): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * `null` — запит можна пускати далі. `Response` — відмова `401` без входу.
 */
export async function enforceAdminAccess(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response | null> {
  if (!ADMIN_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null;

  const authed = await hasValidSession(request, env.ADMIN_SECRET);
  if (!authed) return jsonError("Unauthorized", 401);
  return null;
}
