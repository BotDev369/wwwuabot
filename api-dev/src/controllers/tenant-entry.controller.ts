/**
 * Вхід у проєкт: стан (`mode`, `member`) і сам вступ — `docs/ENTRY_MODES.md`.
 *
 * Обидва шляхи стоять за гейтом запрошень (`shared/platform-gate.ts`):
 * безкоштовний вступ відкриває проєкт, а не продукт.
 *
 * @module api-dev/src/controllers/tenant-entry.controller
 */

import type { Env } from "../shared/types";
import { resolveEntryTenant } from "../shared/tenant";
import { joinTenant, notifyTenantOwners } from "../services/tenant-entry.service";
import { apiLog } from "../shared/logger";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function brief(tenant: { id: number; key: string; name: string }) {
  return { id: tenant.id, key: tenant.key, name: tenant.name };
}

/** `GET /api/user/tenant/entry` — проєкт за посиланням і чи я в ньому. */
export async function handleTenantEntry(request: Request, env: Env): Promise<Response> {
  const resolved = await resolveEntryTenant(request, env);
  if (!resolved.ok) return resolved.response;

  return json({
    tenant: brief(resolved.tenant),
    mode: resolved.mode,
    member: resolved.member,
    owner: resolved.owner,
  });
}

/**
 * `POST /api/user/tenant/join` — `request` не створює членства, а лише прохання;
 * повторний вступ члена — `member` без жодного запису.
 */
export async function handleTenantJoin(request: Request, env: Env): Promise<Response> {
  const resolved = await resolveEntryTenant(request, env);
  if (!resolved.ok) return resolved.response;

  const tenant = brief(resolved.tenant);
  if (resolved.member) {
    return json({ ok: true, status: "member", created: false, tenant });
  }

  try {
    const outcome = await joinTenant(env.DB, resolved.tenant.id, resolved.userId, resolved.mode);
    // Нове прохання — сигнал власнику проєкту (BACKLOG #15); повтор нічого не шле.
    if (outcome.status === "requested" && outcome.created) {
      await notifyTenantOwners(env, tenant);
    }
    return json({ ok: true, ...outcome, tenant });
  } catch (error: unknown) {
    apiLog.error("tenant join failed", error);
    return json({ ok: false, error: "Internal error" }, 500);
  }
}
