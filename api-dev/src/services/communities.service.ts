/**
 * Каталог спільнот і ліміт спроб вступу (`docs/COMMUNITIES.md`, P4). Каталог
 * віддає лише безпечні поля — без тексту оголошення, який бачить учасник (P2).
 * Ліміт рахує людину й спільноту окремо; слід спроби — рядок `join_attempts`.
 *
 * @module api-dev/src/services/communities.service
 */

import { buildCommunityInviteLink } from "@wwwuabot/shared/contacts";
import { ensureTables } from "@wwwuabot/shared/database/ensure-tables";
import { ownerToggleableFeatures } from "@wwwuabot/shared/features";
import { screenByKey } from "@wwwuabot/shared/screens";
import { DEFAULT_TENANT_KEY, tenantJoinMode, type TenantJoinMode } from "@wwwuabot/shared/tenants";
import { readBotUsername } from "../shared/bot-identity";
import type { Env } from "../shared/types";
import { createInviteSlot } from "./contacts-invite.service";

/** Скільки вступів людина робить за годину — більше схоже на скрипт, ніж на вибір. */
export const USER_JOIN_LIMIT = 5;

/** Скільки вступів спільнота приймає за годину — стеля потоку з одного посилання. */
export const TENANT_JOIN_LIMIT = 50;

/** Вікно ліміту: година, як у поясненні відмови. */
export const JOIN_WINDOW_SECONDS = 3600;

/** Одна спільнота в каталозі — рівно те, що можна показувати будь-кому. */
export interface CatalogCommunity {
  key: string;
  name: string;
  /** Опис для картки; `""` — власник ще не написав. */
  description: string;
  /** Ціна за місяць у копійках; `0` — безкоштовно. */
  price: number;
  /** Обкладинка: шлях у нас же (`/media/…`); `""` — картка малює градієнт. */
  cover: string;
  mode: TenantJoinMode;
  members: number;
  /** Назви підключених фіч; ключі лишаються в API, підписи — для людей. */
  features: string[];
  /** Чи людина вже в ній — щоб не пропонувати вступити вдруге. */
  member: boolean;
  /** Скільком запрошеним **цією** людиною вдалося зайти саме сюди (P5). */
  invited: number;
  /** Середня оцінка з відгуків; `null` — відгуків ще немає (P6). */
  rating: number | null;
  /** Скільки відгуків стоїть за середнім — число в дужках, як у Skool. */
  reviews: number;
  /** Ім'я власника для головної спільноти; `""` — ще невідоме. */
  owner: string;
}

interface CatalogRow {
  id: number;
  key: string;
  name: string;
  join_mode: string | null;
  description: string | null;
  price_cents: number | null;
  cover: string | null;
  members: number;
  member: number;
  rating: number | null;
  reviews: number;
  owner: string | null;
}

/** Скільки спільнот каталог показує: більше — це вже не вибір, а стрічка. */
const CATALOG_LIMIT = 100;

/**
 * Спільноти, у які можна вступити: активні, крім головного простору.
 *
 * Головний простір — не спільнота (D26), тож у каталозі його немає. Кількість
 * людей рахує SQL, а не клієнт: інакше кожна картка тягнула б свій список.
 */
export async function listCatalog(env: Env, userId: number): Promise<CatalogCommunity[]> {
  await ensureTables(env.DB, ["tenants", "tenant_members", "tenant_features", "community_reviews"]);

  const result = await env.DB.prepare(
    `SELECT t.id, t.key, t.name, t.join_mode,
            COALESCE(t.description, '') AS description,
            COALESCE(t.price_cents, 0) AS price_cents,
            COALESCE(t.cover, '') AS cover,
            (SELECT COUNT(*) FROM tenant_members m WHERE m.tenant_id = t.id) AS members,
            (SELECT ROUND(AVG(r.rating), 1) FROM community_reviews r WHERE r.tenant_id = t.id) AS rating,
            (SELECT COUNT(*) FROM community_reviews r WHERE r.tenant_id = t.id) AS reviews,
            (SELECT COALESCE(
                      NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), ''),
                      NULLIF(u.platform_username, ''), NULLIF(u.username, ''))
               FROM tenant_members own
               JOIN users u ON u.user_id = own.user_id
              WHERE own.tenant_id = t.id AND own.role = 'owner'
              LIMIT 1) AS owner,
            EXISTS (
              SELECT 1 FROM tenant_members mine
               WHERE mine.tenant_id = t.id AND mine.user_id = ?
            ) AS member
       FROM tenants t
      WHERE t.status = 'active' AND t.key <> ?
      ORDER BY t.name, t.id LIMIT ?`,
  )
    .bind(userId, DEFAULT_TENANT_KEY, CATALOG_LIMIT)
    .all<CatalogRow>();

  const rows = result.results ?? [];
  if (rows.length === 0) return [];

  // Вимкнені фічі — одним запитом на весь каталог: N+1 тут коштував би більше,
  // ніж сам список.
  const placeholders = rows.map(() => "?").join(", ");
  const disabled = await env.DB.prepare(
    `SELECT tenant_id, feature_key FROM tenant_features
      WHERE enabled = 0 AND tenant_id IN (${placeholders})`,
  )
    .bind(...rows.map((row) => row.id))
    .all<{ tenant_id: number; feature_key: string }>();

  const off = new Map<number, Set<string>>();
  for (const row of disabled.results ?? []) {
    const set = off.get(Number(row.tenant_id)) ?? new Set<string>();
    set.add(row.feature_key);
    off.set(Number(row.tenant_id), set);
  }

  const invited = await invitedCounts(env, userId);

  return rows.map((row) => ({
    key: row.key,
    name: row.name,
    description: String(row.description ?? "").trim(),
    price: Number(row.price_cents ?? 0),
    cover: String(row.cover ?? "").trim(),
    mode: tenantJoinMode(row.join_mode),
    members: Number(row.members ?? 0),
    features: ownerToggleableFeatures()
      .filter((feature) => !(off.get(row.id)?.has(feature.key) ?? false))
      .map((feature) => screenByKey(feature.key)?.title ?? feature.key),
    member: Number(row.member ?? 0) === 1,
    invited: invited.get(row.id) ?? 0,
    rating: row.rating === null || row.rating === undefined ? null : Number(row.rating),
    reviews: Number(row.reviews ?? 0),
    owner: String(row.owner ?? "").trim(),
  }));
}

/**
 * Скільки людей я запросив у кожну спільноту — одним запитом на весь каталог.
 *
 * Рахуємо **тих, хто зайшов** (`joined_user_id` заповнив бот) і **став членом**
 * саме цієї спільноти: порожній слот і запрошення в іншу спільноту — не
 * «запрошено». Кількість без цього правила росла б від кожного дотику.
 */
async function invitedCounts(env: Env, userId: number): Promise<Map<number, number>> {
  await ensureTables(env.DB, ["contacts", "tenant_members"]);
  const result = await env.DB.prepare(
    `SELECT c.tenant_id AS tenant_id, COUNT(*) AS total
       FROM contacts c
       JOIN tenant_members m ON m.user_id = c.joined_user_id
      WHERE c.owner_id = ? AND c.tenant_id IS NOT NULL
      GROUP BY c.tenant_id`,
  )
    .bind(userId)
    .all<{ tenant_id: number; total: number }>();

  const counts = new Map<number, number>();
  for (const row of result.results ?? []) {
    counts.set(Number(row.tenant_id), Number(row.total));
  }
  return counts;
}

/** Що віддається на «Запросити друга»: лінк і те, скільком уже вдалося. */
export interface CommunityInvite {
  code: string;
  deepLink: string;
  invited: number;
}

/**
 * Новий лінк-запрошення в спільноту.
 *
 * Кожен виклик — новий слот: лінк закріплює одну людину, і той самий код
 * другого друга не впустив би (мовчки). Лінк несе і код, і ключ спільноти, тож
 * бот і допуск у продукт, і членство бере з одного переходу (P5).
 */
export async function createInvite(
  env: Env,
  tenant: { id: number; key: string },
  userId: number,
): Promise<CommunityInvite | null> {
  const slot = await createInviteSlot(env, userId, tenant.id);
  if (!slot) return null;

  const link = buildCommunityInviteLink(await readBotUsername(env), tenant.key, slot.code);
  if (!link.deepLink) return null;

  const invited = await invitedCounts(env, userId);
  return { code: slot.code, deepLink: link.deepLink, invited: invited.get(tenant.id) ?? 0 };
}

/** Чия стеля вичерпана: людини, спільноти — чи нічия. */
export type JoinLimitScope = "user" | "community";

/**
 * Перевірити ліміт перед вступом.
 *
 * Рахуємо **спроби**, а не успіхи: інакше невдалі вступи (закрита спільнота,
 * чужий ключ) не коштували б нічого, і перебір ключів лишався б безкоштовним.
 * Старші за добу рядки прибираються тут же — окремого розкладу немає.
 */
export async function joinLimit(
  env: Env,
  tenantId: number,
  userId: number,
): Promise<JoinLimitScope | null> {
  await ensureTables(env.DB, ["join_attempts"]);
  await env.DB.prepare(
    "DELETE FROM join_attempts WHERE created_at < datetime('now', '-1 day')",
  ).run();

  const mine = await env.DB.prepare(
    `SELECT COUNT(*) AS attempts FROM join_attempts
      WHERE user_id = ? AND created_at >= datetime('now', '-1 hour')`,
  )
    .bind(userId)
    .first<{ attempts: number }>();
  if (Number(mine?.attempts ?? 0) >= USER_JOIN_LIMIT) return "user";

  const theirs = await env.DB.prepare(
    `SELECT COUNT(*) AS attempts FROM join_attempts
      WHERE tenant_id = ? AND created_at >= datetime('now', '-1 hour')`,
  )
    .bind(tenantId)
    .first<{ attempts: number }>();
  if (Number(theirs?.attempts ?? 0) >= TENANT_JOIN_LIMIT) return "community";

  return null;
}

/** Записати спробу: ліміт рахує саме їх. */
export async function recordJoinAttempt(env: Env, tenantId: number, userId: number): Promise<void> {
  await ensureTables(env.DB, ["join_attempts"]);
  await env.DB.prepare("INSERT INTO join_attempts (user_id, tenant_id) VALUES (?, ?)")
    .bind(userId, tenantId)
    .run();
}
