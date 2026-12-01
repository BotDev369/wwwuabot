/**
 * Який проєкт обслуговує цей запит — одне рішення в одному місці.
 *
 * Ключ береться лише з підписаного `initData` (`start_param`). Для неголовного
 * проєкту він означає прохання, а не право: членство перевіряється тут.
 * Головний проєкт членства не потребує (D26).
 * @module api-dev/src/shared/tenant
 */

import type { Env } from "./types";
import { readVerifiedPayload } from "./identity";
import { parseOwnerTelegramId } from "@wwwuabot/shared/security/access";
import {
  tenantKeyFromStartParam,
  tenantJoinMode,
  parseTenantKey,
  DEFAULT_TENANT_KEY,
  TENANT_KEY_HEADER,
  type TenantJoinMode,
} from "@wwwuabot/shared/tenants";
import {
  ensureDefaultTenant,
  isTenantMember,
  isTenantOwner,
  readTenantById,
  readTenantByKey,
  readUserTenantId,
  type Tenant,
} from "../services/tenants.service";

/**
 * Звідки взято проєкт — для відповіді й для діагностики.
 *
 * `selected` — вибір у перемикачі цієї сесії (заголовок), `saved` — той самий
 * вибір, але збережений у `users.tenant_id` минулого разу.
 */
export type TenantSource = "start" | "selected" | "saved" | "default";

/** Проєкт запиту разом із тим, як його обрано. */
export interface TenantContext extends Tenant {
  source: TenantSource;
}

/** Або проєкт, або готова відмова: 401 без підпису, 403 без членства, 404 без проєкту. */
export type TenantResolution =
  { ok: true; tenant: TenantContext } | { ok: false; response: Response };

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Проєкт події для журналу: лише з підписаного `start_param`.
 *
 * Членство тут не перевіряється: сторінку людина вже отримала (або ні), а
 * журнал лише каже, у якому просторі це сталося. `null` — головний проєкт:
 * так само виглядають і рядки, записані до появи колонки. Помилка читання
 * проєкту не ламає запис — подія просто лишається головною.
 */
export async function tenantIdOfRequest(request: Request, env: Env): Promise<number | null> {
  try {
    const payload = await readVerifiedPayload(request, env);
    const key = tenantKeyFromStartParam(payload?.params.start_param);
    if (!key || key === DEFAULT_TENANT_KEY) return null;
    return (await readTenantByKey(env.DB, key))?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Один резолвер на запит: гейт фіч і контролер питають той самий проєкт.
 *
 * Кеш — на об'єкті `Request` (як підпис `initData` у `./identity`): без нього
 * кожен шлях фічі читав `tenants` та `tenant_members` двічі.
 */
const resolved = new WeakMap<Request, Promise<TenantResolution>>();

/** Визначити проєкт запиту; повторний виклик у тому самому запиті — без D1. */
export function resolveTenant(request: Request, env: Env): Promise<TenantResolution> {
  const cached = resolved.get(request);
  if (cached) return cached;
  const task = resolveTenantUncached(request, env);
  resolved.set(request, task);
  task.catch(() => resolved.delete(request));
  return task;
}

/**
 * Проєкт для екрана входу: те саме ключове правило, але без відмови за членством.
 *
 * Повертає «член чи ні», і вирішує вже виклик (`controllers/tenant-entry.controller.ts`):
 * `request` → прохання, `open` → членство. Без підпису — `401`, без проєкту — `404`.
 */
export type EntryTenantResolution =
  | {
      ok: true;
      userId: number;
      tenant: Tenant;
      mode: TenantJoinMode;
      member: boolean;
      /** Роль у проєкті — `owner` (D42): саме це вирішує, чи є керування тарифом. */
      owner: boolean;
    }
  | { ok: false; response: Response };

/**
 * Чи людина — власник проєкту для цього входу (D42).
 *
 * Ті самі джерела, що й у гейта тарифу: роль у `tenant_members` плюс власник
 * платформи як безпечний дефолт для проєктів, заведених до появи ролі.
 */
async function isEntryOwner(env: Env, tenantId: number, userId: number): Promise<boolean> {
  const platformOwnerId = parseOwnerTelegramId(env.ADMIN_TELEGRAM_ID);
  if (platformOwnerId === userId) return true;
  return isTenantOwner(env.DB, tenantId, userId);
}

/** Проєкт для входу; див. `EntryTenantResolution`. */
export async function resolveEntryTenant(
  request: Request,
  env: Env,
): Promise<EntryTenantResolution> {
  const defaultId = await ensureDefaultTenant(env.DB);

  const payload = await readVerifiedPayload(request, env);
  if (!payload) return { ok: false, response: json({ error: "Unauthorized" }, 401) };

  const key = tenantKeyFromStartParam(payload.params.start_param);
  if (!key || key === DEFAULT_TENANT_KEY) {
    const tenant = await readTenantById(env.DB, defaultId);
    if (!tenant) throw new Error("D1: default tenant vanished after creation.");
    // Головний проєкт членства не потребує (D26) — і «вступити» в нього нікуди.
    return {
      ok: true,
      userId: payload.userId,
      tenant,
      mode: "request",
      member: true,
      owner: await isEntryOwner(env, tenant.id, payload.userId),
    };
  }

  const tenant = await readTenantByKey(env.DB, key);
  if (!tenant || tenant.status !== "active") {
    return { ok: false, response: json({ error: "tenant_not_found" }, 404) };
  }

  const ownerId = parseOwnerTelegramId(env.ADMIN_TELEGRAM_ID);
  const member =
    (ownerId !== null && ownerId === payload.userId) ||
    (await isTenantMember(env.DB, tenant.id, payload.userId));

  return {
    ok: true,
    userId: payload.userId,
    tenant,
    mode: tenantJoinMode(tenant.join_mode),
    member,
    owner: await isEntryOwner(env, tenant.id, payload.userId),
  };
}

/** Головний проєкт як відповідь; кидає, якщо рядок зник після гарантії. */
async function mainTenant(
  env: Env,
  defaultId: number,
  source: TenantSource,
): Promise<TenantContext> {
  const tenant = await readTenantById(env.DB, defaultId);
  if (!tenant) throw new Error("D1: default tenant vanished after creation.");
  return { ...tenant, source };
}

/**
 * Проєкт, обраний у цій сесії (заголовок), якщо він справді мій.
 *
 * Немає членабо проєкт вимкнено — `null`, і резолвер іде далі: заголовок —
 * прохання, а не право. Чужий ключ не можна ні відкрити, ні дізнатися ним
 * про існування проєкту.
 */
async function selectedTenant(
  request: Request,
  env: Env,
  userId: number,
  defaultId: number,
): Promise<TenantContext | null> {
  const key = parseTenantKey(request.headers.get(TENANT_KEY_HEADER));
  if (!key) return null;
  if (key === DEFAULT_TENANT_KEY) return mainTenant(env, defaultId, "selected");

  const tenant = await readTenantByKey(env.DB, key);
  if (!tenant || tenant.status !== "active") return null;
  if (!(await isTenantMember(env.DB, tenant.id, userId))) return null;
  return { ...tenant, source: "selected" };
}

/**
 * Проєкт, який людина обрала минулого разу (`users.tenant_id`, D28).
 *
 * Членство перевіряється знову: вибір міг пережити саме членство, і тоді
 * показувати спільноту, з якої людину прибрали, не можна.
 */
async function savedTenant(
  env: Env,
  userId: number,
  defaultId: number,
): Promise<TenantContext | null> {
  const savedId = await readUserTenantId(env.DB, userId);
  if (!savedId || savedId === defaultId) return null;

  const tenant = await readTenantById(env.DB, savedId);
  if (!tenant || tenant.status !== "active") return null;
  if (!(await isTenantMember(env.DB, tenant.id, userId))) return null;
  return { ...tenant, source: "saved" };
}

/**
 * Визначає проєкт запиту.
 *
 * Порядок навмисний: живий вибір у перемикачі → явний ключ у посиланні → вибір
 * минулого разу → головний простір. Невідомий ключ **у посиланні** — `404`, а
 * не тихий відкат: інакше друкарська помилка відкривала б чужий простір.
 */
async function resolveTenantUncached(request: Request, env: Env): Promise<TenantResolution> {
  const defaultId = await ensureDefaultTenant(env.DB);

  const payload = await readVerifiedPayload(request, env);
  if (payload) {
    const chosen = await selectedTenant(request, env, payload.userId, defaultId);
    if (chosen) return { ok: true, tenant: chosen };
  }

  const key = tenantKeyFromStartParam(payload?.params.start_param);
  // Посилання на сам простір — теж явний вибір: він сильніший за пам'ять.
  if (key === DEFAULT_TENANT_KEY) {
    return { ok: true, tenant: await mainTenant(env, defaultId, "start") };
  }
  if (key) {
    const tenant = await readTenantByKey(env.DB, key);
    if (!tenant) return { ok: false, response: json({ error: "tenant_not_found" }, 404) };
    if (!payload) return { ok: false, response: json({ error: "Unauthorized" }, 401) };
    if (!(await isTenantMember(env.DB, tenant.id, payload.userId))) {
      return { ok: false, response: json({ error: "tenant_forbidden" }, 403) };
    }
    return { ok: true, tenant: { ...tenant, source: "start" } };
  }

  if (payload) {
    const saved = await savedTenant(env, payload.userId, defaultId);
    if (saved) return { ok: true, tenant: saved };
  }

  return { ok: true, tenant: await mainTenant(env, defaultId, "default") };
}
