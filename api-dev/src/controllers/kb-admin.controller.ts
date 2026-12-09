/**
 * Читання бази знань з адмінки: список документів, пошук і один розділ.
 * База — окремий воркер `kb` за service binding; токен у браузер не потрапляє,
 * а шляхи під `/api/admin/` закриває єдиний адмін-гейт.
 *
 * @module api-dev/src/controllers/kb-admin.controller
 */

import type { Env } from "../shared/types";

const SECTION_RE = /^[A-Z]{2,6}-\d{2}$/;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

/**
 * Один `GET` у воркер `kb`. Відповідь віддається як є: база — джерело правди,
 * а копія її відповіді в `api-dev` розійшлася б із нею на першій же зміні.
 */
async function readKb(env: Env, path: string): Promise<Response> {
  if (!env.KB || !env.KB_TOKEN) return json({ error: "kb_unavailable" }, 503);
  try {
    const response = await env.KB.fetch(`https://kb.internal${path}`, {
      headers: { authorization: `Bearer ${env.KB_TOKEN}` },
    });
    const body = await response.text();
    return new Response(body, {
      status: response.status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch {
    return json({ error: "kb_unreachable" }, 502);
  }
}

/** `GET /api/admin/kb/docs` — документи з кодами розділів. */
export async function handleKbDocs(_request: Request, env: Env): Promise<Response> {
  return readKb(env, "/docs");
}

/** `GET /api/admin/kb/search?q=…` — пошук по тілах і заголовках. */
export async function handleKbSearch(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim();
  if (query.length < 2) return json({ error: "query_too_short" }, 400);
  const limit = Number(url.searchParams.get("limit")) || 8;
  return readKb(env, `/search?q=${encodeURIComponent(query)}&limit=${limit}`);
}

/** `GET /api/admin/kb/section/<code>` — один розділ із тілом. */
export async function handleKbSection(
  _request: Request,
  env: Env,
  code: string,
): Promise<Response> {
  const normalized = code.trim().toUpperCase();
  if (!SECTION_RE.test(normalized)) return json({ error: "bad_code" }, 400);
  return readKb(env, `/section/${encodeURIComponent(normalized)}`);
}
