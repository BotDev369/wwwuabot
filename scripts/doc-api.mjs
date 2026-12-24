#!/usr/bin/env node
/**
 * Оновлює записи `API-01` і `API-09` у базі знань D1 із роутера `api-dev`
 * (див. `scripts/lib/api-routes.mjs`).
 *
 * Реєстр ендпоїнтів не тримають руками: він бреше першим. Тому список збирається
 * з коду, а `npm run doc:api` вносить його в базу — без файла в git. `kb:stale`
 * падає, якщо записи розійшлися з кодом, тож забути перегенерувати не вийде.
 *
 * Запуск: `npm run doc:api` (після нової або зміненої адреси). Потрібні
 * `CLOUDFLARE_API_TOKEN` і `CLOUDFLARE_ACCOUNT_ID`.
 *
 * @module scripts/doc-api
 */

import { d1, isoNow, rebuildKnowledgeCache, syncKnowledgeFts, writeRegistry } from "./lib/kb.mjs";
import { renderApiSections } from "./lib/api-routes.mjs";

try {
  const sections = renderApiSections();
  const now = isoNow();
  let routes = 0;
  for (const section of sections) {
    const existing = await d1("SELECT id FROM knowledge WHERE id = ?1", [section.id]);
    if (!existing.length) throw new Error(`Немає запису ${section.id} — спершу міграція бази`);
    const bytes = Buffer.byteLength(section.body, "utf8");
    await d1(
      "UPDATE knowledge SET title = ?2, body = ?3, body_bytes = ?4, updated_at = ?5 WHERE id = ?1",
      [section.id, section.title, section.body, bytes, now],
    );
    await d1(
      "INSERT OR IGNORE INTO knowledge_label (record_id, field, value) VALUES (?1, 'about', 'api')",
      [section.id],
    );
    const labels = await d1(
      "SELECT value FROM knowledge_label WHERE record_id = ?1 ORDER BY field, value",
      [section.id],
    );
    await syncKnowledgeFts(
      undefined,
      section.id,
      section.title,
      section.body,
      labels.map((label) => label.value),
    );
    routes += (section.body.match(/^\| `[A-Z]+` \|/gm) ?? []).length;
  }
  await rebuildKnowledgeCache();
  await writeRegistry();
  console.log(`✓ API-01, API-09 оновлено в базі: ${routes} шляхів; kb/registry.json переписано.`);
} catch (error) {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
