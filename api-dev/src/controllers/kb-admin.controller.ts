/**
 * Читання бази знань з адмінки: дерево записів, документи, пошук і один розділ.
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

/**
 * Записи знань: читання й запис. Тіло й метод ідуть у воркер як є —
 * копія правил запису в `api-dev` розійшлася б із базою на першій зміні.
 */
async function callKb(request: Request, env: Env, path: string): Promise<Response> {
  if (!env.KB || !env.KB_TOKEN) return json({ error: "kb_unavailable" }, 503);
  const headers: Record<string, string> = { authorization: `Bearer ${env.KB_TOKEN}` };
  const init: RequestInit = { method: request.method, headers };
  if (request.method !== "GET" && request.method !== "DELETE") {
    headers["content-type"] = "application/json; charset=utf-8";
    init.body = await request.text();
  }
  try {
    const response = await env.KB.fetch(`https://kb.internal${path}`, init);
    // Тіло йде далі як потік: знімок усіх знань — понад мегабайт, і читати
    // його в рядок лише на те, щоб одразу віддати далі, — зайва затримка.
    return new Response(response.body, {
      status: response.status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch {
    return json({ error: "kb_unreachable" }, 502);
  }
}

/** `GET /api/admin/kb/knowledge` — список записів з мітками й фільтрами. */
export async function handleKbKnowledgeList(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const query = url.searchParams.toString();
  return callKb(request, env, `/knowledge${query ? `?${query}` : ""}`);
}

/** `GET /api/admin/kb/knowledge/all` — усі записи одним рядком кеша. */
export async function handleKbKnowledgeAll(request: Request, env: Env): Promise<Response> {
  return callKb(request, env, "/knowledge/all");
}

/** `GET /api/admin/kb/knowledge/facets` — значення фільтрів і їхні лічби. */
export async function handleKbKnowledgeFacets(request: Request, env: Env): Promise<Response> {
  return callKb(request, env, "/knowledge/facets");
}

/** `POST /api/admin/kb/knowledge` — новий запис. */
export async function handleKbKnowledgeCreate(request: Request, env: Env): Promise<Response> {
  return callKb(request, env, "/knowledge");
}

const KNOWLEDGE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

/** `GET`, `PUT` і `DELETE` одного запису за id. */
export async function handleKbKnowledgeRecord(
  request: Request,
  env: Env,
  id: string,
): Promise<Response> {
  const normalized = id.trim();
  if (!KNOWLEDGE_ID_RE.test(normalized)) return json({ error: "bad_id" }, 400);
  return callKb(request, env, `/knowledge/${encodeURIComponent(normalized)}`);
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

/** `GET /api/admin/kb/tree` — дерево записів без тіл. */
export async function handleKbTree(_request: Request, env: Env): Promise<Response> {
  return readKb(env, "/tree");
}

/** `GET /api/admin/kb/tree/search?q=…` — пошук по записах дерева. */
export async function handleKbTreeSearch(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim();
  if (query.length < 2) return json({ error: "query_too_short" }, 400);
  const limit = Number(url.searchParams.get("limit")) || 8;
  return readKb(env, `/tree/search?q=${encodeURIComponent(query)}&limit=${limit}`);
}

const NODE_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;

/** `GET /api/admin/kb/node/<id>` — один запис із тілом, шляхом і дітьми. */
export async function handleKbNode(_request: Request, env: Env, id: string): Promise<Response> {
  const normalized = id.trim();
  if (!NODE_RE.test(normalized)) return json({ error: "bad_id" }, 400);
  return readKb(env, `/node/${encodeURIComponent(normalized)}`);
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
