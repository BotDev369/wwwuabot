/**
 * Тіло розділу бази знань: простий markdown стає звичайною розміткою без
 * `dangerouslySetInnerHTML`. Перший `# …` повторює назву читача — його
 * пропускаємо; розділювач `|---|` задає шапку таблиці.
 *
 * @module web-admin-dev/src/pages/docs/KbBody
 */

import { Fragment, type ReactNode } from "react";

type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "para"; lines: string[] }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "code"; text: string }
  | { kind: "table"; header: string[]; rows: string[][] };

const FENCE = "```";
const HEADING = /^(#{1,6})\s+(.+)$/;
const BULLET = /^[-*]\s+(.+)$/;
const NUMBERED = /^\d+[.)]\s+(.+)$/;
const TABLE_ROW = /^\|.*\|$/;
const TABLE_SEPARATOR = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;
const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|\[([^\]]+)\]\([^()]*\))/g;

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function parseKbBody(source: string): Block[] {
  const lines = source.split("\n");
  const blocks: Block[] = [];
  for (let i = 0; i < lines.length; i += 1) lines[i] = lines[i].trimEnd();

  let index = 0;
  while (index < lines.length && lines[index].trim() === "") index += 1;
  if (index < lines.length && /^#\s+/.test(lines[index])) index += 1;

  while (index < lines.length) {
    const line = lines[index];
    if (line.trim() === "" || line.trim() === "---") {
      index += 1;
      continue;
    }

    if (line.trim().startsWith(FENCE)) {
      const body: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith(FENCE)) {
        body.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push({ kind: "code", text: body.join("\n") });
      continue;
    }

    const heading = line.match(HEADING);
    if (heading) {
      blocks.push({ kind: "heading", level: heading[1].length, text: heading[2].trim() });
      index += 1;
      continue;
    }

    if (TABLE_ROW.test(line.trim())) {
      const rows: string[][] = [];
      let header: string[] | null = null;
      while (index < lines.length && TABLE_ROW.test(lines[index].trim())) {
        const row = cells(lines[index]);
        if (TABLE_SEPARATOR.test(lines[index].trim())) {
          header ??= rows.pop() ?? null;
        } else {
          rows.push(row);
        }
        index += 1;
      }
      blocks.push({ kind: "table", header: header ?? rows.shift() ?? [], rows });
      continue;
    }

    const ordered = line.match(NUMBERED) !== null;
    if (ordered || line.match(BULLET)) {
      const items: string[] = [];
      while (index < lines.length) {
        const item = lines[index].match(ordered ? NUMBERED : BULLET);
        if (!item) break;
        items.push(item[1].trim());
        index += 1;
      }
      blocks.push({ kind: "list", ordered, items });
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length && isParagraphLine(lines[index])) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push({ kind: "para", lines: paragraph });
  }

  return blocks;
}

function isParagraphLine(line: string): boolean {
  const text = line.trim();
  return (
    text !== "" &&
    text !== "---" &&
    !text.startsWith(FENCE) &&
    !HEADING.test(text) &&
    !BULLET.test(text) &&
    !NUMBERED.test(text) &&
    !TABLE_ROW.test(text)
  );
}

function inline(text: string, key: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let order = 0;

  for (const match of text.matchAll(INLINE)) {
    const token = match[0];
    const at = match.index ?? 0;
    if (at > last) nodes.push(text.slice(last, at));

    if (token.startsWith("`")) {
      nodes.push(
        <code key={`${key}-c${order}`} className="kb-inline">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**")) {
      nodes.push(<strong key={`${key}-b${order}`}>{token.slice(2, -2)}</strong>);
    } else {
      nodes.push(
        <Fragment key={`${key}-l${order}`}>{inline(match[2], `${key}-l${order}`)}</Fragment>,
      );
    }

    last = at + token.length;
    order += 1;
  }

  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function KbBody({ text }: { text: string }) {
  return (
    <div className="kb-body">
      {parseKbBody(text).map((block, index) => {
        const key = `b${index}`;

        if (block.kind === "heading") {
          const Tag = block.level >= 3 ? "h4" : "h3";
          return (
            <Tag key={key} className="kb-heading">
              {inline(block.text, key)}
            </Tag>
          );
        }

        if (block.kind === "code") {
          return (
            <pre key={key} className="kb-pre">
              {block.text}
            </pre>
          );
        }

        if (block.kind === "list") {
          const Tag = block.ordered ? "ol" : "ul";
          return (
            <Tag key={key} className="kb-list">
              {block.items.map((item, itemIndex) => (
                <li key={`${key}-${itemIndex}`}>{inline(item, `${key}-${itemIndex}`)}</li>
              ))}
            </Tag>
          );
        }

        if (block.kind === "table") {
          return (
            <div key={key} className="kb-table-wrap">
              <table className="kb-table">
                <thead>
                  <tr>
                    {block.header.map((cell, cellIndex) => (
                      <th key={`${key}-h${cellIndex}`}>{inline(cell, `${key}-h${cellIndex}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => (
                    <tr key={`${key}-r${rowIndex}`}>
                      {row.map((cell, cellIndex) => (
                        <td key={`${key}-r${rowIndex}c${cellIndex}`}>
                          {inline(cell, `${key}-r${rowIndex}c${cellIndex}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        return (
          <p key={key} className="kb-para">
            {inline(block.lines.join(" "), key)}
          </p>
        );
      })}
    </div>
  );
}
