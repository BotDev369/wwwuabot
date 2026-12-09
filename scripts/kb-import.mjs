#!/usr/bin/env node
/**
 * Import one repository document into KB sections — verbatim, split by headings.
 *
 *   node scripts/kb-import.mjs docs/TOKENS.md --doc tokens --domain UI-COLOR --tags "токени,колір"
 *
 * A document is not the unit: sections are. The importer keeps the document's own text
 * (no digest — the base must hold what the document said, or trimming the repo later
 * loses detail) and only decides where the cuts go. The cuts themselves live in
 * `scripts/lib/kb-split.mjs`, the same module `node scripts/kb.mjs stale` uses to ask
 * whether a document still matches the base.
 *
 *   - one section per `##` block, merged while under TARGET_BYTES;
 *   - a block over HARD_BYTES is split at `###`, then at paragraphs;
 *   - codes are `DOMAIN-NN`, stable across re-imports: section N of a document keeps the
 *     code it already has in D1, so publishing again never renumbers what agents cite.
 *
 * Import writes `.local/kb/src/<code>.md` (outside git); `node scripts/kb.mjs sync` publishes.
 *
 * @module scripts/kb-import
 */

import { mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { d1, ROOT } from "./lib/kb.mjs";
import { splitDocument } from "./lib/kb-split.mjs";

const SRC = join(ROOT, ".local", "kb", "src");
const CODE_RE = /^([A-Z]{2,6})-(\d{2})$/;

const bytes = (text) => Buffer.byteLength(text, "utf8");
const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

function toSections(file) {
  return splitDocument(readFileSync(join(ROOT, file), "utf8"));
}

/**
 * Код — це `PREFIX-NN`, а не `домен-NN`: домен `UI-COLOR` дає префікс `UI`, бо код
 * мусить лишатися коротким адресою (`UI-07`), а домен — це рядок фільтра.
 * Вільний номер шукається по **всіх** кодах бази: інакше два документи в одному
 * прогоні отримали б один код і другий перезаписав першого.
 */
let allCodes = null;

async function nextFreeCode(prefix) {
  if (!allCodes) {
    allCodes = new Set((await d1("SELECT code FROM kb_section")).map((row) => row.code));
    // Імпорт іде документ за документом, окремими процесами: коди, щойно записані
    // в джерело, у базі ще не видні — інакше другий документ узяв би ті самі номери.
    for (const name of readdirSync(SRC)) {
      if (!name.endsWith(".md")) continue;
      const code = readFileSync(join(SRC, name), "utf8")
        .match(/^code: (.+)$/m)?.[1]
        ?.trim();
      if (code) allCodes.add(code);
    }
  }
  let last = 0;
  for (const code of allCodes) {
    const match = code.match(CODE_RE);
    if (match && match[1] === prefix) last = Math.max(last, Number(match[2]));
  }
  for (;;) {
    last += 1;
    const code = `${prefix}-${String(last).padStart(2, "0")}`;
    if (!allCodes.has(code)) {
      allCodes.add(code);
      return code;
    }
  }
}

/** Джерело цього документа: файли, чия шапка каже `doc: <id>`. */
function clearSource(doc) {
  mkdirSync(SRC, { recursive: true });
  for (const name of readdirSync(SRC)) {
    if (!name.endsWith(".md")) continue;
    const text = readFileSync(join(SRC, name), "utf8");
    if (text.match(/^doc: (.+)$/m)?.[1]?.trim() === doc) unlinkSync(join(SRC, name));
  }
}

/**
 * Прибрати з бази розділи, яких у документі більше немає.
 *
 * Без цього коротший документ лишає по собі хвіст: пошук віддає розділ, якого
 * власник уже видалив, а агент читає не те, що є. Ревізії не чіпаємо — історія
 * це доказ змін, а не поточний стан.
 */
async function prune(doc, keep = new Set()) {
  const rows = await d1("SELECT code FROM kb_section WHERE doc_id = ?1", [doc]);
  const orphan = rows.map((row) => row.code).filter((code) => !keep.has(code));
  for (const code of orphan) {
    await d1("DELETE FROM kb_fts WHERE code = ?1", [code]);
    await d1("DELETE FROM kb_link WHERE from_code = ?1 OR to_code = ?1", [code]);
    await d1("DELETE FROM kb_alias WHERE code = ?1", [code]);
    await d1("DELETE FROM kb_section WHERE code = ?1", [code]);
    console.log(`  − ${code} прибрано з бази: розділу в документі більше немає`);
  }
  return orphan;
}

async function main() {
  const [file, ...flags] = process.argv.slice(2);
  const flag = (name) => {
    const index = flags.indexOf(`--${name}`);
    return index >= 0 ? flags[index + 1] : null;
  };
  const doc = flag("doc");
  const domain = flag("domain");
  /**
   * `--local` — знання, якого в git немає: шапка без `owner`, статус `local`.
   * Інакше `kb:stale` вважав би такий документ файлом, що зник із репо.
   */
  const local = flags.includes("--local");

  // Документ зник або розділився: його розділи прибираються без нового файлу.
  if (file === "--remove") {
    const target = flags.find((arg) => !arg.startsWith("--"));
    if (!target) throw new Error("Вжиток: node scripts/kb-import.mjs --remove <doc-id>");
    clearSource(target);
    const orphan = await prune(target);
    await d1("DELETE FROM kb_doc WHERE id = ?1", [target]);
    console.log(`✓ ${target}: прибрано ${orphan.length} розділів (ревізії лишились як історія)`);
    return;
  }

  if (!file || !doc || !domain) {
    throw new Error(
      'Вжиток: node scripts/kb-import.mjs <документ.md> --doc <id> --domain <DOMAIN> [--tags "…"]',
    );
  }

  const { title, sections } = toSections(file);
  const tags = (flag("tags") ?? "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .join(" ");
  const existing = await d1(
    "SELECT code, section_no FROM kb_section WHERE doc_id = ?1 ORDER BY section_no",
    [doc],
  );
  const prefix = domain.split("-")[0];
  const codes = [];

  clearSource(doc);

  for (const [index, section] of sections.entries()) {
    const code = existing[index]?.code ?? (await nextFreeCode(prefix));
    const body = `${section.body}\n`;
    if (bytes(body) > 12_288) throw new Error(`${code}: ${bytes(body)} Б — різати треба дрібніше`);

    const front = [
      "---",
      `code: ${code}`,
      `doc: ${doc}`,
      `doc_title: ${title}`,
      `domain: ${domain}`,
      `title: ${section.title}`,
      `tags: ${tags}`,
      ...(local ? ["status: local"] : [`owner: ${relative(ROOT, join(ROOT, file))}`]),
      `no: ${index + 1}`,
      "---",
      "",
    ].join("\n");
    writeFileSync(join(SRC, `${code}.md`), front + body);
    codes.push({ code, title: section.title, bytes: bytes(body) });
  }

  const removed = await prune(doc, new Set(codes.map((row) => row.code)));

  console.log(`✓ ${basename(file)} → ${codes.length} розділів (doc ${doc}, ${domain})`);
  for (const row of codes) {
    console.log(`  ${row.code}  ${String(row.bytes).padStart(6)} Б  ${row.title}`);
  }
  if (removed.length)
    console.log(`  документ коротшав: прибрано ${removed.length} старих розділів`);
  console.log(
    `Коди ${slug(doc)} збережені в D1 при повторному імпорті; публікація — node scripts/kb.mjs sync`,
  );
}

await main();
