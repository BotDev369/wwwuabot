#!/usr/bin/env node
/**
 * Knowledge base CLI — the one command an agent needs.
 *
 *   node scripts/kb.mjs schema          create tables + FTS index in D1
 *   node scripts/kb.mjs sync [dir]      publish `.local/kb/src/*.md` (default) into the base
 *   node scripts/kb.mjs search "…"      prefix FTS search over the HTTP API
 *   node scripts/kb.mjs get GATE-01     one section, whole body
 *   node scripts/kb.mjs get A B C       several codes in one request (up to 12)
 *   node scripts/kb.mjs codes           the code registry
 *   node scripts/kb.mjs stale           which docs/ files no longer match the base
 *   node scripts/kb.mjs export          rebuild the local cache in `.local/kb/sections/`
 *
 * The base is the source of truth; `.local/kb/` is a cache that one command rebuilds.
 * Section bodies never live in this repository: the repo keeps rules, the base keeps knowledge.
 *
 * @module scripts/kb
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { d1, d1DatabaseId, isoNow, r2Get, r2Put, readKbEnv, ROOT } from "./lib/kb.mjs";
import { splitDocument } from "./lib/kb-split.mjs";

const SRC = join(ROOT, ".local", "kb", "src");
const CACHE = join(ROOT, ".local", "kb", "sections");
/** Один розділ — те, що агент читає за раз: до 8 КБ у D1, до 12 КБ — уже в R2. */
const INLINE_MAX = 8192;
const HARD_MAX = 12288;
const CODE_RE = /^[A-Z]{2,6}-\d{2}$/;

const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");

function parseSection(file) {
  const text = readFileSync(file, "utf8");
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) throw new Error(`${file}: очікую шапку --- між метаданими й тілом`);

  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([a-z_]+):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  for (const key of ["code", "doc", "domain", "title"]) {
    if (!meta[key]) throw new Error(`${file}: у шапці немає «${key}»`);
  }
  if (!CODE_RE.test(meta.code)) {
    throw new Error(`${file}: код «${meta.code}» не у форматі ДОМЕН-NN (напр. GATE-01)`);
  }

  const body = `${match[2].trim()}\n`;
  const bytes = Buffer.byteLength(body, "utf8");
  if (bytes > HARD_MAX) throw new Error(`${file}: ${bytes} Б > ${HARD_MAX} Б — поділи розділ`);

  return { ...meta, body, bytes, hash: sha256(body) };
}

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

async function dumpSections() {
  const rows = await d1(
    `SELECT s.code, s.title, s.doc_id, s.body, s.body_bytes, s.hash, s.r2_key, s.section_no,
            s.tags, s.updated_at, d.domain
       FROM kb_section s JOIN kb_doc d ON d.id = s.doc_id
      ORDER BY d.domain, s.doc_id, s.section_no, s.code`,
  );
  for (const row of rows) {
    if (!row.body && row.r2_key) row.body = await r2Get(row.r2_key);
  }
  return rows;
}

async function takeSnapshot(kind) {
  const rows = await dumpSections();
  // Мілісекунди в id: знімок перед пачкою й одразу після неї інакше впав би на тій самій секунді.
  const stamp = isoNow().replace(/[-:.]/g, "").slice(0, 17);
  const id = `${stamp}-${kind}`;
  const jsonl = `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`;
  const bytes = Buffer.byteLength(jsonl, "utf8");

  /**
   * Знімок — це вся база, а не лише тіла: без `docs.json` відновлення втратило б
   * назви й домени документів, без `links.json` — зв'язки між розділами.
   */
  const docs = await d1(
    "SELECT id, title, domain, owner_file, status, created_at, updated_at FROM kb_doc ORDER BY id",
  );
  const links = await d1("SELECT from_code, to_code FROM kb_link ORDER BY from_code, to_code");
  const manifest = {
    id,
    created_at: isoNow(),
    sections: rows.length,
    docs: docs.length,
    links: links.length,
    bytes,
  };
  const parts = {
    "sections.jsonl": [jsonl, "application/x-ndjson; charset=utf-8"],
    "docs.json": [`${JSON.stringify(docs, null, 2)}\n`, "application/json; charset=utf-8"],
    "links.json": [`${JSON.stringify(links, null, 2)}\n`, "application/json; charset=utf-8"],
    "manifest.json": [`${JSON.stringify(manifest, null, 2)}\n`, "application/json; charset=utf-8"],
  };

  const local = join(ROOT, ".local", "kb", "export", id);
  mkdirSync(local, { recursive: true });
  for (const [name, [data, contentType]] of Object.entries(parts)) {
    await r2Put(`kb/export/${id}/${name}`, data, contentType);
    writeFileSync(join(local, name), data);
  }

  await d1(
    "INSERT INTO kb_snapshot (id, sections, bytes, r2_key, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
    [id, rows.length, bytes, `kb/export/${id}/sections.jsonl`, isoNow()],
  );
  console.log(
    `✓ знімок ${id}: ${rows.length} розділів, ${bytes} Б (R2 + .local, пам'ять = дві копії)`,
  );
  return id;
}

/** Гейт довговічності: пачка ≥10 розділів не публікується без знімка молодшого за 7 днів. */
async function ensureFreshSnapshot() {
  const rows = await d1("SELECT id, created_at FROM kb_snapshot ORDER BY created_at DESC LIMIT 1");
  const last = rows[0];
  const ageDays = last ? (Date.now() - Date.parse(last.created_at)) / 86_400_000 : Infinity;
  if (ageDays <= 7) return;
  console.log("Пачка ≥10 розділів, а свіжого знімка немає — роблю його ПЕРЕД публікацією.");
  await takeSnapshot("pre-batch");
}

async function sync(dir = SRC) {
  const files = readdirSync(dir)
    .filter((file) => file.endsWith(".md"))
    .sort();
  if (!files.length) throw new Error(`${dir}: немає жодного .md`);
  const sections = files.map((file) => parseSection(join(dir, file)));

  const seen = new Set();
  for (const section of sections) {
    if (seen.has(section.code)) throw new Error(`код ${section.code} повторюється`);
    seen.add(section.code);
  }

  const known = new Map(
    (await d1("SELECT code, hash, title, tags, section_no FROM kb_section")).map((row) => [
      row.code,
      row,
    ]),
  );
  // Хеш — це тіло; заголовок, теги й місце в документі теж зміст: заголовок пошук зважує,
  // а `section_no` — це порядок читання, і він міняється, коли розділ переїхав.
  const changed = sections.filter((section) => {
    const previous = known.get(section.code);
    return (
      !previous ||
      previous.hash !== section.hash ||
      previous.title !== section.title ||
      (previous.tags ?? "") !== (section.tags ?? "") ||
      Number(previous.section_no) !== Number(section.no ?? 1)
    );
  });
  console.log(`Джерело: ${sections.length} розділів; змін: ${changed.length}`);

  // Перерваний прогін міг лишити розділ без рядка FTS: тоді він є, а пошук його не бачить,
  // і `changed` його вже не назве — тіло ж не змінилося. Тому полагоджуємо такі розділи.
  const orphanFts = await d1(
    `SELECT s.code, s.title, s.tags, s.r2_key, s.body FROM kb_section s
      WHERE NOT EXISTS (SELECT 1 FROM kb_fts f WHERE f.code = s.code)`,
  );
  for (const row of orphanFts) {
    let body = row.body ?? "";
    if (!body && row.r2_key) body = await r2Get(row.r2_key);
    await d1("INSERT INTO kb_fts (code, title, body, tags) VALUES (?1, ?2, ?3, ?4)", [
      row.code,
      row.title,
      body,
      row.tags ?? "",
    ]);
  }
  if (orphanFts.length) console.log(`Полагоджено FTS для ${orphanFts.length} розділів`);

  if (changed.length >= 10) await ensureFreshSnapshot();

  const now = isoNow();
  // Документ один на багато розділів: без цієї згортки синхронізація писала б той самий рядок
  // стільки разів, скільки в документі розділів.
  const documents = new Map();
  for (const section of sections) {
    if (!documents.has(section.doc)) documents.set(section.doc, section);
  }
  for (const section of documents.values()) {
    await d1(
      `INSERT INTO kb_doc (id, title, domain, owner_file, status, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
       ON CONFLICT(id) DO UPDATE SET title = excluded.title, domain = excluded.domain,
         owner_file = excluded.owner_file, status = excluded.status, updated_at = excluded.updated_at`,
      [
        section.doc,
        section.doc_title ?? section.title,
        section.domain,
        section.owner || null,
        section.status ?? "active",
        now,
      ],
    );
  }

  for (const section of changed) {
    const previous = await d1(
      "SELECT COALESCE(MAX(rev), 0) AS rev FROM kb_revision WHERE code = ?1",
      [section.code],
    );
    const rev = (previous[0]?.rev ?? 0) + 1;
    let r2Key = null;
    if (section.bytes > INLINE_MAX) {
      r2Key = `kb/sec/${section.code}/${rev}.md`;
      await r2Put(r2Key, section.body, "text/markdown; charset=utf-8");
    }

    await d1(
      `INSERT INTO kb_section
         (code, doc_id, title, body, body_bytes, hash, r2_key, section_no, tags, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
       ON CONFLICT(code) DO UPDATE SET doc_id = excluded.doc_id, title = excluded.title,
         body = excluded.body, body_bytes = excluded.body_bytes, hash = excluded.hash,
         r2_key = excluded.r2_key, section_no = excluded.section_no, tags = excluded.tags,
         updated_at = excluded.updated_at`,
      [
        section.code,
        section.doc,
        section.title,
        r2Key ? "" : section.body,
        section.bytes,
        section.hash,
        r2Key,
        Number(section.no ?? 1),
        section.tags ?? "",
        now,
      ],
    );
    await d1(
      `INSERT INTO kb_revision (code, rev, title, body, note, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
      [section.code, rev, section.title, section.body, section.note ?? null, now],
    );
    await d1("DELETE FROM kb_fts WHERE code = ?1", [section.code]);
    await d1("INSERT INTO kb_fts (code, title, body, tags) VALUES (?1, ?2, ?3, ?4)", [
      section.code,
      section.title,
      section.body,
      section.tags ?? "",
    ]);

    await d1("DELETE FROM kb_link WHERE from_code = ?1", [section.code]);
    const targets = new Set(
      [...section.body.matchAll(/kb:([A-Z]{2,6}-\d{2})/g)]
        .map((match) => match[1])
        .filter((code) => code !== section.code),
    );
    for (const target of targets) {
      await d1("INSERT OR IGNORE INTO kb_link (from_code, to_code) VALUES (?1, ?2)", [
        section.code,
        target,
      ]);
    }

    console.log(
      `  ${section.code}  ${section.title}  ${section.bytes} Б  rev ${rev}${r2Key ? " → R2" : ""}`,
    );
  }

  // Знімок потрібен не лише після запису: прибирання розділів (коротший документ)
  // змінює стан бази повз sync, тож розбіжність кількости з останнім знімком — теж привід.
  const latest = await d1("SELECT sections FROM kb_snapshot ORDER BY created_at DESC LIMIT 1");
  const live = await d1("SELECT COUNT(*) AS n FROM kb_section");
  const drifted = latest[0]?.sections !== (live[0]?.n ?? 0);

  if (changed.length || drifted) await takeSnapshot("post-sync");
  else console.log("Змін немає — знімок не потрібен, база й кеш уже збігаються.");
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
    const score = typeof row.score === "number" ? row.score.toFixed(2) : "—";
    console.log(`${row.code}  ${String(row.domain).padEnd(8)} ${row.title}  [${score}]`);
    if (row.snippet) console.log(`         ${row.snippet.replace(/\s+/g, " ")}`);
  }
  console.log(`${data.results.length} з ${data.count} — запит «${query}»`);
}

function printSection(data) {
  console.log(`# ${data.code} · ${data.title}`);
  console.log(`${data.domain} · doc ${data.doc_id} · ${data.bytes} Б · ${data.updated_at}`);
  console.log("");
  console.log(data.body);
  if (data.links.length) console.log(`\nПов'язані: ${data.links.join(", ")}`);
}

async function get(code) {
  printSection(await api(`/section/${encodeURIComponent(code.toUpperCase())}`));
}

/** Пачка: кілька кодів — один запит до бази замість N викликів. */
async function getBatch(codes) {
  const list = codes.map((code) => code.toUpperCase());
  const data = await api(`/codes?codes=${encodeURIComponent(list.join(","))}`);
  for (const section of data.sections) {
    printSection(section);
    console.log("");
  }
  if (data.missing.length) console.log(`Немає в базі: ${data.missing.join(", ")}`);
  console.log(`${data.count} розділів із ${data.codes.length} — пачка кодів`);
}

async function codes() {
  const rows = await d1(
    `SELECT s.code, s.title, s.body_bytes, d.domain
       FROM kb_section s JOIN kb_doc d ON d.id = s.doc_id
      ORDER BY d.domain, s.doc_id, s.section_no, s.code`,
  );
  for (const row of rows) {
    console.log(`${row.code.padEnd(9)} ${String(row.body_bytes).padStart(6)} Б  ${row.title}`);
  }
  console.log(`${rows.length} розділів`);
}

async function exportCache() {
  const rows = await dumpSections();
  mkdirSync(CACHE, { recursive: true });
  for (const row of rows) {
    const head = `---\ncode: ${row.code}\ndoc: ${row.doc_id}\ndomain: ${row.domain}\ntitle: ${row.title}\n---\n\n`;
    writeFileSync(join(CACHE, `${row.code}.md`), head + row.body);
  }
  const index = rows.map((row) => `- ${row.code} — ${row.title} (${row.body_bytes} Б)`).join("\n");
  writeFileSync(join(ROOT, ".local", "kb", "INDEX.md"), `# Коди розділів\n\n${index}\n`);
  const byDomain = new Map();
  for (const row of rows) byDomain.set(row.domain, [...(byDomain.get(row.domain) ?? []), row]);
  const map = [...byDomain]
    .map(
      ([domain, list]) =>
        `## ${domain}\n\n${list.map((row) => `- ${row.code} — ${row.title}`).join("\n")}`,
    )
    .join("\n\n");
  writeFileSync(join(ROOT, ".local", "kb", "MAP.md"), `# Карта бази\n\n${map}\n`);
  console.log(`✓ кеш .local/kb: ${rows.length} розділів + INDEX.md + MAP.md`);
}

/**
 * Чи ще збігається база з документами в репо.
 *
 * Імпорт — це свідомий крок, а правка файлу в git — ні: без цієї команди база
 * старіла б мовчки, і агент читав би давно змінений абзац як чинний. Перевірка
 * ріже документ тим самим кодом, що й імпорт, і порівнює кожен розділ із D1:
 * тому вона бачить не лише «файл новіший», а й що саме змінилося.
 */
async function stale() {
  const rows = await d1(
    `SELECT s.code, s.doc_id, s.section_no, s.title, s.hash, d.owner_file, d.domain, d.status
       FROM kb_section s JOIN kb_doc d ON d.id = s.doc_id
      ORDER BY s.doc_id, s.section_no, s.code`,
  );
  const byDoc = new Map();
  for (const row of rows) {
    if (!byDoc.has(row.doc_id)) byDoc.set(row.doc_id, []);
    byDoc.get(row.doc_id).push(row);
  }

  /** Файли, які в репо живуть навмисно: інструкція до самої бази. */
  const REPO_ONLY = new Set(["docs/KB.md"]);
  // Дві різні хвороби виглядають однаково: власник переписав текст — чи документ зайшов
  // старішим різачем, і межі розділів інші. Це вирішує порівняння всього тексту, тому
  // вони й лежать нарізно: перше треба перечитати очима, друге — просто перезібрати.
  const text = [];
  const layout = [];
  const partial = [];
  const gone = [];
  const fresh = [];
  /**
   * Знанання без файлу в git: шапка каже `status: local`, і власника в репо немає.
   * Звіряти його нема з чим, і мовчазний пропуск звів би його з «невідомо звідки»,
   * тому такі документи рахуються й друкуються окремим рядком.
   */
  let localDocs = 0;
  let textDocs = 0;
  let layoutDocs = 0;
  let partialDocs = 0;
  const norm = (value) => value.replace(/\s+/g, " ").trim();

  for (const [doc, list] of byDoc) {
    const owner = list[0].owner_file;
    const found = [];
    let split = null;
    if (list[0].status === "local") {
      localDocs += 1;
    } else if (!owner) {
      gone.push(`  ${doc}: у базі без owner_file — звідки взято, невідомо`);
    } else {
      const path = join(ROOT, owner);
      if (!existsSync(path)) {
        gone.push(`  ${owner} → ${doc}: файлу немає, а ${list.length} розділів у базі лишились`);
      } else {
        split = splitDocument(readFileSync(path, "utf8"));
        const { sections } = split;
        for (const [index, section] of sections.entries()) {
          const have = list.find((row) => Number(row.section_no) === index + 1);
          if (!have) {
            found.push(
              `  ${owner}: з'явився розділ ${index + 1} «${section.title}» — у базі його немає`,
            );
            continue;
          }
          // Тіло, яке бачить база, — це те, що лишилось після trim: різач може віддати
          // шматок із пробілом на краю, і без trim хеш розійшовся б на самому пробілі.
          const body = `${section.body.trim()}\n`;
          if (have.hash !== sha256(body)) {
            found.push(
              `  ${owner}: розділ ${index + 1} «${section.title}» — тіло в файлі інше (${have.code})`,
            );
          } else if (have.title !== section.title) {
            found.push(
              `  ${owner}: розділ ${index + 1} — заголовок став «${section.title}» (${have.code})`,
            );
          }
        }
        for (const row of list) {
          if (Number(row.section_no) <= sections.length) continue;
          found.push(
            `  ${owner}: у базі лишився ${row.code} «${row.title}» — у файлі цього розділу немає`,
          );
        }
      }
    }
    if (!found.length || !split) continue;

    const stored = await d1(
      "SELECT body, r2_key FROM kb_section WHERE doc_id = ?1 ORDER BY section_no, code",
      [doc],
    );
    for (const row of stored) {
      if (!row.body && row.r2_key) row.body = await r2Get(row.r2_key);
    }
    const fileSections = split.sections;
    const storedText = norm(stored.map((row) => row.body ?? "").join("\n"));
    const fileText = norm(fileSections.map((section) => section.body).join("\n"));
    if (storedText === fileText) {
      layoutDocs += 1;
      layout.push(
        `  ${owner} (${doc}, ${list[0].domain}): ${fileSections.length} розділів у файлі, ` +
          `${list.length} у базі — текст той самий`,
      );
    } else if (fileText.startsWith(storedText)) {
      // База містить початок файлу й обривається — це не правка, а імпорт, що не доїхав
      // (або дописаний абзац у кінці): перші розділи збігаються, далі порожньо.
      partialDocs += 1;
      partial.push(
        `  ${owner} (${doc}, ${list[0].domain}): у базі ${list.length} розділів, ` +
          `у файлі ${fileSections.length} — початок збігається`,
      );
    } else {
      textDocs += 1;
      text.push(...found);
    }
  }

  // Новий файл у docs/ ніхто не імпортував — це теж дрейф, лише іншого роду.
  const owners = new Set(rows.map((row) => row.owner_file).filter(Boolean));
  for (const name of readdirSync(join(ROOT, "docs"))) {
    if (!name.endsWith(".md") || REPO_ONLY.has(`docs/${name}`)) continue;
    if (owners.has(`docs/${name}`)) continue;
    fresh.push(`  docs/${name}: у базі немає — спершу node scripts/kb-import.mjs docs/${name}`);
  }

  const localNote = localDocs ? ` (${localDocs} локальних без файлу)` : "";

  if (!text.length && !layout.length && !partial.length && !gone.length && !fresh.length) {
    console.log(`✓ ${byDoc.size - localDocs} документів збігаються з базою${localNote}`);
    return;
  }

  const section = (heading, lines, hint) => {
    if (!lines.length) return;
    console.log(heading);
    console.log(lines.join("\n"));
    if (hint) console.log(hint);
    console.log("");
  };
  section(
    "Текст у файлі інший, ніж у базі:",
    text,
    "  Полагодити: `node scripts/kb-import.mjs <файл> --doc <id> --domain <DOMAIN>`, потім `node scripts/kb.mjs sync`.",
  );
  section(
    "Текст той самий, межі розділів інші:",
    layout,
    "  Це документ, розібраний старішим різачем — імпорт перенесе його на поточний, без правок тексту.",
  );
  section(
    "Текст у базі обривається — файл довший:",
    partial,
    "  Переімпорт допише решту; коди наявних розділів не зміняться.",
  );
  section(
    "Файлу немає, а розділи в базі лишились:",
    gone,
    "  Прибрати: `node scripts/kb-import.mjs --remove <doc-id>`.",
  );
  section("Файл є, у базі його немає:", fresh);

  const total = textDocs + layoutDocs + partialDocs + gone.length + fresh.length;
  console.log(`Розійшлися ${total} з ${byDoc.size} документів бази:`);
  console.log(
    `  текст змінено — ${textDocs}, розкладка інша — ${layoutDocs}, ` +
      `обірвано в базі — ${partialDocs}`,
  );
  if (gone.length) console.log(`  файлу немає — ${gone.length}`);
  if (fresh.length) console.log(`  не імпортовано — ${fresh.length}`);
  if (localDocs) console.log(`  локальних без файлу — ${localDocs} (не звіряються, це норма)`);
  process.exitCode = 1;
}

/**
 * Відновлення зі знімка: схема, документи, розділи, FTS, посилання.
 *
 * Це не `sync` із кешу: знімок — те, що база віддавала в момент знімка, тож
 * відновлення перевіряє саме пам'ять, а не джерело в `.local/`.
 *
 * Непорожню ціль команда замінює повністю: інакше в ній лишились би розділи
 * і документи, яких у знімку немає, і «відновлено» означало б «змішано».
 * Через це потрібен явний `--force`.
 */
async function restore(target, { force = false } = {}) {
  // У порожній базі таблиці знімків ще немає — питаємо її лише коли id не задано.
  let snapshotId = target;
  if (!snapshotId) {
    const latest = await d1("SELECT id FROM kb_snapshot ORDER BY created_at DESC LIMIT 1");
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
  const live = await d1("SELECT COUNT(*) AS n FROM kb_section");
  const liveCount = live[0]?.n ?? 0;
  if (liveCount && !force) {
    throw new Error(
      `у ${targetName} вже ${liveCount} розділів — відновлення їх замінить (${"`--force`"}, щоб погодитись)`,
    );
  }
  if (liveCount) console.log(`Ціль непорожня: ${liveCount} розділів буде замінено знімком`);
  console.log(`Відновлення ${snapshotId} → ${targetName}`);

  const lines = (await readPart("sections.jsonl")).split("\n").filter(Boolean);
  const sections = lines.map((line) => JSON.parse(line));
  let docs = JSON.parse(await readOptional("docs.json", "[]"));
  const links = JSON.parse(await readOptional("links.json", "[]"));

  // Старий знімок без `docs.json`: документ збирається з його розділів.
  if (!docs.length) {
    const seen = new Map();
    for (const section of sections) {
      if (seen.has(section.doc_id)) continue;
      seen.set(section.doc_id, {
        id: section.doc_id,
        title: section.title,
        domain: section.domain,
        owner_file: null,
        status: "active",
        created_at: section.updated_at,
        updated_at: section.updated_at,
      });
    }
    docs = [...seen.values()];
  }

  // Повна заміна, а не домішування: у базі не має лишитись нічого, чого немає в знімку.
  await d1("DELETE FROM kb_fts");
  await d1("DELETE FROM kb_link");
  await d1("DELETE FROM kb_section");
  await d1("DELETE FROM kb_doc");

  for (const doc of docs) {
    await d1(
      `INSERT OR REPLACE INTO kb_doc (id, title, domain, owner_file, status, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
      [doc.id, doc.title, doc.domain, doc.owner_file, doc.status, doc.created_at, doc.updated_at],
    );
  }

  for (const section of sections) {
    await d1(
      `INSERT OR REPLACE INTO kb_section
         (code, doc_id, title, body, body_bytes, hash, r2_key, section_no, tags, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
      [
        section.code,
        section.doc_id,
        section.title,
        section.body ?? "",
        section.body_bytes,
        section.hash ?? sha256(section.body ?? ""),
        section.r2_key ?? null,
        section.section_no ?? 1,
        section.tags ?? "",
        section.updated_at,
      ],
    );
    await d1("INSERT INTO kb_fts (code, title, body, tags) VALUES (?1, ?2, ?3, ?4)", [
      section.code,
      section.title,
      section.body ?? "",
      section.tags ?? "",
    ]);
  }

  // Старий знімок без `links.json`: зв'язки збираються з посилань `kb:CODE` у тілах.
  const pairs = links.length
    ? links
    : sections.flatMap((section) =>
        [...(section.body ?? "").matchAll(/kb:([A-Z]{2,6}-\d{2})/g)]
          .map((match) => ({ from_code: section.code, to_code: match[1] }))
          .filter((pair) => pair.to_code !== section.code),
      );
  for (const pair of pairs) {
    await d1("INSERT OR IGNORE INTO kb_link (from_code, to_code) VALUES (?1, ?2)", [
      pair.from_code,
      pair.to_code,
    ]);
  }

  await d1(
    `INSERT OR REPLACE INTO kb_snapshot (id, sections, bytes, r2_key, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5)`,
    [
      snapshotId,
      sections.length,
      Buffer.byteLength(lines.join("\n"), "utf8"),
      `kb/export/${snapshotId}/sections.jsonl`,
      isoNow(),
    ],
  );

  const bodies = sections.filter((section) => section.r2_key).length;
  console.log(
    `✓ відновлено: ${sections.length} розділів, ${docs.length} документів, ${pairs.length} зв'язків` +
      `, ${bodies} тіл у R2`,
  );
}

const [command, ...args] = process.argv.slice(2);
const limitFlag = args.indexOf("--limit");
// Значення прапорців — не слова запиту: інакше «search деплой --limit 4» шукає «деплой 4».
// Без `--limit` (limitFlag = -1) не відкидається нічого: інакше зникав перший аргумент.
const positional = args.filter(
  (arg, index) => !arg.startsWith("--") && !(limitFlag >= 0 && index === limitFlag + 1),
);

try {
  if (command === "schema") await schema();
  else if (command === "sync") await sync(positional[0] ?? SRC);
  else if (command === "search")
    await search(positional.join(" "), Number(args[limitFlag + 1]) || 8);
  else if (command === "get") {
    if (positional.length > 1) await getBatch(positional);
    else await get(positional[0] ?? "");
  } else if (command === "codes") await codes();
  else if (command === "stale") await stale();
  else if (command === "export") await exportCache();
  else if (command === "snapshot") await takeSnapshot("manual");
  else if (command === "restore") await restore(positional[0], { force: args.includes("--force") });
  else {
    console.log(
      "Вжиток: node scripts/kb.mjs " +
        "<schema|sync|snapshot|restore|search|get|codes|stale|export> [аргументи]",
    );
    process.exitCode = command ? 1 : 0;
  }
} catch (error) {
  console.error(`✗ ${error.message}`);
  process.exitCode = 1;
}
