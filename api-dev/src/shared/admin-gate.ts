/**
 * Адмін-межа api-dev: префікси нижче вимагають підпису сесії, а незворотні
 * дії — ще й адмінського боку. ЄДИНЕ місце межі: шлях поза префіксами
 * проходить повз гейт і стає публічним мовчки (AGENTS.md §7).
 *
 * @module api-dev/src/shared/admin-gate
 */

import { sessionSide } from "@wwwuabot/shared/security/session";
import type { Env } from "./types";

/** Префікси шляхів, доступ до яких вимагає підпису cookie-сесії. */
export const ADMIN_PATH_PREFIXES = ["/api/admin/", "/api/portal/", "/api/bot/"] as const;

/**
 * Що стільна сесія не робить. Стіл — 90-денний вхід для однієї поверхні, а не
 * друга адмінка: втрата такої cookie не має коштувати всього журналу. Решта
 * адмін-шляхів лишається спільною — там різниця тільки в авторстві.
 */
const ADMIN_ONLY_PATHS = new Set(["/api/admin/events/delete"]);

function jsonError(error: string, status: number): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * `null` — запит можна пускати далі. `Response` — відмова: `401` без входу,
 * `403` стільній сесії на незворотній дії.
 */
export async function enforceAdminAccess(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response | null> {
  if (!ADMIN_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null;

  // Два входи, одна межа: і адмінська сесія, і стільна пускають адмін-шляхи.
  const side = await sessionSide(request, env.ADMIN_SECRET);
  if (side === null) return jsonError("Unauthorized", 401);
  // Роль, а не лише вхід: незворотна дія не лишається за довгою cookie.
  if (side === "buffy" && ADMIN_ONLY_PATHS.has(pathname)) return jsonError("Forbidden", 403);
  return null;
}
