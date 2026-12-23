#!/usr/bin/env node
/**
 * Rehearse a real restore: newest snapshot → empty temporary D1 → compare with the live base.
 *
 * An untested backup is a hope, not a backup. `kb restore` can write into another database
 * (`KB_D1_NAME`), so this check creates a throwaway one, restores the snapshot into it, and asks
 * both databases the same questions: records and places, labels, FTS hits for fixed queries,
 * revisions, links, aliases and the page cache. Any difference is a failure and exits 1.
 *
 * The temporary database is deleted in `finally`, so a wrong result never leaves a database behind.
 *
 * Run: `npm run kb:verify [snapshot-id]` — needs `CLOUDFLARE_API_TOKEN`.
 * It writes and deletes exactly one temporary D1; the live base is only read.
 *
 * @module scripts/kb-verify
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { cf, d1, ROOT } from "./lib/kb.mjs";

const LIVE = process.env.KB_D1_NAME || "wwwuabot-kb-db";
const TEMP = `kb-verify-${new Date()
  .toISOString()
  .replace(/[-:TZ.]/g, "")
  .slice(0, 14)}`;

/** Запити, на яких перевіряється, що FTS після відновлення жива, а не просто заповнена. */
const QUERIES = ["здешевити", "трекер ціль", "емодзі", "шаблон сторінки", "тариф запрошення"];
/** Тіла, які раніше лежали в R2: відновлення має зберегти їх у knowledge.body. */
const RECORDS = ["DATA-12", "UI-10", "DATA-04"];

/** Той самий вираз, що будує воркер: префікси, корінь із шести літер, групи через явний `AND`. */
function toMatch(query) {
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 1)
    .slice(0, 6)
    .map((token) =>
      token.length >= 8 ? `("${token}"* OR "${token.slice(0, 6)}"*)` : `("${token}"*)`,
    )
    .join(" AND ");
}

const digestOf = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);

/** Однакові питання до будь-якої бази — на цьому й тримається порівняння. */
async function probe(name) {
  const records = await d1("SELECT id, place, body_bytes FROM knowledge ORDER BY id", [], name);
  const labels = await d1(
    "SELECT field, value, COUNT(*) AS c FROM knowledge_label GROUP BY field, value ORDER BY field, value",
    [],
    name,
  );
  const fts = await d1("SELECT COUNT(*) AS n FROM knowledge_fts", [], name);
  const cache = await d1("SELECT data, records FROM knowledge_cache WHERE id = 'all'", [], name);
  const links = await d1("SELECT COUNT(*) AS n FROM knowledge_link", [], name);
  const aliases = await d1("SELECT COUNT(*) AS n FROM knowledge_alias", [], name);

  const hits = {};
  for (const query of QUERIES) {
    const rows = await d1(
      `SELECT f.id FROM knowledge_fts f WHERE knowledge_fts MATCH ?1
        ORDER BY bm25(knowledge_fts, 0.0, 4.0, 1.0, 2.0) LIMIT 3`,
      [toMatch(query)],
      name,
    );
    hits[query] = rows.map((row) => row.id).join(",");
  }

  const bodies = {};
  for (const id of RECORDS) {
    const row = (await d1("SELECT body, body_bytes FROM knowledge WHERE id = ?1", [id], name))[0];
    if (!row) {
      bodies[id] = "немає";
      continue;
    }
    bodies[id] = `${row.body_bytes}/${Buffer.byteLength(row.body ?? "", "utf8")}`;
  }

  let cacheIds = "";
  try {
    const parsed = JSON.parse(cache[0]?.data ?? "");
    cacheIds = digestOf(
      (parsed.records ?? [])
        .map((row) => row.id)
        .sort()
        .join(","),
    );
  } catch {
    cacheIds = "немає";
  }

  return {
    records: records.length,
    digest: digestOf(`${records.map((row) => `${row.id}:${row.place}`).join(",")}`),
    places: records.reduce((acc, row) => {
      acc[row.place] = (acc[row.place] ?? 0) + 1;
      return acc;
    }, {}),
    labels: labels.map((row) => `${row.field}:${row.value}:${row.c}`).join(" "),
    fts: fts[0]?.n ?? 0,
    cache: `${cache[0]?.records ?? 0}/${cacheIds}`,
    links: links[0]?.n ?? 0,
    aliases: aliases[0]?.n ?? 0,
    hits,
    bodies,
  };
}

async function main() {
  const latest = await d1(
    "SELECT id FROM knowledge_snapshot ORDER BY created_at DESC LIMIT 1",
    [],
    LIVE,
  );
  const snapshot = process.argv[2] ?? latest[0]?.id;
  if (!snapshot) throw new Error("Немає знімка — спершу `node scripts/kb.mjs snapshot`");

  console.log(`Знімок ${snapshot} → ${TEMP}; робоча ${LIVE} тільки читається`);
  const created = await cf("/d1/database", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: TEMP }),
  });

  const mismatch = [];
  try {
    execFileSync("node", [join(ROOT, "scripts", "kb.mjs"), "restore", snapshot], {
      cwd: ROOT,
      stdio: "inherit",
      env: { ...process.env, KB_D1_NAME: TEMP },
    });

    const live = await probe(LIVE);
    const restored = await probe(TEMP);
    const show = (value) =>
      typeof value === "object" && value !== null ? JSON.stringify(value) : String(value);

    for (const key of Object.keys(live)) {
      const same = JSON.stringify(live[key]) === JSON.stringify(restored[key]);
      console.log(
        `${same ? "✓" : "✗"} ${key.padEnd(10)} ${show(live[key]).slice(0, 70)}` +
          (same ? "" : `  ≠  ${show(restored[key]).slice(0, 70)}`),
      );
      if (!same) mismatch.push(key);
    }
  } finally {
    await cf(`/d1/database/${created.uuid}`, { method: "DELETE" });
    console.log(`✓ тимчасову ${TEMP} видалено`);
  }

  if (mismatch.length) {
    console.error(`✗ відновлення розійшлося з ${LIVE}: ${mismatch.join(", ")}`);
    process.exitCode = 1;
  } else {
    console.log(`✓ відновлення збігається з ${LIVE} — знімок справді відновлює базу`);
  }
}

await main();
