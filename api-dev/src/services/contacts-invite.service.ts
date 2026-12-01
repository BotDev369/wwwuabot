/**
 * Слот запрошення в спільноту (`docs/COMMUNITIES.md`, P5): контакт із кодом і
 * `tenant_id`, без імені — не людина, а лінк. Код новий на кожен виклик: один
 * лінк закріплює **одну** людину, тож перевикористаний код мовчки не впустив
 * би другого друга.
 *
 * @module api-dev/src/services/contacts-invite
 */

import { ensureTables } from "@wwwuabot/shared/database/ensure-tables";
import { inviteCodeFromToken } from "@wwwuabot/shared/contacts";
import { formatSqliteDatetime } from "@wwwuabot/shared/utils/datetime";
import type { Env } from "../shared/types";

/** Скільки разів пробувати інший код, якщо цей уже зайнятий (UNIQUE). */
const MAX_CODE_ATTEMPTS = 4;

/** Випадковий токен коду — латиниця й цифри, рівно ті, що приймає Telegram. */
function randomToken(length = 8): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => (byte % 36).toString(36)).join("");
}

/** Створити слот і повернути його код; `null` — не вдалося (база, коди). */
export async function createInviteSlot(
  env: Env,
  ownerId: number,
  tenantId: number,
): Promise<{ code: string } | null> {
  await ensureTables(env.DB, ["contacts"]);
  const now = formatSqliteDatetime();

  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
    const code = inviteCodeFromToken(randomToken());
    if (!code) continue;

    try {
      await env.DB.prepare(
        `INSERT INTO contacts (owner_id, name, tags, notes, code, tenant_id, created_at, updated_at)
         VALUES (?, '', '[]', '', ?, ?, ?, ?)`,
      )
        .bind(ownerId, code, tenantId, now, now)
        .run();
      return { code };
    } catch (e: unknown) {
      // Повторюємо лише тоді, коли зайнятий саме код (UNIQUE): інша відмова не
      // стане кращою з новим кодом.
      if (!/UNIQUE|constraint/i.test(e instanceof Error ? e.message : String(e))) return null;
    }
  }

  return null;
}
