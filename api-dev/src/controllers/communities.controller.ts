/**
 * Каталог спільнот і вступ одним дотиком (`docs/COMMUNITIES.md`, P4). Каталог
 * віддає лише назву, кількість людей, режим і назви фіч — без оголошення, яке
 * бачить учасник (P2). Ліміт перевіряється **до** запису: `429` каже, чия стеля
 * вичерпана, а не `500` і не тихий пропуск.
 *
 * @module api-dev/src/controllers/communities.controller
 */

import { z } from "zod";
import { DEFAULT_TENANT_KEY, parseTenantKey, tenantJoinMode } from "@wwwuabot/shared/tenants";
import { readBody } from "../shared/body";
import { readVerifiedPayload } from "../shared/identity";
import { apiLog } from "../shared/logger";
import type { Env } from "../shared/types";
import { isTenantMember, readTenantByKey } from "../services/tenants.service";
import { joinTenant, notifyTenantOwners } from "../services/tenant-entry.service";
import {
  JOIN_WINDOW_SECONDS,
  createInvite,
  joinLimit,
  listCatalog,
  recordJoinAttempt,
} from "../services/communities.service";

/** Тіло вступу: голий ключ спільноти, без `p_` — префікс належить посиланню. */
const joinBody = z.object({ key: z.string() });

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/** `GET /api/user/communities` — каталог спільнот безпечними полями. */
export async function handleCommunitiesCatalog(request: Request, env: Env): Promise<Response> {
  const payload = await readVerifiedPayload(request, env);
  if (!payload) return json({ error: "Unauthorized" }, 401);

  try {
    const communities = await listCatalog(env, payload.userId);
    return json({ ok: true, communities });
  } catch (error: unknown) {
    apiLog.error("communities catalog failed", error);
    return json({ error: "Internal error" }, 500);
  }
}

/**
 * `POST /api/user/communities/join` — вступ одним дотиком.
 *
 * `open` впускає одразу, `request` пише прохання власнику — те саме правило, що
 * й у вході за посиланням (`docs/ENTRY_MODES.md`), бо це той самий `joinTenant`.
 */
export async function handleCommunityJoin(request: Request, env: Env): Promise<Response> {
  const payload = await readVerifiedPayload(request, env);
  if (!payload) return json({ error: "Unauthorized" }, 401);

  const parsed = await readBody(request, joinBody);
  if (!parsed.ok) return parsed.response;

  const key = parseTenantKey(parsed.body.key);
  if (!key || key === DEFAULT_TENANT_KEY) return json({ error: "tenant_not_found" }, 404);

  const tenant = await readTenantByKey(env.DB, key);
  if (!tenant || tenant.status !== "active") return json({ error: "tenant_not_found" }, 404);

  if (await isTenantMember(env.DB, tenant.id, payload.userId)) {
    return json({ ok: true, status: "member", created: false, tenant: brief(tenant) });
  }

  try {
    const limited = await joinLimit(env, tenant.id, payload.userId);
    if (limited) {
      return json(
        {
          error: "join_rate_limited",
          scope: limited,
          retry_after_seconds: JOIN_WINDOW_SECONDS,
        },
        429,
      );
    }

    await recordJoinAttempt(env, tenant.id, payload.userId);
    const outcome = await joinTenant(
      env.DB,
      tenant.id,
      payload.userId,
      tenantJoinMode(tenant.join_mode),
    );
    if (outcome.status === "requested" && outcome.created) {
      await notifyTenantOwners(env, { id: tenant.id, name: tenant.name });
    }
    return json({ ok: true, ...outcome, tenant: brief(tenant) });
  } catch (error: unknown) {
    apiLog.error("community join failed", error);
    return json({ error: "Internal error" }, 500);
  }
}

/**
 * `POST /api/user/communities/invite` — новий лінк-запрошення в спільноту.
 *
 * Лінк дає **лише учасник**: зовнішній побачив би в ньому назву й отримав би
 * спосіб водити людей у чужий простір (`403 tenant_member_required`). Кожен
 * виклик — новий слот, бо один лінк закріплює одну людину (P5).
 */
export async function handleCommunityInvite(request: Request, env: Env): Promise<Response> {
  const payload = await readVerifiedPayload(request, env);
  if (!payload) return json({ error: "Unauthorized" }, 401);

  const parsed = await readBody(request, joinBody);
  if (!parsed.ok) return parsed.response;

  const key = parseTenantKey(parsed.body.key);
  if (!key || key === DEFAULT_TENANT_KEY) return json({ error: "tenant_not_found" }, 404);

  const tenant = await readTenantByKey(env.DB, key);
  if (!tenant || tenant.status !== "active") return json({ error: "tenant_not_found" }, 404);

  if (!(await isTenantMember(env.DB, tenant.id, payload.userId))) {
    return json({ error: "tenant_member_required" }, 403);
  }

  try {
    const invite = await createInvite(env, tenant, payload.userId);
    if (!invite) return json({ error: "invite_link_unavailable" }, 503);
    return json({ ok: true, key: tenant.key, ...invite });
  } catch (error: unknown) {
    apiLog.error("community invite failed", error);
    return json({ error: "Internal error" }, 500);
  }
}

function brief(tenant: { id: number; key: string; name: string }) {
  return { id: tenant.id, key: tenant.key, name: tenant.name };
}
