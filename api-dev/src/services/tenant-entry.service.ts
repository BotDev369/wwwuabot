/**
 * Вступ у проєкт: два режими — одне місце рішення (`docs/ENTRY_MODES.md`).
 *
 * @module api-dev/src/services/tenant-entry.service
 */

import { ensureTables } from "@wwwuabot/shared/database/ensure-tables";
import {
  claimAccessRequestDecision,
  requestProjectAccess,
} from "@wwwuabot/shared/access-requests/project";
import {
  addTenantMember,
  listTenantOwnerIds,
  readTenantById,
  rememberTenantForUser,
} from "@wwwuabot/shared/database/tenants";
import {
  accessRequestApprovedText,
  accessRequestOwnerText,
  accessRequestRejectedText,
} from "@wwwuabot/shared/access-requests";
import type { TenantJoinMode } from "@wwwuabot/shared/tenants";
import type { Env } from "../shared/types";
import { apiLog } from "../shared/logger";
import { UsersService } from "./users.service";

/** Чим закінчився вступ: членство вже є або прохання лягло. */
export interface JoinOutcome {
  status: "member" | "requested";
  /** `false` — стан уже був такий: повторна дія нічого не змінила. */
  created: boolean;
}

/**
 * Впустити людину за режимом проєкту.
 *
 * Членство читається першим — інакше власник проєкту дістав би «прохання» — і
 * повторне прохання не плодить рядків: ключ пари `(user_id, tenant_id)`.
 * Ставши членом, людина з'являється в проєкті й у боті (D28): без цього Mini
 * App показувала б проєкт, а чат — головний.
 */
export async function joinTenant(
  db: D1Database,
  tenantId: number,
  userId: number,
  mode: TenantJoinMode,
): Promise<JoinOutcome> {
  await ensureTables(db, ["tenant_members", "access_requests"]);

  const membership = await db
    .prepare("SELECT 1 AS present FROM tenant_members WHERE tenant_id = ? AND user_id = ?")
    .bind(tenantId, userId)
    .first<{ present: number }>();
  if (membership) {
    await rememberTenantForUser(db, userId, tenantId);
    return { status: "member", created: false };
  }

  if (mode === "open") {
    const created = await addTenantMember(db, tenantId, userId);
    await rememberTenantForUser(db, userId, tenantId);
    return { status: "member", created };
  }

  // Те саме правило й ту саму таблицю читає бот: прохання в чаті й у Mini App
  // не мають двох способів дедуплікації.
  const requested = await requestProjectAccess(db, userId, tenantId);
  return { status: "requested", created: requested.created };
}

/** Сказати власникам проєкту про нове прохання (BACKLOG #15); `sent` — скільком дійшло. */
export async function notifyTenantOwners(
  env: Env,
  tenant: { id: number; name: string },
): Promise<number> {
  const ownerIds = await listTenantOwnerIds(env.DB, tenant.id);
  if (ownerIds.length === 0) return 0;

  const users = new UsersService(env);
  const text = accessRequestOwnerText(tenant.name);
  let sent = 0;
  for (const ownerId of ownerIds) {
    try {
      await users.sendUserMessage(ownerId, text);
      sent += 1;
    } catch (error: unknown) {
      apiLog.error("tenant owner notify failed", error);
    }
  }
  return sent;
}

/** Хто вирішив: власник панелі з `ADMIN_TELEGRAM_ID`; невідомо — `null`. */
function adminId(env: Env): number | null {
  const id = Number(env.ADMIN_TELEGRAM_ID);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Чим закінчилося підтвердження: доступ надано, людину повідомлено чи ні. */
export type ApproveOutcome =
  | { ok: true; tenantId: number; userId: number; notified: boolean }
  | {
      ok: false;
      reason: "not_found" | "not_a_project_request" | "tenant_inactive" | "already_decided";
    };

/**
 * Підтвердити прохання: членство в тому проєкті, у який просилися, і лист.
 *
 * Прохання про продукт (`tenant_id` порожній) не підтверджується — членства
 * там немає. Доступ (членство, проєкт у боті, прибирання прохання) видається до
 * Telegram і рівно раз, тож збій листа дає лише `notified: false`, як у відмови.
 */
export async function approveJoinRequest(env: Env, id: number): Promise<ApproveOutcome> {
  const db = env.DB;
  await ensureTables(db, ["access_requests", "tenant_members"]);

  const row = await db
    .prepare("SELECT user_id, tenant_id FROM access_requests WHERE id = ?")
    .bind(id)
    .first<{ user_id: number; tenant_id: number | null }>();
  if (!row) return { ok: false, reason: "not_found" };
  if (row.tenant_id === null) return { ok: false, reason: "not_a_project_request" };

  const tenant = await readTenantById(db, Number(row.tenant_id));
  if (!tenant || tenant.status !== "active") return { ok: false, reason: "tenant_inactive" };

  // Право на дію забираємо до побічних ефектів: друге рішення по тому самому
  // проханню не створить другого членства (історія лишається в рядку).
  const claim = await claimAccessRequestDecision(db, id, "approved", adminId(env));
  if (!claim.ok) return { ok: false, reason: claim.reason };

  const userId = Number(row.user_id);
  await addTenantMember(db, tenant.id, userId);
  // Схвалено — людина тепер у проєкті й у боті: наступний вхід у чат і в Mini
  // App веде саме туди, а не в головний (D28).
  await rememberTenantForUser(db, userId, tenant.id);

  let notified = false;
  try {
    await new UsersService(env).sendUserMessage(userId, accessRequestApprovedText(tenant.name));
    notified = true;
  } catch (error: unknown) {
    apiLog.error("approve notify failed", error);
  }

  return { ok: true, tenantId: tenant.id, userId, notified };
}

/** Чим закінчилася відмова: прохання прибрано, людину повідомлено чи ні. */
export type RejectOutcome =
  | { ok: true; tenantId: number; userId: number; notified: boolean }
  | { ok: false; reason: "not_found" | "not_a_project_request" | "already_decided" };

/**
 * Відхилити прохання: прибрати рядок і **сказати людині** в чаті.
 *
 * Мовчазне видалення лишало людину перед кнопкою, яка більше не працює, — тож
 * відмова без листа це зникнення. Лист іде наявним `sendUserMessage` (він же
 * пише в переписку). Збій Telegram не скасовує відмову: `notified: false`.
 */
export async function rejectJoinRequest(env: Env, id: number): Promise<RejectOutcome> {
  await ensureTables(env.DB, ["access_requests"]);

  const row = await env.DB.prepare("SELECT user_id, tenant_id FROM access_requests WHERE id = ?")
    .bind(id)
    .first<{ user_id: number; tenant_id: number | null }>();
  if (!row) return { ok: false, reason: "not_found" };
  if (row.tenant_id === null) return { ok: false, reason: "not_a_project_request" };

  const tenant = await readTenantById(env.DB, Number(row.tenant_id));
  const claim = await claimAccessRequestDecision(env.DB, id, "rejected", adminId(env));
  if (!claim.ok) return { ok: false, reason: claim.reason };

  const userId = Number(row.user_id);

  let notified = false;
  if (tenant) {
    try {
      await new UsersService(env).sendUserMessage(userId, accessRequestRejectedText(tenant.name));
      notified = true;
    } catch (error: unknown) {
      apiLog.error("reject notify failed", error);
    }
  }

  return { ok: true, tenantId: Number(row.tenant_id), userId, notified };
}
