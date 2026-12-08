/**
 * How one document is cut into sections — one rule, two readers.
 *
 * The importer writes sections into `.local/kb/src/`, and `node scripts/kb.mjs stale` asks
 * whether a document still matches the base. If each of them guessed the cuts separately,
 * the answer would drift from the split itself: a section would "change" whenever the two
 * copies of the algorithm disagreed, not whenever the document did.
 *
 * @module scripts/lib/kb-split
 */

/** Один розділ — те, що агент читає за раз: до 8 КБ у D1, до 12 КБ — уже в R2. */
export const TARGET_BYTES = 7000;
export const HARD_BYTES = 10_000;

const bytes = (text) => Buffer.byteLength(text, "utf8");

function headingBlocks(text) {
  const lines = text.split("\n");
  const title = (lines.find((line) => line.startsWith("# ")) ?? "# Без назви").slice(2).trim();
  const blocks = [];
  let current = { heading: "", lines: [] };

  for (const line of lines) {
    if (line.startsWith("# ") || line === "") {
      if (line.startsWith("# ")) continue;
    }
    if (line.startsWith("## ")) {
      blocks.push(current);
      current = { heading: line.slice(3).trim(), lines: [] };
      continue;
    }
    current.lines.push(line);
  }
  blocks.push(current);
  return { title, blocks: blocks.filter((block) => block.lines.join("").trim()) };
}

/**
 * Один абзац — це шматок до порожнього рядка, але в словнику весь список може
 * бути одним «абзацом» на 13 КБ. Тоді ріжемо за рядками, а рядок, довший за
 * межу, — останнім засобом, по літерах: краще нерівний розділ, ніж відмова.
 */
function splitLong(text) {
  const pieces = [];
  let buffer = [];

  for (const line of text.split("\n")) {
    buffer.push(line);
    if (bytes(buffer.join("\n")) > TARGET_BYTES) {
      pieces.push(buffer.join("\n"));
      buffer = [];
    }
  }
  if (buffer.length) pieces.push(buffer.join("\n"));

  return pieces.flatMap((piece) => {
    if (bytes(piece) <= HARD_BYTES) return [piece];
    const chars = [...piece];
    const chunks = [];
    for (let i = 0; i < chars.length; i += 5000) chunks.push(chars.slice(i, i + 5000).join(""));
    return chunks;
  });
}

/** A block body too long for one section: cut at `###`, else at paragraphs. */
function cutLong(heading, body) {
  const parts = [];
  const subsections = [];
  let current = { heading: "", lines: [] };
  for (const line of body.split("\n")) {
    if (line.startsWith("### ")) {
      subsections.push(current);
      current = { heading: line.slice(4).trim(), lines: [] };
      continue;
    }
    current.lines.push(line);
  }
  subsections.push(current);

  for (const subsection of subsections) {
    const text = subsection.lines.join("\n").trim();
    if (!text) continue;
    if (bytes(text) <= HARD_BYTES) {
      parts.push({ heading: subsection.heading || heading, text });
      continue;
    }
    let buffer = [];
    const flush = () => {
      if (!buffer.length) return;
      parts.push({ heading: subsection.heading || heading, text: buffer.join("\n\n") });
      buffer = [];
    };

    for (const paragraph of text.split(/\n{2,}/)) {
      if (bytes(paragraph) > HARD_BYTES) {
        flush();
        for (const piece of splitLong(paragraph)) {
          parts.push({ heading: subsection.heading || heading, text: piece });
        }
        continue;
      }
      buffer.push(paragraph);
      if (bytes(buffer.join("\n\n")) > TARGET_BYTES) flush();
    }
    flush();
  }
  return parts;
}

/** Розділи одного документа, у тому порядку, у якому їх читає людина. */
export function splitDocument(text) {
  const { title, blocks } = headingBlocks(text);
  const sections = [];
  let group = null;

  const flush = () => {
    if (!group) return;
    const titleText =
      group.headings.length > 1
        ? `${group.headings[0]} → ${group.headings[group.headings.length - 1]}`
        : group.headings[0] || title;
    sections.push({ title: titleText, body: group.body.trim() });
    group = null;
  };

  for (const block of blocks) {
    const body = block.lines.join("\n").trim();
    const heading = block.heading || title;

    if (bytes(body) > TARGET_BYTES) {
      flush();
      for (const part of cutLong(heading, body)) {
        sections.push({ title: part.heading, body: part.text });
      }
      continue;
    }

    if (!group) group = { headings: [heading], body: "" };
    else if (bytes(group.body) + bytes(body) > TARGET_BYTES) {
      flush();
      group = { headings: [heading], body: "" };
    }
    group.body += `${group.body ? "\n\n" : ""}${body}`;
    if (group.headings[group.headings.length - 1] !== heading) group.headings.push(heading);
  }
  flush();

  // Один довгий `##`-блок ріжеться на кілька розділів з тією ж назвою; у пошуку
  // два однакові рядки не відрізнити, тож друга й наступні дістають номер.
  const seen = new Map();
  for (const section of sections) {
    const count = (seen.get(section.title) ?? 0) + 1;
    seen.set(section.title, count);
    if (count > 1) section.title = `${section.title} (частина ${count})`;
  }

  return { title, sections };
}
