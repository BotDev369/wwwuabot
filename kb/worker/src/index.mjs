/**
 * `kb` — read-only HTTP API over the knowledge base.
 *
 * Bindings: `DB` (D1 `wwwuabot-kb-db`), `KB_TOKEN` (secret).
 * There are no public routes: every request needs `Authorization: Bearer <KB_TOKEN>`,
 * because the base holds internal knowledge and a `workers.dev` host is world-readable.
 *
 * Routes: `GET /knowledge`, `GET /knowledge/all`, `GET /knowledge/facets`, `GET /knowledge/<id>`,
 * `POST /knowledge`, `PUT /knowledge/<id>`, `DELETE /knowledge/<id>`,
 * `GET /search?q=…&limit=…`, `GET /section/<code>`, `GET /codes?codes=RULE-01,OPS-03`,
 * `GET /health`.
 *
 * Уся база — одна таблиця `knowledge` (`place` = github / database, дерево через
 * `parent_id`/`position`) з мітками `knowledge_label` (`about` = стосується:
 * whole-project / bot / platform / admin / api). Пошук — `knowledge_fts`,
 * кеш сторінки «Знання» — `knowledge_cache` (`id = 'all'`).
 *
 * Deploy: `node scripts/kb-deploy.mjs` (REST upload, no wrangler needed).
 */

const CODE_RE = /^[A-Z]{2,6}-\d{2}$/;
const MAX_LIMIT = 25;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const KIND_RE = /^(fact|plan|process)$/;
const PLACE_RE = /^(github|database)$/;
const ABOUT_VALUES = ["whole-project", "bot", "platform", "admin", "api"];
const MAX_TITLE = 200;
const MAX_BODY = 120000;

const KNOWLEDGE_COLUMNS = `id, parent_id, title, body, body_bytes, kind, focus, place, position, created_at, updated_at`;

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
    .replace(/[\"'*()]/g, " ")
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

/** Колонки старого пошуку/пачки кодів — тепер із `knowledge`, без `kb_section`. */
const SEARCH_COLUMNS = `k.id AS code, k.title,
  COALESCE((SELECT value FROM knowledge_label WHERE record_id = k.id AND field = 'doc' LIMIT 1), '') AS doc_id,
  '' AS domain, k.updated_at`;

async function search(url, env) {
  const q = (url.searchParams.get("q") ?? "").trim();
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 8, 1), MAX_LIMIT);
  if (q.length < 2) return json({ error: "query too short", q }, 400);

  const rows = [];
  const code = q.toUpperCase();

  // A code is an address, not a search term: ask for it directly first.
  if (CODE_RE.test(code)) {
    const exact = await env.DB.prepare(
      `SELECT ${SEARCH_COLUMNS}, '' AS snippet, 0 AS score
         FROM knowledge k WHERE k.id = ?1`,
    )
      .bind(code)
      .first();
    if (exact) rows.push({ ...exact, exact: true });
  }

  const match = toMatch(q);
  if (match) {
    const found = await env.DB.prepare(
      `SELECT ${SEARCH_COLUMNS},
              snippet(knowledge_fts, 2, '[', ']', '…', 14) AS snippet,
              bm25(knowledge_fts, 0.0, 4.0, 1.0, 2.0) AS score
         FROM knowledge_fts f
         JOIN knowledge k ON k.id = f.id
        WHERE knowledge_fts MATCH ?1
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
 * Тіла йшли б окремими запитами, тому це і та «пачка кодів», яку обіцяє база.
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
    `SELECT alias, code FROM knowledge_alias WHERE alias IN (${asked.map((_, i) => `?${i + 1}`).join(", ")})`,
  )
    .bind(...asked)
    .all();
  const aliases = new Map((aliasRows.results ?? []).map((row) => [row.alias, row.code]));
  const codes = [...new Set(asked.map((code) => aliases.get(code) ?? code))];

  const marks = codes.map((_, index) => `?${index + 1}`).join(", ");
  const rows = await env.DB.prepare(
    `SELECT k.id AS code, k.title, k.body, k.place, k.updated_at,
            COALESCE((SELECT value FROM knowledge_label WHERE record_id = k.id AND field = 'doc' LIMIT 1), '') AS doc_id,
            '' AS doc_title, '' AS domain,
            COALESCE((SELECT GROUP_CONCAT(value, ' ') FROM knowledge_label WHERE record_id = k.id AND field IN ('about', 'file')), '') AS tags
       FROM knowledge k
      WHERE k.id IN (${marks})`,
  )
    .bind(...codes)
    .all();
  const linkRows = await env.DB.prepare(
    `SELECT from_code, to_code FROM knowledge_link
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
    const body = row.body ?? "";
    sections.push({
      code: row.code,
      title: row.title,
      doc_id: row.doc_id,
      doc_title: row.doc_title || row.title,
      domain: row.domain,
      tags: row.tags,
      place: row.place,
      updated_at: row.updated_at,
      body,
      links: linksByCode.get(row.code) ?? [],
      bytes: new TextEncoder().encode(body).length,
    });
  }

  return json({ count: sections.length, codes, missing, sections });
}

async function get(code, env, depth = 0) {
  const row = await env.DB.prepare(
    `SELECT k.id AS code, k.title, k.body, k.place, k.updated_at,
            COALESCE((SELECT value FROM knowledge_label WHERE record_id = k.id AND field = 'doc' LIMIT 1), '') AS doc_id,
            '' AS doc_title, '' AS domain,
            COALESCE((SELECT GROUP_CONCAT(value, ' ') FROM knowledge_label WHERE record_id = k.id AND field IN ('about', 'file')), '') AS tags
       FROM knowledge k WHERE k.id = ?1`,
  )
    .bind(code)
    .first();

  if (!row) {
    if (depth === 0) {
      const alias = await env.DB.prepare("SELECT code FROM knowledge_alias WHERE alias = ?1")
        .bind(code)
        .first();
      if (alias) return get(alias.code, env, depth + 1);
    }
    return json({ error: "not found", code }, 404);
  }

  const body = row.body ?? "";
  const links = await env.DB.prepare(
    "SELECT to_code FROM knowledge_link WHERE from_code = ?1 ORDER BY to_code",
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
 * Фільтри — `place` (github / database), `about` (кілька значень, хоч одне),
 * мітки, `kind` і `focus`; пошук другорядний, але теж працює.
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
  const place = (url.searchParams.get("place") ?? "").trim();
  if (PLACE_RE.test(place)) {
    params.push(place);
    where.push(`place = ?${params.length}`);
  }
  const about = [
    ...new Set(
      url.searchParams
        .getAll("about")
        .map((value) => value.trim())
        .filter((value) => ABOUT_VALUES.includes(value)),
    ),
  ];
  if (about.length) {
    const marks = about.map((value) => {
      params.push(value);
      return `?${params.length}`;
    });
    where.push(
      `id IN (SELECT record_id FROM knowledge_label WHERE field = 'about' AND value IN (${marks.join(", ")}))`,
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
    `SELECT id, parent_id, title, kind, focus, place, position, body_bytes, updated_at,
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
const CACHE_HEAD = '{"total"';

async function rebuildKnowledgeCache(env) {
  const rows = await env.DB.prepare(
    `SELECT ${KNOWLEDGE_COLUMNS} FROM knowledge ORDER BY updated_at DESC, id`,
  ).all();
  const list = rows.results ?? [];
  // Усі мітки одним запитом: `labelsFor` в'яже id по одному, а в D1 ліміт
  // параметрів 100 — на 372 записах він би впав.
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
    .bind(JSON.stringify({ total: records.length, updated_at: now, records }), records.length, now)
    .run();
  return { total: records.length, updated_at: now };
}

/** `GET /knowledge/all`: увесь знімок з одного рядка таблиці. */
async function knowledgeAll(env) {
  const read = () => env.DB.prepare("SELECT data FROM knowledge_cache WHERE id = 'all'").first();
  let row = await read();
  // Старий рядок (v2 або без нових полів) перебудовуємо один раз.
  if (!row || !String(row.data ?? "").startsWith(CACHE_HEAD)) {
    await rebuildKnowledgeCache(env);
    row = await read();
  }
  // Віддаємо рядок як є: без розбору й повторної серіалізації мегабайта JSON.
  const data =
    typeof row?.data === "string" && row.data.startsWith(CACHE_HEAD)
      ? row.data
      : '{"total":0,"records":[]}';
  return new Response(data, {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/** Значення для фільтрів: скільки записів має кожну мітку, місце й «стосується». */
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
  const places = await env.DB.prepare(
    "SELECT place, COUNT(*) AS count FROM knowledge GROUP BY place ORDER BY count DESC, place",
  ).all();
  const about = await env.DB.prepare(
    `SELECT value, COUNT(*) AS count FROM knowledge_label
      WHERE field = 'about' GROUP BY value ORDER BY count DESC, value`,
  ).all();
  return json({
    fields,
    kinds: kinds.results ?? [],
    focus: focus.results ?? [],
    places: places.results ?? [],
    about: about.results ?? [],
    total: (kinds.results ?? []).reduce((sum, row) => sum + row.count, 0),
  });
}

async function knowledgeGet(id, env) {
  const row = await env.DB.prepare(`SELECT ${KNOWLEDGE_COLUMNS} FROM knowledge WHERE id = ?1`)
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
  const place = PLACE_RE.test(String(data?.place ?? "")) ? data.place : "database";

  const labels = [];
  const seen = new Set();
  const source = data?.labels && typeof data.labels === "object" ? data.labels : {};
  // Старі поля «тема» / «місце» більше не приймаємо: тема прибрана,
  // місце живе у стовпці `place`.
  const legacy = new Set(["topic", "тема", "місце", "source", "place"]);
  for (const [rawField, rawValues] of Object.entries(source)) {
    const field = String(rawField).trim().slice(0, 40);
    if (!field || legacy.has(field)) continue;
    const values = Array.isArray(rawValues) ? rawValues : [rawValues];
    for (const rawValue of values) {
      let value = String(rawValue ?? "")
        .trim()
        .slice(0, 80);
      if (!value) continue;
      if (field === "about" && !ABOUT_VALUES.includes(value)) continue;
      const key = `${field}\u0000${value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      labels.push([field, value]);
    }
  }
  // «Весь проєкт» не змішується з іншими значеннями «стосується».
  const about = labels.filter(([field]) => field === "about");
  if (about.some(([, value]) => value === "whole-project") && about.length > 1) {
    for (let i = labels.length - 1; i >= 0; i -= 1) {
      const [field, value] = labels[i];
      if (field === "about" && value !== "whole-project") labels.splice(i, 1);
    }
  }

  return { title, body, kind, focus, place, labels };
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

/** `PUT /knowledge/<id>`: запис цілком — назва, тіло, тип, фокус, місце, мітки. */
async function knowledgeSave(request, env, id) {
  if (!ID_RE.test(id)) return json({ error: "bad id", id }, 400);
  const parsed = await readKnowledgeBody(request);
  if (parsed.error === "bad json") return json({ error: parsed.error }, 400);
  if (parsed.error) return json(parsed, 400);

  const exists = await env.DB.prepare("SELECT id FROM knowledge WHERE id = ?1").bind(id).first();
  if (!exists) return json({ error: "not found", id }, 404);

  const now = isoNow();
  await env.DB.prepare(
    `UPDATE knowledge SET title = ?2, body = ?3, body_bytes = ?4, kind = ?5, focus = ?6,
            place = ?7, updated_at = ?8
      WHERE id = ?1`,
  )
    .bind(
      id,
      parsed.title,
      parsed.body,
      bytesOf(parsed.body),
      parsed.kind,
      parsed.focus,
      parsed.place,
      now,
    )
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
    `INSERT INTO knowledge (id, parent_id, title, body, body_bytes, kind, focus, place, position, created_at, updated_at)
     VALUES (?1, NULL, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8, ?9)`,
  )
    .bind(
      id,
      parsed.title,
      parsed.body,
      bytesOf(parsed.body),
      parsed.kind,
      parsed.focus,
      parsed.place,
      now,
      now,
    )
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
    const row = await env.DB.prepare("SELECT COUNT(*) AS records FROM knowledge").first();
    return json({ ok: true, records: row?.records ?? 0 });
  }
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

  if (url.pathname === "/codes") return codesBatch(url, env);
  if (url.pathname === "/search") return search(url, env);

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
        "/codes?codes=A,B",
        "/search?q=",
        "/section/<code>",
        "/health",
      ],
    },
    404,
  );
}
