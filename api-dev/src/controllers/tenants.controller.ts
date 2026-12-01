/**
 * Проєкти: «який зараз», «які є» і «завести новий».
 *
 * `/api/user/tenant` віддає **лише проєкт запиту**, не список: список дав би
 * клієнту право обирати чуже. Адмін-шляхи вже під cookie-гейтом `/api/admin/`.
 *
 * @module api-dev/src/controllers/tenants.controller
 */

import { z } from "zod";
import type { Env } from "../shared/types";
import { readBody } from "../shared/body";
import { readVerifiedPayload } from "../shared/identity";
import { resolveTenant } from "../shared/tenant";
import {
  createTenant,
  ensureDefaultTenant,
  isTenantMember,
  listMyCommunities,
  listTenants,
  readTenantById,
  readTenantByKey,
  rememberTenantForUser,
  setTenantJoinMode,
} from "../services/tenants.service";
import { DEFAULT_TENANT_KEY, parseTenantKey } from "@wwwuabot/shared/tenants";

/** Тіло заведення проєкту: ключ обов'язковий, назва — ні. */
const createTenantBody = z.object({
  key: z.string(),
  name: z.string().optional(),
  owner_id: z.number().int().positive().optional(),
});

/** Тіло перемикання режиму: конкретний проєкт і одне з двох значень (D41). */
const joinModeBody = z.object({
  id: z.number().int().positive(),
  join_mode: z.enum(["request", "open"]),
});

/** Тіло вибору спільноти: голий ключ, без `p_` — префікс належить посиланню. */
const selectTenantBody = z.object({ key: z.string() });

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** `GET /api/user/tenant` — проєкт поточного запиту. */
export async function handleCurrentTenant(request: Request, env: Env): Promise<Response> {
  const resolved = await resolveTenant(request, env);
  if (!resolved.ok) return resolved.response;

  const { id, key, name, source } = resolved.tenant;
  return json({ tenant: { id, key, name }, source });
}

/**
 * `GET /api/user/tenants` — спільноти людини й та, у якій вона зараз.
 *
 * Список віддається лише своїм: членство — єдине джерело, а не клієнтський
 * вибір. Головний проєкт у списку не лежить — він простір над спільнотами.
 */
export async function handleMyTenants(request: Request, env: Env): Promise<Response> {
  const payload = await readVerifiedPayload(request, env);
  if (!payload) return json({ error: "Unauthorized" }, 401);

  const [tenants, resolved] = await Promise.all([
    listMyCommunities(env.DB, payload.userId),
    resolveTenant(request, env),
  ]);

  return json({
    tenants: tenants.map(({ id, key, name, role }) => ({ id, key, name, role })),
    current: resolved.ok ? resolved.tenant.key : DEFAULT_TENANT_KEY,
  });
}

/**
 * `POST /api/user/tenant/select` — обрати спільноту.
 *
 * Вибір зберігається в `users.tenant_id` (D28): його читають і браузер, і бот,
 * тож обрана спільнота відкривається наступного разу без deep link. Чуже
 * членство — `403`, а не мовчазний запис.
 */
export async function handleTenantSelect(request: Request, env: Env): Promise<Response> {
  const parsed = await readBody(request, selectTenantBody);
  if (!parsed.ok) return parsed.response;

  const payload = await readVerifiedPayload(request, env);
  if (!payload) return json({ error: "Unauthorized" }, 401);

  const key = parseTenantKey(parsed.body.key);
  if (!key) return json({ error: "invalid_tenant_key" }, 400);

  if (key === DEFAULT_TENANT_KEY) {
    const mainId = await ensureDefaultTenant(env.DB);
    await rememberTenantForUser(env.DB, payload.userId, mainId);
    const main = await readTenantById(env.DB, mainId);
    if (!main) throw new Error("D1: default tenant vanished after creation.");
    return json({ tenant: { id: main.id, key: main.key, name: main.name } });
  }

  const tenant = await readTenantByKey(env.DB, key);
  if (!tenant || tenant.status !== "active") {
    return json({ error: "tenant_not_found" }, 404);
  }
  if (!(await isTenantMember(env.DB, tenant.id, payload.userId))) {
    return json({ error: "tenant_forbidden" }, 403);
  }

  await rememberTenantForUser(env.DB, payload.userId, tenant.id);
  return json({ tenant: { id: tenant.id, key: tenant.key, name: tenant.name } });
}

/** `GET /api/admin/tenants` — усі проєкти з кількістю членів. */
export async function handleTenantsList(env: Env): Promise<Response> {
  return json({ tenants: await listTenants(env.DB) });
}

/** `POST /api/admin/tenants` — завести проєкт; `201` із рядком. */
export async function handleTenantCreate(request: Request, env: Env): Promise<Response> {
  const parsed = await readBody(request, createTenantBody);
  if (!parsed.ok) return parsed.response;

  const result = await createTenant(
    env.DB,
    parsed.body.key,
    parsed.body.name ?? "",
    parsed.body.owner_id,
  );
  if (!result.ok) {
    return result.reason === "invalid-key"
      ? json({ error: "invalid_tenant_key" }, 400)
      : json({ error: "tenant_key_taken" }, 409);
  }

  return json({ tenant: result.tenant }, 201);
}

/**
 * `PATCH /api/admin/tenants` — режим входу одного проєкту.
 *
 * Дія зворотна й рівня проєкту, тож відкрита обом сесіям: "стіл" не має права
 * незворотних дій, а перемикання режиму не втрачає даних.
 */
export async function handleTenantJoinModeUpdate(request: Request, env: Env): Promise<Response> {
  const parsed = await readBody(request, joinModeBody);
  if (!parsed.ok) return parsed.response;

  const result = await setTenantJoinMode(env.DB, parsed.body.id, parsed.body.join_mode);
  if (!result.ok) return json({ error: "tenant_not_found" }, 404);

  return json({ tenant: result.tenant });
}
