#!/usr/bin/env node
/**
 * Показати дерево знань із D1.
 *
 *   node scripts/kb-tree.mjs            усе дерево
 *   node scripts/kb-tree.mjs <id>       один запис із його гілкою
 *
 * Дерево — одна таблиця `kb_node`: запис має назву, текст і батька.
 * Глибина не обмежена, тому обхід рекурсивний, а не за номерами рівнів.
 *
 * @module scripts/kb-tree
 */

import { d1 } from "./lib/kb.mjs";

const rows = await d1(
  "SELECT id, parent_id, title, body_bytes, position FROM kb_node ORDER BY position, id",
);
const children = new Map();
for (const row of rows) {
  const key = row.parent_id ?? "";
  if (!children.has(key)) children.set(key, []);
  children.get(key).push(row);
}

const [start] = process.argv.slice(2);

function print(parent, depth) {
  for (const row of children.get(parent) ?? []) {
    console.log(`${"  ".repeat(depth)}${row.title}  (${row.body_bytes} Б)`);
    print(row.id, depth + 1);
  }
}

if (start) {
  const row = rows.find((item) => item.id === start);
  if (!row) {
    console.error(`✗ запису «${start}» немає`);
    process.exitCode = 1;
  } else {
    console.log(row.title);
    print(row.id, 1);
  }
} else {
  print("", 0);
  console.log(`\n${rows.length} записів`);
}
