/**
 * `kb` — read-only HTTP API over the knowledge base.
 *
 * Bindings: `DB` (D1 `wwwuabot-kb-db`), `KB` (R2 `wwwuabot-kb`), `KB_TOKEN` (secret).
 * There are no public routes: every request needs `Authorization: Bearer <KB_TOKEN>`,
 * because the base holds internal knowledge and a `workers.dev` host is world-readable.
 *
 * Routes: `GET /knowledge`, `GET /knowledge/all`, `GET /knowledge/facets`, `GET /knowledge/<id>`,
 * `POST /knowledge`, `PUT /knowledge/<id>`, `DELETE /knowledge/<id>`,
 * `GET /tree`, `GET /node/<id>`, `GET /tree/search?q=…&limit=…`,
 * `GET /docs`, `GET /search?q=…&limit=…`, `GET /section/<code>`,
 * `GET /codes?codes=RULE-01,OPS-03`, `GET /health`.
 *
 * `/knowledge*` читає й пише таблицю `knowledge` з мітками `knowledge_label`:
 * один запис має скільки завгодно міток, а фільтр — це пара «поле: значення».
 * `/tree*` і `/node/*` лишились для старого дерева (`kb_node`); `/docs`,
 * `/search` і `/section` — для старих плоских таблиць.
 *
 * Deploy: `node scripts/kb-deploy.mjs` (REST upload, no wrangler needed).
 */

const CODE_RE = /^[A-Z]{2,6}-\d{2}$/;
const MAX_LIMIT = 25;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const KIND_RE = /^(fact|plan|process)$/;
const MAX_TITLE = 200;
const MAX_BODY = 120000;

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
async function tree(env, withBodies) {
  // `bodies=1` — усе дерево з тілами одним запитом: далі натискання в панелі
  // не ходять у базу взагалі. 48 записів важать близько 27 КБ.
  const columns = withBodies
    ? "id, parent_id, title, body, body_bytes, position, updated_at, substr(body, 1, 240) AS note"
    : "id, parent_id, title, body_bytes, position, updated_at, substr(body, 1, 240) AS note";
  const rows = await env.DB.prepare(`SELECT ${columns} FROM kb_node ORDER BY position, id`).all();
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

/** Мітки кількох записів одним запитом: список без них не читається. */
async function labelsFor(env, ids) {
  const map = new Map();
  if (!ids.length) return map;
  const marks = ids.map((_, index) => `?${index + 1}`).join(", ");
  const rows = await env.DB.prepare(
    `SELECT record_id, field, value FROM knowledge_label
      WHERE record_id IN (${marks}) ORDER BY field, value`,
  )
    .bind(...ids)
    .all();
  for (const row of rows.results ?? []) {
    if (!map.has(row.record_id)) map.set(row.record_id, {});
    const fields = map.get(row.record_id);
    if (!fields[row.field]) fields[row.field] = [];
    fields[row.field].push(row.value);
  }
  return map;
}

/** `label=місце:база` — фільтр по мітці; кількість фільтрів не обмежена. */
function readLabelFilters(url) {
  const filters = [];
  for (const raw of url.searchParams.getAll("label")) {
    const at = raw.indexOf(":");
    if (at < 1) continue;
    const field = raw.slice(0, at).trim();
    const value = raw.slice(at + 1).trim();
    if (field && value) filters.push([field, value]);
  }
  return filters;
}

/**
 * Список записів: мітки в кожному рядку, тіло — лише початок.
 * Фільтри — мітки, `kind` і `focus`; пошук другорядний, але теж працює.
 */
async function knowledgeList(url, env) {
  const limit = Math.min(
    Math.max(Number(url.searchParams.get("limit")) || MAX_LIMIT, 1),
    MAX_LIMIT,
  );
  const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0);
  const q = (url.searchParams.get("q") ?? "").trim();

  const where = [];
  const params = [];
  for (const [field, value] of readLabelFilters(url)) {
    params.push(field, value);
    where.push(
      `id IN (SELECT record_id FROM knowledge_label WHERE field = ?${params.length - 1} AND value = ?${params.length})`,
    );
  }
  const kind = (url.searchParams.get("kind") ?? "").trim();
  if (KIND_RE.test(kind)) {
    params.push(kind);
    where.push(`kind = ?${params.length}`);
  }
  const focus = url.searchParams.get("focus");
  if (focus === "0" || focus === "1") {
    params.push(Number(focus));
    where.push(`focus = ?${params.length}`);
  }
  const match = q.length >= 2 ? toMatch(q) : "";
  if (match) {
    params.push(match);
    where.push(`id IN (SELECT id FROM knowledge_fts WHERE knowledge_fts MATCH ?${params.length})`);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = await env.DB.prepare(`SELECT COUNT(*) AS total FROM knowledge ${whereSql}`)
    .bind(...params)
    .first();
  const rows = await env.DB.prepare(
    `SELECT id, title, kind, focus, body_bytes, updated_at,
            substr(body, 1, 240) AS note
       FROM knowledge ${whereSql}
      ORDER BY updated_at DESC, id
      LIMIT ?${params.length + 1} OFFSET ?${params.length + 2}`,
  )
    .bind(...params, limit, offset)
    .all();

  const list = rows.results ?? [];
  const labels = await labelsFor(
    env,
    list.map((row) => row.id),
  );
  return json({
    total: total?.total ?? list.length,
    count: list.length,
    limit,
    offset,
    records: list.map((row) => ({ ...row, labels: labels.get(row.id) ?? {} })),
  });
}

/**
 * Знімок усіх записів знань в одному рядку `knowledge_cache` (`id = 'all'`).
 * Сторінка «Знання» читає лише його; перебудова йде після кожної зміни
 * запису — створення, збереження, видалення.
 */
const CACHE_HEAD = '{"v":2,';

async function rebuildKnowledgeCache(env) {
  // `note` не тримаємо: це ті самі 240 символів із початку `body`, а знімок
  // має летіти сторінці одним рядком без дубля тексту.
  const rows = await env.DB.prepare(
    `SELECT id, title, body, body_bytes, kind, focus, created_at, updated_at
       FROM knowledge ORDER BY updated_at DESC, id`,
  ).all();
  const list = rows.results ?? [];
  // Усі мітки одним запитом: `labelsFor` в'яже id по одному, а в D1 ліміт
  // параметрів 100 — на 156 записах він би впав.
  const labelRows = await env.DB.prepare(
    "SELECT record_id, field, value FROM knowledge_label ORDER BY record_id, field, value",
  ).all();
  const byId = new Map();
  for (const row of labelRows.results ?? []) {
    if (!byId.has(row.record_id)) byId.set(row.record_id, {});
    const fields = byId.get(row.record_id);
    if (!fields[row.field]) fields[row.field] = [];
    fields[row.field].push(row.value);
  }
  const records = list.map((row) => ({ ...row, labels: byId.get(row.id) ?? {} }));
  const now = isoNow();
  await env.DB.prepare(
    `INSERT INTO knowledge_cache (id, data, records, updated_at) VALUES ('all', ?1, ?2, ?3)
       ON CONFLICT(id) DO UPDATE SET data = excluded.data, records = excluded.records,
       updated_at = excluded.updated_at`,
  )
    .bind(
      JSON.stringify({ v: 2, total: records.length, updated_at: now, records }),
      records.length,
      now,
    )
    .run();
  return { total: records.length, updated_at: now };
}

/** `GET /knowledge/all`: увесь знімок з одного рядка таблиці. */
async function knowledgeAll(env) {
  const read = () => env.DB.prepare("SELECT data FROM knowledge_cache WHERE id = 'all'").first();
  let row = await read();
  // Старий рядок без версії (з дублем `note`) перебудовуємо один раз.
  if (!row || !String(row.data ?? "").startsWith(CACHE_HEAD)) {
    await rebuildKnowledgeCache(env);
    row = await read();
  }
  // Віддаємо рядок як є: без розбору й повторної серіалізації мегабайта JSON.
  const data =
    typeof row?.data === "string" && row.data.startsWith(CACHE_HEAD)
      ? row.data
      : '{"v":2,"total":0,"records":[]}';
  return new Response(data, {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/** Значення для фільтрів: скільки записів має кожну мітку. */
async function knowledgeFacets(env) {
  const rows = await env.DB.prepare(
    `SELECT field, value, COUNT(*) AS count FROM knowledge_label
      GROUP BY field, value ORDER BY field, count DESC, value`,
  ).all();
  const fields = [];
  for (const row of rows.results ?? []) {
    let group = fields.find((item) => item.field === row.field);
    if (!group) {
      group = { field: row.field, values: [] };
      fields.push(group);
    }
    group.values.push({ value: row.value, count: row.count });
  }
  const kinds = await env.DB.prepare(
    "SELECT kind, COUNT(*) AS count FROM knowledge GROUP BY kind ORDER BY kind",
  ).all();
  const focus = await env.DB.prepare(
    "SELECT focus, COUNT(*) AS count FROM knowledge GROUP BY focus ORDER BY focus",
  ).all();
  return json({
    fields,
    kinds: kinds.results ?? [],
    focus: focus.results ?? [],
    total: (kinds.results ?? []).reduce((sum, row) => sum + row.count, 0),
  });
}

async function knowledgeGet(id, env) {
  const row = await env.DB.prepare(
    `SELECT id, title, body, body_bytes, kind, focus, created_at, updated_at
       FROM knowledge WHERE id = ?1`,
  )
    .bind(id)
    .first();
  if (!row) return json({ error: "not found", id }, 404);
  const labels = await labelsFor(env, [id]);
  return json({ ...row, labels: labels.get(id) ?? {} });
}

/** Тіло запиту → поля й мітки; сміття відсікається до запису в базу. */
async function readKnowledgeBody(request) {
  let data;
  try {
    data = await request.json();
  } catch {
    return { error: "bad json" };
  }
  const title = String(data?.title ?? "").trim();
  const body = String(data?.body ?? "");
  if (!title) return { error: "title required" };
  if (title.length > MAX_TITLE) return { error: "title too long", max: MAX_TITLE };
  if (body.length > MAX_BODY) return { error: "body too long", max: MAX_BODY };
  const kind = KIND_RE.test(String(data?.kind ?? "")) ? data.kind : "fact";
  const focus = data?.focus === 1 || data?.focus === true ? 1 : 0;

  const labels = [];
  const seen = new Set();
  const source = data?.labels && typeof data.labels === "object" ? data.labels : {};
  for (const [rawField, rawValues] of Object.entries(source)) {
    const field = String(rawField).trim().slice(0, 40);
    if (!field) continue;
    const values = Array.isArray(rawValues) ? rawValues : [rawValues];
    for (const rawValue of values) {
      const value = String(rawValue ?? "")
        .trim()
        .slice(0, 80);
      if (!value) continue;
      const key = `${field}\u0000${value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      labels.push([field, value]);
    }
  }

  return { title, body, kind, focus, labels };
}

/** Пошуковий рядок — дзеркало запису: тіло, назва й усі мітки. */
async function syncSearch(env, id, title, body, labels) {
  await env.DB.prepare("DELETE FROM knowledge_fts WHERE id = ?1").bind(id).run();
  const mark = [...new Set(labels.map(([, value]) => value))].join(" ");
  await env.DB.prepare(
    "INSERT INTO knowledge_fts (id, title, body, labels) VALUES (?1, ?2, ?3, ?4)",
  )
    .bind(id, title, body, mark)
    .run();
}

const bytesOf = (text) => new TextEncoder().encode(text).length;
const isoNow = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

/** `PUT /knowledge/<id>`: запис цілком — назва, тіло, тип, фокус, мітки. */
async function knowledgeSave(request, env, id) {
  if (!ID_RE.test(id)) return json({ error: "bad id", id }, 400);
  const parsed = await readKnowledgeBody(request);
  if (parsed.error === "bad json") return json({ error: parsed.error }, 400);
  if (parsed.error) return json(parsed, 400);

  const exists = await env.DB.prepare("SELECT id FROM knowledge WHERE id = ?1").bind(id).first();
  if (!exists) return json({ error: "not found", id }, 404);

  const now = isoNow();
  await env.DB.prepare(
    `UPDATE knowledge SET title = ?2, body = ?3, body_bytes = ?4, kind = ?5, focus = ?6, updated_at = ?7
      WHERE id = ?1`,
  )
    .bind(id, parsed.title, parsed.body, bytesOf(parsed.body), parsed.kind, parsed.focus, now)
    .run();
  await env.DB.prepare("DELETE FROM knowledge_label WHERE record_id = ?1").bind(id).run();
  for (const [field, value] of parsed.labels) {
    await env.DB.prepare(
      "INSERT INTO knowledge_label (record_id, field, value) VALUES (?1, ?2, ?3)",
    )
      .bind(id, field, value)
      .run();
  }
  await syncSearch(env, id, parsed.title, parsed.body, parsed.labels);
  await rebuildKnowledgeCache(env);
  return knowledgeGet(id, env);
}

/** `POST /knowledge`: новий запис. Без id — свій короткий id. */
async function knowledgeCreate(request, env) {
  const parsed = await readKnowledgeBody(request);
  if (parsed.error) return json(parsed, 400);
  const id = `n-${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
  const now = isoNow();
  await env.DB.prepare(
    `INSERT INTO knowledge (id, title, body, body_bytes, kind, focus, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
  )
    .bind(id, parsed.title, parsed.body, bytesOf(parsed.body), parsed.kind, parsed.focus, now, now)
    .run();
  for (const [field, value] of parsed.labels) {
    await env.DB.prepare(
      "INSERT INTO knowledge_label (record_id, field, value) VALUES (?1, ?2, ?3)",
    )
      .bind(id, field, value)
      .run();
  }
  await syncSearch(env, id, parsed.title, parsed.body, parsed.labels);
  await rebuildKnowledgeCache(env);
  return knowledgeGet(id, env);
}

async function knowledgeDelete(id, env) {
  if (!ID_RE.test(id)) return json({ error: "bad id", id }, 400);
  const exists = await env.DB.prepare("SELECT id FROM knowledge WHERE id = ?1").bind(id).first();
  if (!exists) return json({ error: "not found", id }, 404);
  await env.DB.prepare("DELETE FROM knowledge_label WHERE record_id = ?1").bind(id).run();
  await env.DB.prepare("DELETE FROM knowledge WHERE id = ?1").bind(id).run();
  await env.DB.prepare("DELETE FROM knowledge_fts WHERE id = ?1").bind(id).run();
  await rebuildKnowledgeCache(env);
  return json({ ok: true, id });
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
  // `/knowledge` — нова модель: записи з мітками, читання й запис.
  if (url.pathname === "/knowledge") {
    if (request.method === "GET") return knowledgeList(url, env);
    if (request.method === "POST") return knowledgeCreate(request, env);
    return json({ error: "method not allowed", method: request.method }, 405);
  }
  if (url.pathname === "/knowledge/all") {
    if (request.method === "GET") return knowledgeAll(env);
    return json({ error: "method not allowed", method: request.method }, 405);
  }
  if (url.pathname === "/knowledge/facets") return knowledgeFacets(env);
  const record = url.pathname.match(/^\/knowledge\/([A-Za-z0-9][A-Za-z0-9._-]{0,63})$/);
  if (record) {
    if (request.method === "GET") return knowledgeGet(record[1], env);
    if (request.method === "PUT") return knowledgeSave(request, env, record[1]);
    if (request.method === "DELETE") return knowledgeDelete(record[1], env);
    return json({ error: "method not allowed", method: request.method }, 405);
  }

  if (url.pathname === "/docs") return docs(env);
  if (url.pathname === "/codes") return codesBatch(url, env);
  if (url.pathname === "/search") return search(url, env);
  if (url.pathname === "/tree") return tree(env, url.searchParams.get("bodies") === "1");
  if (url.pathname === "/tree/search") return treeSearch(url, env);

  const node = url.pathname.match(/^\/node\/([A-Za-z0-9][A-Za-z0-9-]{0,63})$/);
  if (node) return nodeGet(node[1], env);

  const section = url.pathname.match(/^\/section\/([A-Za-z]{2,6}-\d{2})$/);
  if (section) return get(section[1].toUpperCase(), env);

  return json(
    {
      error: "not found",
      routes: [
        "/knowledge",
        "/knowledge/all",
        "/knowledge/facets",
        "/knowledge/<id>",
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
