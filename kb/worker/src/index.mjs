/**
 * `kb` — read-only HTTP API over the knowledge base.
 *
 * Bindings: `DB` (D1 `wwwuabot-kb-db`), `KB` (R2 `wwwuabot-kb`), `KB_TOKEN` (secret).
 * There are no public routes: every request needs `Authorization: Bearer <KB_TOKEN>`,
 * because the base holds internal knowledge and a `workers.dev` host is world-readable.
 *
 * Routes: `GET /tree`, `GET /node/<id>`, `GET /tree/search?q=…&limit=…`,
 * `GET /docs`, `GET /search?q=…&limit=…`, `GET /section/<code>`,
 * `GET /codes?codes=RULE-01,OPS-03`, `GET /health`.
 *
 * `/tree*` and `/node/*` read the record tree (`kb_node`): records with a name,
 * a text and a parent, depth not limited. The older `/docs`, `/search` and
 * `/section` still read the flat document tables.
 *
 * Deploy: `node scripts/kb-deploy.mjs` (REST upload, no wrangler needed).
 */

const CODE_RE = /^[A-Z]{2,6}-\d{2}$/;
const MAX_LIMIT = 25;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

/** Constant-time compare: the token is a password, so length and content both leak. */
async function authorized(request, expected) {
  if (!expected) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return false;
  const [given, real] = await Promise.all([digest(token), digest(expected)]);
  let diff = given.length ^ real.length;
  for (let i = 0; i < given.length; i += 1) diff |= given[i] ^ real[i];
  return diff === 0;
}

/**
 * SQLite has no Ukrainian stemmer, so a token becomes a prefix query: `деплой`
 * matches `деплою` and compounds. Prefix alone still misses the other suffix of
 * the same stem (`здешевити` ↔ `здешевлювати`), so a long token also tries its
 * first six letters as a second prefix.
 */
function toMatch(query) {
  const tokens = query
    .toLowerCase()
    .replace(/["'*()]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1)
    .slice(0, 6);
  // Групи з'єднуються явним `AND`: неявний AND між дужковими виразами FTS5 не
  // приймає (`syntax error near "("`), тож багатослівний запит лягав би в 400.
  return tokens
    .map((token) =>
      token.length >= 8 ? `("${token}"* OR "${token.slice(0, 6)}"*)` : `("${token}"*)`,
    )
    .join(" AND ");
}

const SECTION_COLUMNS = `s.code, s.title, s.doc_id, d.domain, s.updated_at`;

async function search(url, env) {
  const q = (url.searchParams.get("q") ?? "").trim();
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 8, 1), MAX_LIMIT);
  if (q.length < 2) return json({ error: "query too short", q }, 400);

  const rows = [];
  const code = q.toUpperCase();

  // A code is an address, not a search term: ask for it directly first.
  if (CODE_RE.test(code)) {
    const exact = await env.DB.prepare(
      `SELECT ${SECTION_COLUMNS}, '' AS snippet, 0 AS score
         FROM kb_section s JOIN kb_doc d ON d.id = s.doc_id
        WHERE s.code = ?1`,
    )
      .bind(code)
      .first();
    if (exact) rows.push({ ...exact, exact: true });
  }

  const match = toMatch(q);
  if (match) {
    const found = await env.DB.prepare(
      `SELECT ${SECTION_COLUMNS},
              snippet(kb_fts, 2, '[', ']', '…', 14) AS snippet,
              bm25(kb_fts, 0.0, 4.0, 1.0, 2.0) AS score
         FROM kb_fts f
         JOIN kb_section s ON s.code = f.code
         JOIN kb_doc d ON d.id = s.doc_id
        WHERE kb_fts MATCH ?1
        ORDER BY score
        LIMIT ?2`,
    )
      .bind(match, limit)
      .all();
    for (const row of found.results ?? []) {
      if (!rows.some((seen) => seen.code === row.code)) rows.push(row);
    }
  }

  return json({ q, count: rows.length, results: rows.slice(0, limit) });
}

/**
 * Кілька кодів одним запитом: агент читає кілька розділів за один виклик.
 * Тіла йшли б окремими запитами, тому це і є та «пачка кодів», яку обіцяє база.
 */
const MAX_BATCH = 12;

async function codesBatch(url, env) {
  const raw = (url.searchParams.get("codes") ?? "")
    .split(",")
    .map((code) => code.trim().toUpperCase())
    .filter((code) => CODE_RE.test(code));
  const asked = [...new Set(raw)];
  if (!asked.length) {
    return json({ error: "bad codes", codes: url.searchParams.get("codes") }, 400);
  }
  if (asked.length > MAX_BATCH) {
    return json({ error: "too many codes", max: MAX_BATCH, asked: asked.length }, 400);
  }

  // Старий код лишається адресою: alias веде на поточний, як і в `get`.
  const aliasRows = await env.DB.prepare(
    `SELECT alias, code FROM kb_alias WHERE alias IN (${asked.map((_, i) => `?${i + 1}`).join(", ")})`,
  )
    .bind(...asked)
    .all();
  const aliases = new Map((aliasRows.results ?? []).map((row) => [row.alias, row.code]));
  const codes = [...new Set(asked.map((code) => aliases.get(code) ?? code))];

  const marks = codes.map((_, index) => `?${index + 1}`).join(", ");
  const rows = await env.DB.prepare(
    `SELECT s.code, s.title, s.body, s.r2_key, s.tags, s.updated_at,
            s.doc_id, d.title AS doc_title, d.domain, d.owner_file
       FROM kb_section s JOIN kb_doc d ON d.id = s.doc_id
      WHERE s.code IN (${marks})`,
  )
    .bind(...codes)
    .all();
  const linkRows = await env.DB.prepare(
    `SELECT from_code, to_code FROM kb_link
      WHERE from_code IN (${marks}) ORDER BY to_code`,
  )
    .bind(...codes)
    .all();

  const byCode = new Map((rows.results ?? []).map((row) => [row.code, row]));
  const linksByCode = new Map();
  for (const link of linkRows.results ?? []) {
    linksByCode.set(link.from_code, [...(linksByCode.get(link.from_code) ?? []), link.to_code]);
  }

  const sections = [];
  const missing = [];
  for (const code of codes) {
    const row = byCode.get(code);
    if (!row) {
      missing.push(code);
      continue;
    }
    let body = row.body;
    if (!body && row.r2_key) {
      const object = await env.KB.get(row.r2_key);
      body = object ? await object.text() : "";
    }
    sections.push({
      code: row.code,
      title: row.title,
      doc_id: row.doc_id,
      doc_title: row.doc_title,
      domain: row.domain,
      tags: row.tags,
      updated_at: row.updated_at,
      body,
      links: linksByCode.get(row.code) ?? [],
      bytes: new TextEncoder().encode(body).length,
    });
  }

  return json({ count: sections.length, codes, missing, sections });
}

/**
 * The registry view: every document with its codes in reading order.
 * One query per table, grouped in memory — the admin list needs names and codes,
 * not bodies, and N+1 queries would make opening the page cost a hundred round trips.
 */
async function docs(env) {
  const documents = await env.DB.prepare(
    "SELECT id, title, domain, status, owner_file, updated_at FROM kb_doc ORDER BY domain, title, id",
  ).all();
  const sections = await env.DB.prepare(
    "SELECT code, doc_id, title, section_no FROM kb_section ORDER BY doc_id, section_no, code",
  ).all();

  const byId = new Map((documents.results ?? []).map((row) => [row.id, { ...row, sections: [] }]));
  for (const row of sections.results ?? []) {
    byId.get(row.doc_id)?.sections.push({
      code: row.code,
      title: row.title,
      section_no: row.section_no,
    });
  }

  const list = [...byId.values()];
  return json({ count: list.length, docs: list });
}

/**
 * Дерево цілком: без тіл, щоб один запит давав усі назви й гілки.
 * `note` — початок тіла: список без пояснень не читається, а тягти сім тіл
 * окремими запитами задля одного рядка — сім зайвих кругів.
 */
async function tree(env) {
  const rows = await env.DB.prepare(
    "SELECT id, parent_id, title, body_bytes, position, updated_at, substr(body, 1, 240) AS note FROM kb_node ORDER BY position, id",
  ).all();
  const list = rows.results ?? [];
  return json({ count: list.length, nodes: list });
}

/** Один запис: тіло, шлях від кореня і діти для переходу далі. */
async function nodeGet(id, env) {
  const row = await env.DB.prepare(
    "SELECT id, parent_id, title, body, body_bytes, updated_at FROM kb_node WHERE id = ?1",
  )
    .bind(id)
    .first();
  if (!row) return json({ error: "not found", id }, 404);

  // Шлях — ланцюг батьків, тож глибина будь-яка, без номера рівня в таблиці.
  const path = await env.DB.prepare(
    `WITH RECURSIVE up(id, parent_id, title, level) AS (
       SELECT id, parent_id, title, 0 FROM kb_node WHERE id = ?1
       UNION ALL
       SELECT n.id, n.parent_id, n.title, up.level + 1
         FROM kb_node n JOIN up ON n.id = up.parent_id
     )
     SELECT title FROM up ORDER BY level DESC`,
  )
    .bind(id)
    .all();
  const children = await env.DB.prepare(
    "SELECT id, title, body_bytes, position FROM kb_node WHERE parent_id = ?1 ORDER BY position, id",
  )
    .bind(id)
    .all();

  return json({
    ...row,
    path: (path.results ?? []).map((item) => item.title),
    children: children.results ?? [],
  });
}

/** Пошук по дереву: той самий префіксний підхід, інший індекс. */
async function treeSearch(url, env) {
  const q = (url.searchParams.get("q") ?? "").trim();
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 8, 1), MAX_LIMIT);
  if (q.length < 2) return json({ error: "query too short", q }, 400);

  const match = toMatch(q);
  if (!match) return json({ q, count: 0, results: [] });

  const found = await env.DB.prepare(
    `SELECT n.id, n.title, n.parent_id, n.body_bytes,
            snippet(kb_node_fts, 2, '[', ']', '…', 14) AS snippet,
            bm25(kb_node_fts, 0.0, 4.0, 1.0) AS score
       FROM kb_node_fts f
       JOIN kb_node n ON n.id = f.id
      WHERE kb_node_fts MATCH ?1
      ORDER BY score
      LIMIT ?2`,
  )
    .bind(match, limit)
    .all();

  const results = found.results ?? [];
  return json({ q, count: results.length, results });
}

async function get(code, env, depth = 0) {
  const row = await env.DB.prepare(
    `SELECT s.code, s.title, s.body, s.r2_key, s.tags, s.updated_at,
            s.doc_id, d.title AS doc_title, d.domain, d.owner_file
       FROM kb_section s JOIN kb_doc d ON d.id = s.doc_id
      WHERE s.code = ?1`,
  )
    .bind(code)
    .first();

  if (!row) {
    if (depth === 0) {
      const alias = await env.DB.prepare("SELECT code FROM kb_alias WHERE alias = ?1")
        .bind(code)
        .first();
      if (alias) return get(alias.code, env, depth + 1);
    }
    return json({ error: "not found", code }, 404);
  }

  let body = row.body;
  if (!body && row.r2_key) {
    const object = await env.KB.get(row.r2_key);
    body = object ? await object.text() : "";
  }

  const links = await env.DB.prepare(
    "SELECT to_code FROM kb_link WHERE from_code = ?1 ORDER BY to_code",
  )
    .bind(row.code)
    .all();

  return json({
    ...row,
    body,
    links: (links.results ?? []).map((link) => link.to_code),
    bytes: new TextEncoder().encode(body).length,
  });
}

export default {
  async fetch(request, env) {
    if (!(await authorized(request, env.KB_TOKEN))) return json({ error: "unauthorized" }, 401);

    try {
      return await route(request, env);
    } catch (error) {
      // Без тексту помилки зламаний запит виглядає як порожній 500 і його нема як лікувати.
      return json({ error: "failed", message: String(error?.message ?? error) }, 500);
    }
  },
};

async function route(request, env) {
  const url = new URL(request.url);
  if (url.pathname === "/health") {
    const row = await env.DB.prepare("SELECT COUNT(*) AS sections FROM kb_section").first();
    return json({ ok: true, sections: row?.sections ?? 0 });
  }
  if (url.pathname === "/docs") return docs(env);
  if (url.pathname === "/codes") return codesBatch(url, env);
  if (url.pathname === "/search") return search(url, env);
  if (url.pathname === "/tree") return tree(env);
  if (url.pathname === "/tree/search") return treeSearch(url, env);

  const node = url.pathname.match(/^\/node\/([A-Za-z0-9][A-Za-z0-9-]{0,63})$/);
  if (node) return nodeGet(node[1], env);

  const section = url.pathname.match(/^\/section\/([A-Za-z]{2,6}-\d{2})$/);
  if (section) return get(section[1].toUpperCase(), env);

  return json(
    {
      error: "not found",
      routes: [
        "/tree",
        "/node/<id>",
        "/tree/search?q=",
        "/docs",
        "/codes?codes=A,B",
        "/search?q=",
        "/section/<code>",
        "/health",
      ],
    },
    404,
  );
}
