#!/usr/bin/env node
/**
 * Knowledge base CLI — the one command an agent needs.
 *
 *   node scripts/kb.mjs schema          apply kb/schema.sql to D1 (idempotent)
 *   node scripts/kb.mjs search "…"      prefix FTS search over the HTTP API
 *   node scripts/kb.mjs get CODE        one record, whole body
 *   node scripts/kb.mjs get A B C       several codes in one request (up to 12)
 *   node scripts/kb.mjs codes           the code registry from D1
 *   node scripts/kb.mjs stale           check the base: counts, FTS, cache, labels
 *   node scripts/kb.mjs export          rebuild the local cache in `.local/kb/sections/`
 *   node scripts/kb.mjs snapshot        dump the base to R2 and `.local/kb/export/<id>/`
 *   node scripts/kb.mjs restore [id]    replay a snapshot into KB_D1_NAME (--force)
 *
 * The base is the source of truth: one table `knowledge` with labels
 * `knowledge_label`, search `knowledge_fts` and the page cache `knowledge_cache`.
 * `.local/kb/` is only a cache that one command rebuilds.
 *
 * @module scripts/kb
 */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  d1,
  d1DatabaseId,
  isoNow,
  KNOWLEDGE_COLUMNS,
  readKbEnv,
  readRegistry,
  rebuildKnowledgeCache,
  rebuildKnowledgeFts,
  registryRecords,
  r2Get,
  r2Put,
  ROOT,
  writeRegistry,
} from "./lib/kb.mjs";
import { renderApiSections } from "./lib/api-routes.mjs";

const CACHE = join(ROOT, ".local", "kb", "sections");
const PLACES = ["github", "database"];
const KIND_VALUES = ["fact", "plan", "process"];
const ABOUT_VALUES = ["whole-project", "bot", "platform", "admin", "api"];
const D1_ROWS_PER_INSERT = 8;

async function schema() {
  const sql = readFileSync(join(ROOT, "kb", "schema.sql"), "utf8");
  const statements = sql
    .split(/;\s*\n/)
    .map((statement) => statement.trim())
    .filter((statement) => statement.replace(/^--.*$/gm, "").trim().length > 0);
  for (const statement of statements) await d1(statement);
  const target = process.env.KB_D1_NAME ?? "wwwuabot-kb-db";
  await d1DatabaseId(target);
  console.log(`✓ схема: ${statements.length} інструкцій застосовано до ${target}`);
}

async function api(path) {
  const { url, token } = readKbEnv();
  if (!url || !token) {
    throw new Error("Немає KB_URL/KB_TOKEN — спершу `node scripts/kb-deploy.mjs`");
  }
  const res = await fetch(`${url}${path}`, { headers: { authorization: `Bearer ${token}` } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path} → ${res.status} ${JSON.stringify(data)}`);
  return data;
}

async function search(query, limit) {
  const data = await api(`/search?q=${encodeURIComponent(query)}&limit=${limit}`);
  if (!data.results?.length) return console.log(`Порожньо: «${query}»`);
  for (const row of data.results) {
    console.log(`${row.code}  ${String(row.domain ?? "").padEnd(8)} ${row.title}`);
    if (row.snippet) console.log(`         ${row.snippet.replace(/\s+/g, " ")}`);
  }
  console.log(`${data.results.length} з ${data.count} — запит «${query}»`);
}

function printRecord(data) {
  console.log(`# ${data.code} · ${data.title}`);
  console.log(`${data.place} · ${data.bytes} Б · ${data.updated_at}`);
  console.log("");
  console.log(data.body);
  if (data.links?.length) console.log(`\nПов'язані: ${data.links.join(", ")}`);
}

async function get(code) {
  printRecord(await api(`/section/${encodeURIComponent(code.toUpperCase())}`));
}

/** Пачка: кілька кодів — один запит до бази замість N викликів. */
async function getBatch(codes) {
  const list = codes.map((code) => code.toUpperCase());
  const data = await api(`/codes?codes=${encodeURIComponent(list.join(","))}`);
  for (const section of data.sections) {
    printRecord(section);
    console.log("");
  }
  if (data.missing.length) console.log(`Немає в базі: ${data.missing.join(", ")}`);
  console.log(`${data.count} записів із ${data.codes.length} — пачка кодів`);
}

async function codes() {
  const rows = await d1(
    "SELECT id, title, body_bytes, place FROM knowledge ORDER BY updated_at DESC, id",
  );
  for (const row of rows) {
    console.log(
      `${String(row.id).padEnd(12)} ${String(row.place).padEnd(8)} ${String(row.body_bytes).padStart(6)} Б  ${row.title}`,
    );
  }
  console.log(`${rows.length} записів`);
}

/**
 * Стан бази: чи збігаються записи, FTS і кеш, чи мітки в межах словника,
 * чи «весь проєкт» не змішаний з іншими значеннями «стосується».
 * Exit 1, якщо є розбіжність; порожній прогін друкує один рядок.
 */
async function stale() {
  const problems = [];
  const records = await d1(
    "SELECT id, title, place, kind, focus, body_bytes FROM knowledge ORDER BY id",
  );
  const fts = await d1("SELECT COUNT(*) AS c FROM knowledge_fts");
  const cacheRow = await d1("SELECT data, records FROM knowledge_cache WHERE id = 'all'");
  const labels = await d1("SELECT record_id, field, value FROM knowledge_label");

  const total = records.length;
  if (fts[0]?.c !== total) problems.push(`FTS: ${fts[0]?.c ?? 0} рядків при ${total} записах`);
  if (!cacheRow.length) {
    problems.push("кеш: немає рядка knowledge_cache id='all'");
  } else {
    if (cacheRow[0].records !== total) {
      problems.push(`кеш: records ${cacheRow[0].records} при ${total} записах`);
    }
    let parsed = null;
    try {
      parsed = JSON.parse(cacheRow[0].data);
    } catch {
      problems.push("кеш: data не є JSON");
    }
    if (parsed) {
      if (parsed.total !== total) problems.push(`кеш: total ${parsed.total} при ${total} записах`);
      const cacheIds = new Set((parsed.records ?? []).map((row) => row.id));
      const missing = records.filter((row) => !cacheIds.has(row.id)).map((row) => row.id);
      if (missing.length) {
        problems.push(`кеш: немає ${missing.length} записів (${missing.slice(0, 5).join(", ")})`);
      }
      if ((parsed.records ?? []).length !== total) {
        problems.push(`кеш: ${(parsed.records ?? []).length} записів у data при ${total}`);
      }
    }
  }

  for (const row of records) {
    if (!PLACES.includes(row.place))
      problems.push(`${row.id}: place «${row.place}» поза словником`);
    if (!KIND_VALUES.includes(row.kind))
      problems.push(`${row.id}: kind «${row.kind}» поза словником`);
    if (!row.title) problems.push(`${row.id}: порожній title`);
  }

  const aboutByRecord = new Map();
  for (const label of labels) {
    if (label.field !== "about") continue;
    if (!ABOUT_VALUES.includes(label.value)) {
      problems.push(`${label.record_id}: about «${label.value}» поза словником`);
    }
    if (!aboutByRecord.has(label.record_id)) aboutByRecord.set(label.record_id, new Set());
    aboutByRecord.get(label.record_id).add(label.value);
  }
  for (const [id, set] of aboutByRecord) {
    if (set.has("whole-project") && set.size > 1) {
      problems.push(
        `${id}: «whole-project» змішаний з ${[...set].filter((v) => v !== "whole-project").join(", ")}`,
      );
    }
  }
  const knownIds = new Set(records.map((row) => row.id));
  for (const label of labels) {
    if (!knownIds.has(label.record_id)) {
      problems.push(`мітка ${label.record_id}/${label.field}: запису немає в knowledge`);
    }
  }

  // Реєстр кодів для гейтів без токена мусить збігатися з базою.
  const expectedRegistry = await registryRecords();
  const registryFile = readRegistry();
  if (!registryFile || !Array.isArray(registryFile.records)) {
    problems.push("реєстр: немає kb/registry.json — виконай `node scripts/kb.mjs registry`");
  } else if (JSON.stringify(registryFile.records) !== JSON.stringify(expectedRegistry)) {
    problems.push(
      "реєстр: kb/registry.json розійшовся з базою — виконай `node scripts/kb.mjs registry`",
    );
  }

  // Генеровані записи API мусять збігатися з роутером.
  for (const section of renderApiSections()) {
    const row = (await d1("SELECT title, body FROM knowledge WHERE id = ?1", [section.id]))[0];
    if (!row) {
      problems.push(`API: немає запису ${section.id}`);
    } else if (row.title !== section.title || row.body !== section.body) {
      problems.push(`API: ${section.id} розійшовся з роутером — виконай \`npm run doc:api\``);
    }
  }

  // Тіла: кожен код і кожен шлях docs/*.md ведуть у те, що існує.
  const bodies = await d1("SELECT id, body FROM knowledge ORDER BY id");
  const codeRe = /\b[A-Z]{2,6}-\d{2}\b/g;
  const docRe = /docs\/[A-Za-z0-9_./-]+\.md/g;
  for (const row of bodies) {
    const body = row.body ?? "";
    for (const match of body.matchAll(codeRe)) {
      if (!knownIds.has(match[0])) {
        problems.push(`${row.id}: згадує код ${match[0]}, якого немає в базі`);
      }
    }
    for (const match of body.matchAll(docRe)) {
      if (!existsSync(join(ROOT, match[0]))) {
        problems.push(`${row.id}: згадує ${match[0]}, а такого файлу немає`);
      }
    }
  }

  // Три файли GitHub мусять мати мета-записи place=github.
  const githubFiles = ["README.md", "CONTRIBUTING.md", "docs/PROJECT_RULES.md"];
  const github = await d1(
    `SELECT k.id AS id,
       (SELECT value FROM knowledge_label WHERE record_id = k.id AND field = 'file' ORDER BY value LIMIT 1) AS file
     FROM knowledge k WHERE k.place = 'github' ORDER BY k.id`,
  );
  const githubByFile = new Set(github.map((row) => row.file));
  for (const file of githubFiles) {
    if (!githubByFile.has(file)) problems.push(`GitHub: немає мета-запису з file=${file}`);
    else if (!existsSync(join(ROOT, file))) problems.push(`GitHub: ${file} немає в чекауті`);
  }
  for (const row of github) {
    if (!row.file) problems.push(`GitHub: запис ${row.id} без мітки file`);
    else if (!githubFiles.includes(row.file)) {
      problems.push(`GitHub: запис ${row.id} веде на зайвий файл ${row.file}`);
    }
  }

  if (problems.length) {
    console.log(`✗ База знань: ${problems.length} розбіжностей`);
    for (const line of problems) console.log(`  ${line}`);
    process.exitCode = 1;
    return;
  }
  console.log(
    `✓ База знань у нормі: ${total} записів, FTS ${fts[0].c}, кеш ${cacheRow[0].records}, міток ${labels.length}; ` +
      `реєстр, API, коди й GitHub-файли збігаються.`,
  );
}

async function exportCache() {
  const rows = await d1(`SELECT ${KNOWLEDGE_COLUMNS} FROM knowledge ORDER BY updated_at DESC, id`);
  mkdirSync(CACHE, { recursive: true });
  for (const name of readdirSync(CACHE)) {
    if (name.endsWith(".md")) unlinkSync(join(CACHE, name));
  }
  for (const row of rows) {
    const head = `---\nid: ${row.id}\ntitle: ${row.title}\nplace: ${row.place}\nkind: ${row.kind}\n---\n\n`;
    writeFileSync(join(CACHE, `${row.id}.md`), head + (row.body ?? ""));
  }
  const index = rows.map((row) => `- ${row.id} — ${row.title} (${row.body_bytes} Б)`).join("\n");
  writeFileSync(join(ROOT, ".local", "kb", "INDEX.md"), `# Записи знань\n\n${index}\n`);
  const byPlace = new Map();
  for (const row of rows) byPlace.set(row.place, [...(byPlace.get(row.place) ?? []), row]);
  const map = [...byPlace]
    .map(
      ([place, list]) =>
        `## ${place}\n\n${list.map((row) => `- ${row.id} — ${row.title}`).join("\n")}`,
    )
    .join("\n\n");
  writeFileSync(join(ROOT, ".local", "kb", "MAP.md"), `# Карта бази\n\n${map}\n`);
  console.log(`✓ кеш .local/kb: ${rows.length} записів + INDEX.md + MAP.md`);
}

async function takeSnapshot(kind) {
  const rows = await d1(`SELECT ${KNOWLEDGE_COLUMNS} FROM knowledge ORDER BY id`);
  const labels = await d1(
    "SELECT record_id, field, value FROM knowledge_label ORDER BY record_id, field, value",
  );
  const links = await d1(
    "SELECT from_code, to_code FROM knowledge_link ORDER BY from_code, to_code",
  );
  const aliases = await d1("SELECT alias, code FROM knowledge_alias ORDER BY alias");
  const stamp = isoNow().replace(/[-:.]/g, "").slice(0, 17);
  const id = `${stamp}-${kind}`;
  const jsonl = `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`;
  const bytes = Buffer.byteLength(jsonl, "utf8");
  const manifest = {
    id,
    created_at: isoNow(),
    records: rows.length,
    labels: labels.length,
    links: links.length,
    aliases: aliases.length,
    bytes,
  };
  const parts = {
    "knowledge.jsonl": [jsonl, "application/x-ndjson; charset=utf-8"],
    "labels.json": [`${JSON.stringify(labels)}\n`, "application/json; charset=utf-8"],
    "links.json": [`${JSON.stringify(links)}\n`, "application/json; charset=utf-8"],
    "aliases.json": [`${JSON.stringify(aliases)}\n`, "application/json; charset=utf-8"],
    "manifest.json": [`${JSON.stringify(manifest, null, 2)}\n`, "application/json; charset=utf-8"],
  };

  const local = join(ROOT, ".local", "kb", "export", id);
  mkdirSync(local, { recursive: true });
  for (const [name, [data, contentType]] of Object.entries(parts)) {
    await r2Put(`kb/export/${id}/${name}`, data, contentType);
    writeFileSync(join(local, name), data);
  }
  await d1(
    "INSERT INTO knowledge_snapshot (id, sections, bytes, r2_key, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
    [id, rows.length, bytes, `kb/export/${id}/knowledge.jsonl`, isoNow()],
  );
  console.log(`✓ знімок ${id}: ${rows.length} записів, ${bytes} Б (R2 + .local)`);
  return id;
}

async function insertRows(sql, rows, columns, dbName) {
  for (let start = 0; start < rows.length; start += D1_ROWS_PER_INSERT) {
    const chunk = rows.slice(start, start + D1_ROWS_PER_INSERT);
    const marks = chunk
      .map((_, r) => `(${columns.map((_, c) => `?${r * columns.length + c + 1}`).join(", ")})`)
      .join(", ");
    const params = chunk.flatMap((row) => columns.map((column) => row[column] ?? null));
    await d1(`${sql} VALUES ${marks}`, params, dbName);
  }
}

/**
 * Відновлення зі знімка: записи, мітки, зв'язки, аліаси, FTS і кеш.
 * Непорожню ціль команда замінює повністю — потрібен явний `--force`.
 */
async function restore(target, { force = false } = {}) {
  let snapshotId = target;
  if (!snapshotId) {
    const latest = await d1("SELECT id FROM knowledge_snapshot ORDER BY created_at DESC LIMIT 1");
    snapshotId = latest[0]?.id;
  }
  if (!snapshotId) {
    throw new Error("Немає жодного знімка: передай id — `node scripts/kb.mjs restore <id>`");
  }

  const local = join(ROOT, ".local", "kb", "export", snapshotId);
  const readPart = async (name) => {
    const path = join(local, name);
    if (existsSync(path)) return readFileSync(path, "utf8");
    return r2Get(`kb/export/${snapshotId}/${name}`);
  };
  const readOptional = async (name, fallback) => {
    try {
      return await readPart(name);
    } catch {
      return fallback;
    }
  };

  await schema();
  const targetName = process.env.KB_D1_NAME ?? "wwwuabot-kb-db";
  const live = await d1("SELECT COUNT(*) AS n FROM knowledge");
  const liveCount = live[0]?.n ?? 0;
  if (liveCount && !force) {
    throw new Error(
      `у ${targetName} вже ${liveCount} записів — відновлення їх замінить (\`--force\`, щоб погодитись)`,
    );
  }
  if (liveCount) console.log(`Ціль непорожня: ${liveCount} записів буде замінено знімком`);
  console.log(`Відновлення ${snapshotId} → ${targetName}`);

  const records = (await readPart("knowledge.jsonl"))
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const labels = JSON.parse(await readOptional("labels.json", "[]"));
  const links = JSON.parse(await readOptional("links.json", "[]"));
  const aliases = JSON.parse(await readOptional("aliases.json", "[]"));

  await d1("DELETE FROM knowledge_fts");
  await d1("DELETE FROM knowledge_label");
  await d1("DELETE FROM knowledge_link");
  await d1("DELETE FROM knowledge_alias");
  await d1("DELETE FROM knowledge");

  const columns = KNOWLEDGE_COLUMNS.split(", ").map((column) => column.trim());
  await insertRows(
    "INSERT OR REPLACE INTO knowledge (" + columns.join(", ") + ")",
    records,
    columns,
  );
  await insertRows("INSERT OR IGNORE INTO knowledge_label (record_id, field, value)", labels, [
    "record_id",
    "field",
    "value",
  ]);
  await insertRows("INSERT OR IGNORE INTO knowledge_link (from_code, to_code)", links, [
    "from_code",
    "to_code",
  ]);
  await insertRows("INSERT OR IGNORE INTO knowledge_alias (alias, code)", aliases, [
    "alias",
    "code",
  ]);

  await rebuildKnowledgeFts();
  await rebuildKnowledgeCache();
  await d1(
    `INSERT OR REPLACE INTO knowledge_snapshot (id, sections, bytes, r2_key, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5)`,
    [
      snapshotId,
      records.length,
      Buffer.byteLength(records.map((row) => JSON.stringify(row)).join("\n"), "utf8"),
      `kb/export/${snapshotId}/knowledge.jsonl`,
      isoNow(),
    ],
  );
  console.log(
    `✓ відновлено: ${records.length} записів, ${labels.length} міток, ${links.length} зв'язків, ${aliases.length} аліасів`,
  );
}

const [command, ...args] = process.argv.slice(2);
const limitFlag = args.indexOf("--limit");
// Значення прапорців — не слова запиту: інакше «search деплой --limit 4» шукає «деплой 4».
const positional = args.filter(
  (arg, index) => !arg.startsWith("--") && !(limitFlag >= 0 && index === limitFlag + 1),
);

try {
  if (command === "schema") await schema();
  else if (command === "search")
    await search(positional.join(" "), Number(args[limitFlag + 1]) || 8);
  else if (command === "get") {
    if (positional.length > 1) await getBatch(positional);
    else await get(positional[0] ?? "");
  } else if (command === "codes") await codes();
  else if (command === "registry") {
    const rows = await writeRegistry();
    console.log(`✓ kb/registry.json: ${rows.length} записів`);
  } else if (command === "stale") await stale();
  else if (command === "export") await exportCache();
  else if (command === "snapshot") await takeSnapshot("manual");
  else if (command === "restore") await restore(positional[0], { force: args.includes("--force") });
  else {
    console.log(
      "Вжиток: node scripts/kb.mjs " +
        "<schema|snapshot|restore|search|get|codes|registry|stale|export> [аргументи]",
    );
    process.exitCode = command ? 1 : 0;
  }
} catch (error) {
  console.error(`✗ ${error.message}`);
  process.exitCode = 1;
}
