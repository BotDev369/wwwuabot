/**
 * Адмінські читання журналу дій (`/api/admin/events…`): зведення, динаміка,
 * проєкти, місця й список.
 * Два шляхи, а не один: у спільній відповіді незрозуміло, що обмежене — `LIMIT`
 * людей чи подій; діапазон добирає `resolveEventRange` (`docs/EVENTS.md`).
 *
 * @module api-dev/src/controllers/events.controller
 */

import { z } from "zod";
import {
  EVENT_KINDS,
  EVENT_SURFACES,
  resolveEventRange,
  type EventRange,
} from "@wwwuabot/shared/events";
import type { Env } from "../shared/types";
import { apiLog } from "../shared/logger";
import { readBody } from "../shared/body";
import { readMainTenant, resolveAdminTenant, resolveTenantKey } from "../shared/admin-tenant";
import {
  cleanupEvents,
  readEventSummary,
  readEventUsers,
  readEvents,
  type EventCleanupFilter,
} from "../services/user-events-admin.service";
import { readEventMatrix } from "../services/user-events-matrix.service";
import { readEventPlaces, readEventProjects } from "../services/user-events-projects.service";
import type { TenantScope } from "../services/events-tenant";

const EVENTS_LIMIT_DEFAULT = 100;
const EVENTS_LIMIT_MAX = 200;

/** Помилки читання: один текст на шлях, щоб не плодити копії в кожному хендлері. */
const ERR_READ = "Не вдалось прочитати журнал";
const ERR_MATRIX = "Не вдалось прочитати динаміку";
const ERR_PEOPLE = "Не вдалось прочитати людей";
const ERR_CLEANUP = "Не вдалось прибрати журнал";

/**
 * Ознаки прибирання. `all` — єдине, що дозволяє порожній набір: забутий
 * фільтр не має сам перетворюватись у «видалити все».
 */
const cleanupSchema = z.object({
  all: z.boolean().optional(),
  dryRun: z.boolean().optional(),
  tenant: z.string().trim().min(1).optional(),
  userId: z.number().int().positive().optional(),
  from: z.string().min(1).optional(),
  to: z.string().min(1).optional(),
  surface: z.enum(EVENT_SURFACES).optional(),
  kind: z.enum(EVENT_KINDS).optional(),
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      // Журнал читається свіжим: кеш показував би вчорашню поведінку.
      "Cache-Control": "no-store",
    },
  });
}

function rangeOf(request: Request): EventRange {
  const query = new URL(request.url).searchParams;
  return resolveEventRange({ from: query.get("from"), to: query.get("to") });
}

/**
 * Проєкт вибірки: `?tenant=<ключ>` звужує, відсутній або `all` — усі проєкти.
 *
 * Так старий запит без параметра лишається тим самим («уся поведінка»), а
 * фільтр не робить вигляд порожнім через забутий ключ. `key` замінює `?tenant=`
 * там, де проєкт приходить у тілі (прибирання): одне правило на обидва входи.
 */
async function scopeOf(
  request: Request,
  env: Env,
  key?: string,
): Promise<{ scope: TenantScope | null } | { response: Response }> {
  const raw = (key ?? new URL(request.url).searchParams.get("tenant") ?? "").trim();
  if (!raw || raw === "all") return { scope: null };

  const resolved = await resolveTenantKey(env, raw);
  if (!resolved.ok) return { response: resolved.response };
  const main = await readMainTenant(env);
  return { scope: { tenantId: resolved.tenant.id, mainId: main.id } };
}

/** `GET /api/admin/events/summary` — зведення за діапазоном. */
export async function handleEventSummary(request: Request, env: Env): Promise<Response> {
  try {
    const scoped = await scopeOf(request, env);
    if ("response" in scoped) return scoped.response;
    return json(await readEventSummary(env, rangeOf(request), scoped.scope));
  } catch (error) {
    apiLog.error("events: зведення", error);
    return json({ error: ERR_READ }, 500);
  }
}

/**
 * `GET /api/admin/events/matrix` — динаміка журналу по днях.
 *
 * Рядок — екран або оголошена дія, стовпчик — день діапазону: одне число за
 * весь період не каже, чи місце живе, чи це один сплеск.
 */
export async function handleEventMatrix(request: Request, env: Env): Promise<Response> {
  try {
    const scoped = await scopeOf(request, env);
    if ("response" in scoped) return scoped.response;
    const main = await readMainTenant(env);
    return json(await readEventMatrix(env, rangeOf(request), scoped.scope, main));
  } catch (error) {
    apiLog.error("events: динаміка", error);
    return json({ error: ERR_MATRIX }, 500);
  }
}

/**
 * `GET /api/admin/events/users` — люди з журналу для вибору в прибиранні.
 *
 * Список береться з **самих подій**, а не з `users`: у журналі вже є тільки
 * ті, хто щось робив, і їхні номери показувати є сенс. `from`/`to` — той
 * самий період, що буде в прибиранні: лічба мусить обіцяти рівно те, що зникне.
 */
export async function handleEventUsers(request: Request, env: Env): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const requested = Number(query.get("limit") ?? 50);
  const limit = Number.isFinite(requested) ? Math.min(200, Math.max(1, Math.trunc(requested))) : 50;
  // Період — той самий, що в прибиранні, і через `resolveEventRange`: він дає
  // формат SQLite, а ISO з «T» порівнювався б із `created_at` неправильно.
  const from = query.get("from");
  const to = query.get("to");
  const range = from || to ? resolveEventRange({ from, to }) : null;

  try {
    const scoped = await scopeOf(request, env);
    if ("response" in scoped) return scoped.response;
    return json(await readEventUsers(env, query.get("search") ?? "", limit, scoped.scope, range));
  } catch (error) {
    apiLog.error("events: люди журналу", error);
    return json({ error: ERR_PEOPLE }, 500);
  }
}

/**
 * `POST /api/admin/events/delete` — прибрати події за ознаками.
 *
 * `dryRun` повертає `matched` і нічого не чіпає: адмінка показує кількість
 * до підтвердження. `tenant` звужує вибір до проєкту так само, як на екрані;
 * без жодної ознаки потрібне явне `all` — інакше 400.
 */
export async function handleEventCleanup(request: Request, env: Env): Promise<Response> {
  const parsed = await readBody(request, cleanupSchema);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const filter: EventCleanupFilter = {
    userId: body.userId ?? null,
    from: body.from ?? null,
    to: body.to ?? null,
    surface: body.surface ?? null,
    kind: body.kind ?? null,
  };
  const hasFilter = [filter.userId, filter.from, filter.to, filter.surface, filter.kind].some(
    (value) => value !== null,
  );
  // Проєкт — така сама ознака: `all` означає «всі проєкти», а не «забутий ключ».
  const project = body.tenant && body.tenant !== "all" ? body.tenant : null;
  if (!hasFilter && project === null && body.all !== true) {
    return json({ error: "Немає критеріїв" }, 400);
  }
  if (
    (filter.from && Number.isNaN(Date.parse(filter.from))) ||
    (filter.to && Number.isNaN(Date.parse(filter.to)))
  ) {
    return json({ error: "Некоректна дата" }, 400);
  }

  try {
    const scoped = await scopeOf(request, env, project ?? undefined);
    if ("response" in scoped) return scoped.response;
    const count = await cleanupEvents(env, filter, body.dryRun === true, scoped.scope);
    return json(body.dryRun === true ? { matched: count } : { deleted: count });
  } catch (error) {
    apiLog.error("events: прибирання", error);
    return json({ error: ERR_CLEANUP }, 500);
  }
}

/**
 * `GET /api/admin/events` — події діапазону.
 *
 * `userId` звужує до однієї людини (акордеон в адмінці), `limit`/`offset`
 * гортають список. Некоректний `userId` — це 400, а не «усі»: інакше друкарська
 * помилка показала б чужі дії під виглядом вибраної людини.
 */
export async function handleEventList(request: Request, env: Env): Promise<Response> {
  const query = new URL(request.url).searchParams;

  const rawUser = query.get("userId");
  const userId = rawUser === null ? null : Number(rawUser);
  if (rawUser !== null && (!Number.isInteger(userId) || (userId as number) <= 0)) {
    return json({ error: "Некоректний userId" }, 400);
  }

  const requestedLimit = Number(query.get("limit") ?? EVENTS_LIMIT_DEFAULT);
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(EVENTS_LIMIT_MAX, Math.max(1, Math.trunc(requestedLimit)))
    : EVENTS_LIMIT_DEFAULT;
  const requestedOffset = Number(query.get("offset") ?? 0);
  const offset = Number.isFinite(requestedOffset) ? Math.max(0, Math.trunc(requestedOffset)) : 0;

  try {
    const scoped = await scopeOf(request, env);
    if ("response" in scoped) return scoped.response;
    return json(
      await readEvents(env, rangeOf(request), {
        userId,
        limit,
        offset,
        tenant: scoped.scope,
      }),
    );
  } catch (error) {
    apiLog.error("events: список", error);
    return json({ error: ERR_READ }, 500);
  }
}

/**
 * `GET /api/admin/events/projects` — активність кожного проєкту.
 *
 * Зріз завжди про **всі** проєкти: це огляд «де люди», а не ще один фільтр
 * того самого списку. Проєкт без подій теж виводиться з нулями: з селекта обирають
 * простір, а не активність, і «немає подій» — це відповідь, а не відсутність.
 */
export async function handleEventProjects(request: Request, env: Env): Promise<Response> {
  try {
    const main = await readMainTenant(env);
    return json(await readEventProjects(env, rangeOf(request), main));
  } catch (error) {
    apiLog.error("events: projects", error);
    return json({ error: ERR_READ }, 500);
  }
}

/**
 * `GET /api/admin/events/places?tenant=<ключ>` — люди проєкту й останнє місце
 * кожного. Без ключа — головний проєкт: питання «хто тут був» завжди про один.
 */
export async function handleEventPlaces(request: Request, env: Env): Promise<Response> {
  try {
    const resolved = await resolveAdminTenant(request, env);
    if (!resolved.ok) return resolved.response;
    const main = await readMainTenant(env);
    const scope: TenantScope = { tenantId: resolved.tenant.id, mainId: main.id };
    return json(await readEventPlaces(env, rangeOf(request), resolved.tenant, scope));
  } catch (error) {
    apiLog.error("events: люди журналу", error);
    return json({ error: ERR_PEOPLE }, 500);
  }
}
