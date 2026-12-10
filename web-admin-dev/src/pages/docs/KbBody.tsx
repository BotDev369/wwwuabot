/**
 * Тіло розділу бази знань: простий markdown стає звичайною розміткою.
 * Заголовки, абзаци, списки, блоки коду, жирний текст і код у рядку — без
 * `dangerouslySetInnerHTML`: текст із бази ніколи не стає розміткою.
 *
 * @module web-admin-dev/src/pages/docs/KbBody
 */

import { Fragment, type ReactNode } from "react";

type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "para"; lines: string[] }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "code"; text: string };

const FENCE = "```";
const HEADING = /^(#{1,6})\s+(.+)$/;
const BULLET = /^[-*]\s+(.+)$/;
const NUMBERED = /^\d+[.)]\s+(.+)$/;
const LINK = /\[([^\]]+)\]\((?:[^()]*)\)/g;

/** Розбір тексту на блоки. Markdown-таблиць і цитат база не містить. */
function parseKbBody(source: string): Block[] {
  const lines = source.split("\n").map((line) => line.trimEnd());
  const blocks: Block[] = [];

  // Перший заголовок `# …` повторює назву, яку вже показав читач, — пропускаємо.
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
  return (
    line.trim() !== "" &&
    line.trim() !== "---" &&
    !line.trim().startsWith(FENCE) &&
    !HEADING.test(line) &&
    !BULLET.test(line) &&
    !NUMBERED.test(line)
  );
}

/** Посилання лишає лише підпис: шляхів усередині бази читач не відкриває. */
function plainText(text: string, key: string): ReactNode[] {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((chunk, index) => {
      const bold = chunk.match(/^\*\*([^*]+)\*\*$/);
      if (bold) return <strong key={`${key}-b${index}`}>{bold[1]}</strong>;
      return chunk.replace(LINK, "$1");
    });
}

function inline(text: string, key: string): ReactNode[] {
  return text
    .split(/(`[^`]+`)/g)
    .filter(Boolean)
    .map((chunk, index) => {
      const code = chunk.match(/^`([^`]+)`$/);
      if (code) {
        return (
          <code key={`${key}-c${index}`} className="kb-inline">
            {code[1]}
          </code>
        );
      }
      return <Fragment key={`${key}-t${index}`}>{plainText(chunk, `${key}-${index}`)}</Fragment>;
    });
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

        return (
          <p key={key} className="kb-para">
            {inline(block.lines.join(" "), key)}
          </p>
        );
      })}
    </div>
  );
}
