/**
 * Тариф учасника проєкту — дія власника (D42).
 *
 * Дозвіл — рядок `tenant_members.role = 'owner'` того самого проєкту; не-власник
 * дістає `403`, ціль поза проєктом — `404`. Власника платформи пропускаємо як
 * безпечний дефолт для проєктів, заведених до появи ролі.
 * @module api-dev/src/controllers/tenant-tariff.controller
 */

import { z } from "zod";
import type { Env } from "../shared/types";
import { readBody } from "../shared/body";
import { resolveEntryTenant } from "../shared/tenant";
import { parseOwnerTelegramId } from "@wwwuabot/shared/security/access";
import { isTenantOwner, listTenantMembers, setMemberTariff } from "../services/tenants.service";
import { apiLog } from "../shared/logger";

/** Тіло зміни тарифу: кому й на що. */
const tariffBody = z.object({
  user_id: z.number().int().positive(),
  tariff: z.enum(["free", "pro"]),
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * `GET /api/user/tenant/members` — учасники проєкту з тарифами (лише власник).
 *
 * Той самий гейт, що й у зміни тарифу: список потрібен рівно для того, щоб було
 * кого перемикати, і не-власник не має бачити навіть його.
 */
export async function handleTenantMembersList(request: Request, env: Env): Promise<Response> {
  const resolved = await resolveEntryTenant(request, env);
  if (!resolved.ok) return resolved.response;
  if (!resolved.owner) return json({ error: "tenant_owner_required" }, 403);

  try {
    const members = await listTenantMembers(env.DB, resolved.tenant.id);
    return json({
      ok: true,
      tenant: { id: resolved.tenant.id, name: resolved.tenant.name },
      members,
    });
  } catch (error: unknown) {
    apiLog.error("tenant members list failed", error);
    return json({ error: "Internal error" }, 500);
  }
}

/**
 * `POST /api/user/tenant/tariff` — змінити тариф учаснику проєкту.
 *
 * `401` без підпису, `404` для невідомого або вимкненого проєкту, `403` коли
 * дію робить не власник, `404` коли ціль не є членом цього проєкту.
 */
export async function handleTenantTariffUpdate(request: Request, env: Env): Promise<Response> {
  const resolved = await resolveEntryTenant(request, env);
  if (!resolved.ok) return resolved.response;

  const platformOwnerId = parseOwnerTelegramId(env.ADMIN_TELEGRAM_ID);
  const allowed =
    platformOwnerId === resolved.userId ||
    (await isTenantOwner(env.DB, resolved.tenant.id, resolved.userId));
  if (!allowed) return json({ error: "tenant_owner_required" }, 403);

  const parsed = await readBody(request, tariffBody);
  if (!parsed.ok) return parsed.response;

  try {
    const result = await setMemberTariff(
      env.DB,
      resolved.tenant.id,
      parsed.body.user_id,
      parsed.body.tariff,
    );
    if (!result.ok) return json({ error: "not_a_member" }, 404);

    return json({
      ok: true,
      tenant_id: resolved.tenant.id,
      user_id: result.userId,
      tariff: result.tariff,
    });
  } catch (error: unknown) {
    apiLog.error("tenant tariff update failed", error);
    return json({ error: "Internal error" }, 500);
  }
}
