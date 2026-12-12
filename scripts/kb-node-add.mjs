#!/usr/bin/env node
/**
 * Додати або оновити один запис дерева знань.
 *
 *   node scripts/kb-node-add.mjs <id> <батько|-> "Назва" "текст" [позиція]
 *
 * Запис — це назва, текст і батько; глибини немає, місце в дереві — ланцюг
 * батьків. Тіло пишеться і в `kb_node`, і в `kb_node_fts`: інакше пошук бачить
 * стару версію, поки хтось не перебудує індекс.
 *
 * @module scripts/kb-node-add
 */

import { d1, isoNow } from "./lib/kb.mjs";

const [id, parent, title, body, position] = process.argv.slice(2);
if (!id || !parent || !title || body === undefined) {
  throw new Error(
    'Вжиток: node scripts/kb-node-add.mjs <id> <батько|-> "Назва" "текст" [позиція]',
  );
}

const text = `${body.trim()}\n`;
const bytes = Buffer.byteLength(text, "utf8");
if (bytes > 8192) throw new Error(`${id}: ${bytes} Б > 8192 Б — поділи запис`);

const order =
  position ??
  String(
    (
      await d1("SELECT COALESCE(MAX(position), 0) + 1 AS next FROM kb_node WHERE parent_id IS ?1", [
        parent === "-" ? null : parent,
      ])
    )[0]?.next ?? 1,
  );

await d1(
  `INSERT INTO kb_node (id, parent_id, title, body, body_bytes, position, updated_at)
   VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
   ON CONFLICT(id) DO UPDATE SET parent_id = excluded.parent_id, title = excluded.title,
     body = excluded.body, body_bytes = excluded.body_bytes, position = excluded.position,
     updated_at = excluded.updated_at`,
  [id, parent === "-" ? null : parent, title, text, bytes, Number(order), isoNow()],
);
await d1("DELETE FROM kb_node_fts WHERE id = ?1", [id]);
await d1("INSERT INTO kb_node_fts (id, title, body) VALUES (?1, ?2, ?3)", [id, title, text]);

console.log(`✓ ${id}  ${title}  ${bytes} Б`);
