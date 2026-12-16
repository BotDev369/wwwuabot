#!/usr/bin/env node
/**
 * Перенос знань у таблицю `knowledge`: документи зі `kb_doc`/`kb_section` і
 * записи зі `kb_node`. Без прапорця — лише показує, що буде; `--apply` пише.
 *   node scripts/kb.mjs schema; node scripts/kb-knowledge.mjs [--apply]
 * Старі таблиці не чіпаються.
 * @module scripts/kb-knowledge
 */

import { d1, r2Get, isoNow } from "./lib/kb.mjs";

const APPLY = process.argv.includes("--apply");
/** D1 приймає обмежену кількість параметрів на запит; 12 рядків × 8 полів = 96. */
const ROWS_PER_INSERT = 12;

const bytes = (text) => new TextEncoder().encode(text).length;

/** Тема з домену: `UI-COLOR` → `ui-color`, `Планування` лишається як є. */
const topicOf = (domain) =>
  String(domain ?? "")
    .trim()
    .toLowerCase();

async function loadDocuments() {
  const docs = await d1(
    "SELECT id, title, domain, owner_file, status, updated_at FROM kb_doc ORDER BY domain, id",
  );
  const sections = await d1(
    "SELECT code, doc_id, title, body, r2_key, section_no FROM kb_section ORDER BY doc_id, section_no, code",
  );
  for (const row of sections) {
    if (!row.body && row.r2_key) row.body = await r2Get(row.r2_key);
  }
  const byDoc = new Map();
  for (const row of sections) {
    if (!byDoc.has(row.doc_id)) byDoc.set(row.doc_id, []);
    byDoc.get(row.doc_id).push(row);
  }

  return docs.map((doc) => {
    const parts = byDoc.get(doc.id) ?? [];
    const body = parts.map((part) => `## ${part.title}\n\n${part.body ?? ""}`).join("\n\n");
    return {
      id: doc.id,
      title: doc.title,
      body,
      kind: "fact",
      focus: 0,
      created_at: doc.updated_at,
      updated_at: doc.updated_at,
      labels: [
        ...(topicOf(doc.domain) ? [["topic", topicOf(doc.domain)]] : []),
        ["source", "document"],
        ...(doc.owner_file ? [["file", doc.owner_file]] : []),
      ],
    };
  });
}

async function loadNodes() {
  const rows = await d1(
    "SELECT id, parent_id, title, body, updated_at FROM kb_node ORDER BY position, id",
  );
  const byId = new Map(rows.map((row) => [row.id, row]));
  const rootOf = (row) => {
    let current = row;
    for (let guard = 0; current?.parent_id && guard < 32; guard += 1) {
      const parent = byId.get(current.parent_id);
      if (!parent) break;
      current = parent;
    }
    return current;
  };

  return rows.map((row) => {
    const root = rootOf(row);
    const labels = [["source", "tree"]];
    if (root?.title) labels.push(["topic", root.title.trim().toLowerCase()]);
    if (row.parent_id) labels.push(["group", row.parent_id]);
    return {
      id: row.id,
      title: row.title,
      body: row.body ?? "",
      kind: "fact",
      focus: 0,
      created_at: row.updated_at,
      updated_at: row.updated_at,
      labels,
    };
  });
}

/** Записи шматками: один запит — до 12 рядків, а не рядок на запит. */
async function insertRecords(records) {
  for (let start = 0; start < records.length; start += ROWS_PER_INSERT) {
    const chunk = records.slice(start, start + ROWS_PER_INSERT);
    const values = chunk
      .map(
        (_, i) =>
          `(?${i * 8 + 1}, ?${i * 8 + 2}, ?${i * 8 + 3}, ?${i * 8 + 4}, ?${i * 8 + 5}, ?${i * 8 + 6}, ?${i * 8 + 7}, ?${i * 8 + 8})`,
      )
      .join(", ");
    const params = chunk.flatMap((record) => [
      record.id,
      record.title,
      record.body,
      bytes(record.body),
      record.kind,
      record.focus,
      record.created_at || isoNow(),
      record.updated_at || isoNow(),
    ]);
    await d1(
      `INSERT INTO knowledge (id, title, body, body_bytes, kind, focus, created_at, updated_at)
       VALUES ${values}
       ON CONFLICT(id) DO UPDATE SET title = excluded.title, body = excluded.body,
         body_bytes = excluded.body_bytes, kind = excluded.kind, focus = excluded.focus,
         updated_at = excluded.updated_at`,
      params,
    );
  }
}

async function insertLabels(records) {
  const rows = records.flatMap((record) =>
    record.labels.map(([field, value]) => [record.id, field, String(value)]),
  );
  for (let start = 0; start < rows.length; start += ROWS_PER_INSERT) {
    const chunk = rows.slice(start, start + ROWS_PER_INSERT);
    const values = chunk.map((_, i) => `(?${i * 3 + 1}, ?${i * 3 + 2}, ?${i * 3 + 3})`).join(", ");
    await d1(
      `INSERT INTO knowledge_label (record_id, field, value) VALUES ${values}
       ON CONFLICT(record_id, field, value) DO NOTHING`,
      chunk.flat(),
    );
  }
}

async function insertSearch(records) {
  for (let start = 0; start < records.length; start += ROWS_PER_INSERT) {
    const chunk = records.slice(start, start + ROWS_PER_INSERT);
    const values = chunk
      .map((_, i) => `(?${i * 4 + 1}, ?${i * 4 + 2}, ?${i * 4 + 3}, ?${i * 4 + 4})`)
      .join(", ");
    const params = chunk.flatMap((record) => [
      record.id,
      record.title,
      record.body,
      record.labels.map(([, value]) => value).join(" "),
    ]);
    await d1(`INSERT INTO knowledge_fts (id, title, body, labels) VALUES ${values}`, params);
  }
}

const records = [...(await loadDocuments()), ...(await loadNodes())];
const documents = records.filter((record) =>
  record.labels.some(([field, value]) => field === "source" && value === "document"),
);
const nodes = records.length - documents.length;
const labels = records.reduce((sum, record) => sum + record.labels.length, 0);
const totalBytes = records.reduce((sum, record) => sum + bytes(record.body), 0);
const topics = new Set(
  records.flatMap((record) =>
    record.labels.filter(([field]) => field === "topic").map(([, value]) => value),
  ),
);
const longest = records.reduce(
  (max, record) => (bytes(record.body) > bytes(max.body) ? record : max),
  records[0],
);

console.log(
  `Записів: ${records.length} (документів ${documents.length}, дерева ${nodes}); ` +
    `міток ${labels}; тем ${topics.size}; тіл разом ${(totalBytes / 1024).toFixed(0)} КБ`,
);
console.log(`Найдовший: «${longest.title}» — ${(bytes(longest.body) / 1024).toFixed(1)} КБ`);
console.log(`Теми: ${[...topics].sort().join(", ")}`);

if (!APPLY) {
  console.log("Сухий прогін. Перенос — з прапорцем --apply.");
} else {
  await d1("DELETE FROM knowledge_fts");
  await insertRecords(records);
  await insertLabels(records);
  await insertSearch(records);
  const state = await d1(
    `SELECT (SELECT COUNT(*) FROM knowledge) AS records,
            (SELECT COUNT(*) FROM knowledge_label) AS labels,
            (SELECT COUNT(*) FROM knowledge_fts) AS search`,
  );
  console.log(`✓ перенесено: ${JSON.stringify(state[0])}`);
}
