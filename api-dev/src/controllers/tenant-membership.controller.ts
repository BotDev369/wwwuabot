/**
 * Членство: вихід людини й відкликання власником.
 *
 * Роль перевіряє сервер, кожна дія лишає рядок у журналі, а власника не
 * прибирають — проєкт лишився б без керівника.
 * @module api-dev/src/controllers/tenant-membership.controller
 */

import { z } from "zod";
import type { Env } from "../shared/types";
import { readBody } from "../shared/body";
import { resolveEntryTenant } from "../shared/tenant";
import {
  ensureDefaultTenant,
  isTenantOwner,
  leaveTenant,
  readTenantMemberRole,
  removeTenantMemberByOwner,
  transferOwner,
} from "../services/tenants.service";
import { DEFAULT_TENANT_KEY } from "@wwwuabot/shared/tenants";
import { parseOwnerTelegramId } from "@wwwuabot/shared/security/access";
import { recordUserEvent } from "@wwwuabot/shared/database/user-events";
import type { UserEventInput } from "@wwwuabot/shared/events";
import { apiLog } from "../shared/logger";

const removeBody = z.object({ user_id: z.number().int().positive() });
const transferBody = removeBody;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Журнал не скасовує дію: запис — доказ, а не умова. Збій D1 у ньому
 * лишає членство зміненим і пише причину в лог.
 */
async function journal(env: Env, event: UserEventInput): Promise<void> {
  try {
    await recordUserEvent(env.DB, event);
  } catch (error: unknown) {
    apiLog.error("tenant membership journal failed", error);
  }
}

/** `DELETE /api/user/tenant/leave` — вийти з проєкту, у якому я член. */
export async function handleTenantLeave(request: Request, env: Env): Promise<Response> {
  const resolved = await resolveEntryTenant(request, env);
  if (!resolved.ok) return resolved.response;
  if (resolved.tenant.key === DEFAULT_TENANT_KEY) {
    return json({ error: "cannot_leave_main" }, 409);
  }

  try {
    const mainTenantId = await ensureDefaultTenant(env.DB);
    const result = await leaveTenant(env.DB, resolved.tenant.id, resolved.userId, mainTenantId);
    if (!result.ok) {
      return json({ error: result.reason }, result.reason === "not_a_member" ? 404 : 409);
    }

    await journal(env, {
      userId: resolved.userId,
      tenantId: resolved.tenant.id,
      surface: "platform",
      kind: "request",
      action: "DELETE /api/user/tenant/leave",
      details: resolved.tenant.key,
    });
    return json({ ok: true, left: true, tenant: resolved.tenant.key });
  } catch (error: unknown) {
    apiLog.error("tenant leave failed", error);
    return json({ error: "Internal error" }, 500);
  }
}

/**
 * `DELETE /api/user/tenant/members` — власник прибирає учасника.
 *
 * `403` — дію робить не власник, `404` — ціль не член, `409` — ціль власник
 * (власника прибирають передаванням, а не видаленням) або це спроба прибрати
 * себе: для себе є вихід.
 */
export async function handleTenantMemberRemove(request: Request, env: Env): Promise<Response> {
  const resolved = await resolveEntryTenant(request, env);
  if (!resolved.ok) return resolved.response;

  const platformOwnerId = parseOwnerTelegramId(env.ADMIN_TELEGRAM_ID);
  const allowed =
    platformOwnerId === resolved.userId ||
    (await isTenantOwner(env.DB, resolved.tenant.id, resolved.userId));
  if (!allowed) return json({ error: "tenant_owner_required" }, 403);

  const parsed = await readBody(request, removeBody);
  if (!parsed.ok) return parsed.response;
  const targetId = parsed.body.user_id;

  if (targetId === resolved.userId) return json({ error: "use_leave" }, 409);

  try {
    const mainTenantId = await ensureDefaultTenant(env.DB);
    const result = await removeTenantMemberByOwner(
      env.DB,
      resolved.tenant.id,
      targetId,
      mainTenantId,
    );
    if (!result.ok) {
      return json({ error: result.reason }, result.reason === "not_a_member" ? 404 : 409);
    }

    await journal(env, {
      userId: resolved.userId,
      tenantId: resolved.tenant.id,
      surface: "platform",
      kind: "request",
      action: "DELETE /api/user/tenant/members",
      details: `user:${targetId} @ ${resolved.tenant.key}`,
    });
    await journal(env, {
      userId: targetId,
      tenantId: resolved.tenant.id,
      surface: "platform",
      kind: "request",
      action: "tenant_membership_removed",
      details: resolved.tenant.key,
    });
    return json({ ok: true, removed: true, user_id: targetId });
  } catch (error: unknown) {
    apiLog.error("tenant member remove failed", error);
    return json({ error: "Internal error" }, 500);
  }
}

/**
 * `PUT /api/user/tenant/owner` — власник передає власність учаснику.
 *
 * Гейт строгий: саме рядок `role = 'owner'` у цьому проєкті, без платформового
 * винятку — інакше адмін, який не є власником, зробив би другого власника.
 * Головний проєкт власності не має, тож там дія заборонена.
 */
export async function handleTenantOwnerTransfer(request: Request, env: Env): Promise<Response> {
  const resolved = await resolveEntryTenant(request, env);
  if (!resolved.ok) return resolved.response;
  if (resolved.tenant.key === DEFAULT_TENANT_KEY) {
    return json({ error: "cannot_transfer_main" }, 409);
  }

  const role = await readTenantMemberRole(env.DB, resolved.tenant.id, resolved.userId);
  if (role !== "owner") return json({ error: "tenant_owner_required" }, 403);

  const parsed = await readBody(request, transferBody);
  if (!parsed.ok) return parsed.response;
  const targetId = parsed.body.user_id;
  if (targetId === resolved.userId) return json({ error: "same_user" }, 409);

  try {
    const result = await transferOwner(env.DB, resolved.tenant.id, resolved.userId, targetId);
    if (!result.ok) {
      return json({ error: result.reason }, result.reason === "target_not_a_member" ? 404 : 409);
    }

    await journal(env, {
      userId: resolved.userId,
      tenantId: resolved.tenant.id,
      surface: "platform",
      kind: "request",
      action: "PUT /api/user/tenant/owner",
      details: `user:${targetId} @ ${resolved.tenant.key}`,
    });
    await journal(env, {
      userId: targetId,
      tenantId: resolved.tenant.id,
      surface: "platform",
      kind: "request",
      action: "tenant_owner_transferred",
      details: `from user:${resolved.userId} @ ${resolved.tenant.key}`,
    });
    return json({ ok: true, owner: targetId, previous: resolved.userId });
  } catch (error: unknown) {
    apiLog.error("tenant owner transfer failed", error);
    return json({ error: "Internal error" }, 500);
  }
}
