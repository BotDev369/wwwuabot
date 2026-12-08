#!/usr/bin/env node
/**
 * Rehearse a real restore: newest snapshot → empty temporary D1 → compare with the live base.
 *
 * An untested backup is a hope, not a backup. `kb restore` can write into another database
 * (`KB_D1_NAME`), so this check creates a throwaway one, restores the snapshot into it, and asks
 * both databases the same questions: codes, domains, document count, FTS hits for fixed queries,
 * links and the byte size of the bodies kept in R2. Any difference is a failure and exits 1.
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
import { cf, d1, r2Get, ROOT } from "./lib/kb.mjs";

const LIVE = process.env.KB_D1_NAME || "wwwuabot-kb-db";
const TEMP = `kb-verify-${new Date()
  .toISOString()
  .replace(/[-:TZ.]/g, "")
  .slice(0, 14)}`;

/** Запити, на яких перевіряється, що FTS після відновлення жива, а не просто заповнена. */
const QUERIES = ["здешевити", "трекер ціль", "емодзі", "шаблон сторінки", "тариф запрошення"];
/** Тіла, які лежать не в D1, а в R2: відновлення має зберегти покажчик, а не копію. */
const BODIES = ["DATA-12", "UI-10", "DATA-04"];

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

/** Однакові питання до будь-якої бази — на цьому й тримається порівняння. */
async function probe(name) {
  const codes = await d1("SELECT code FROM kb_section ORDER BY code", [], name);
  const domains = await d1(
    `SELECT d.domain, COUNT(*) AS n FROM kb_section s JOIN kb_doc d ON d.id = s.doc_id
      GROUP BY d.domain ORDER BY d.domain`,
    [],
    name,
  );
  const docs = await d1("SELECT COUNT(*) AS n FROM kb_doc", [], name);
  const fts = await d1("SELECT COUNT(*) AS n FROM kb_fts", [], name);
  const links = await d1("SELECT COUNT(*) AS n FROM kb_link", [], name);

  const hits = {};
  for (const query of QUERIES) {
    const rows = await d1(
      `SELECT s.code FROM kb_fts f JOIN kb_section s ON s.code = f.code
        WHERE kb_fts MATCH ?1 ORDER BY bm25(kb_fts, 0.0, 4.0, 1.0, 2.0) LIMIT 3`,
      [toMatch(query)],
      name,
    );
    hits[query] = rows.map((row) => row.code).join(",");
  }

  const bodies = {};
  for (const code of BODIES) {
    const row = (
      await d1("SELECT r2_key, body, body_bytes FROM kb_section WHERE code = ?1", [code], name)
    )[0];
    if (!row) {
      bodies[code] = "немає";
      continue;
    }
    let text = row.body ?? "";
    if (!text && row.r2_key) text = await r2Get(row.r2_key);
    bodies[code] = `${row.body_bytes}/${Buffer.byteLength(text, "utf8")}`;
  }

  return {
    sections: codes.length,
    digest: createHash("sha256")
      .update(codes.map((row) => row.code).join(","))
      .digest("hex")
      .slice(0, 16),
    domains: domains.map((row) => `${row.domain}:${row.n}`).join(" "),
    docs: docs[0].n,
    fts: fts[0].n,
    links: links[0].n,
    hits,
    bodies,
  };
}

async function main() {
  const latest = await d1("SELECT id FROM kb_snapshot ORDER BY created_at DESC LIMIT 1", [], LIVE);
  const snapshot = process.argv[2] ?? latest[0]?.id;
  if (!snapshot) throw new Error("Немає знімка — спершу `node scripts/kb.mjs snapshot`");

  console.log(`Знімок ${snapshot} → ${TEMP}; робоча ${LIVE} тільки читається`);
  const created = await cf("/d1/database", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: TEMP }),
  });

  let mismatch = [];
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
        `${same ? "✓" : "✗"} ${key.padEnd(8)} ${show(live[key]).slice(0, 70)}` +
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
