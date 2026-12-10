/**
 * Адмін-межа api-dev: префікси нижче вимагають підпису сесії, а незворотні
 * дії — ще й адмінського боку. ЄДИНЕ місце межі: шлях поза префіксами
 * проходить повз гейт і стає публічним мовчки (docs/PROJECT_RULES.md §7).
 *
 * @module api-dev/src/shared/admin-gate
 */

import { sessionSide } from "@wwwuabot/shared/security/session";
import type { Env } from "./types";

/** Префікси шляхів, доступ до яких вимагає підпису cookie-сесії. */
export const ADMIN_PATH_PREFIXES = ["/api/admin/", "/api/portal/", "/api/bot/"] as const;

/**
 * Незворотні дії — лише за адмінською сесією: ключ `МЕТОД /шлях`, бо на
 * `/api/admin/tenants` читання списку лишається спільним. Стіл — 90-денний
 * вхід для однієї поверхні, тож втрачена cookie не має коштувати даних.
 */
const ADMIN_ONLY_ACTIONS = new Set([
  "POST /api/admin/tenants",
  "POST /api/admin/users/bulk",
  "POST /api/admin/users/delete",
  "POST /api/admin/events/delete",
]);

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
  const action = `${request.method} ${pathname}`;
  if (side === "buffy" && ADMIN_ONLY_ACTIONS.has(action)) return jsonError("Forbidden", 403);
  return null;
}
