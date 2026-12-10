/**
 * Магазин як межа доступу: чий він, хто його веде і чи відкритий назовні.
 *
 * **Магазин — це рядок `scenarios`, а не окрема таблиця.** `id` — номер
 * магазину (на нього дивляться товари й замовлення), `owner_id` — продавець,
 * `admin_ids` — ті, хто веде магазин разом із ним, `is_public` — видимість,
 * `slug` — адреса. Друга таблиця дала б другу ідентичність магазину й друге
 * правило «яка сторінка для цього URL» (`docs/PROJECT_RULES.md` §7, `docs/SHOPS.md` §1).
 *
 * **Право веде роль, а не рівність `owner_id`.** Товари, файли, статуси й
 * замовлення має бачити **кожен, хто веде магазин**: продавець і адміни
 * (`docs/SHOP_ORDERS.md` §8). Ролі читає `pageRole` зі спільного модуля — адміни
 * лежать JSON-ом, і в `WHERE` їх не висловити; тому перевірка стоїть **до**
 * будь-якого запису (у кожного сервісу один вхід, `managedShopId`), а не
 * окремим «а це моє?» десь у контролері. Різниці між «немає» й «чуже» тут
 * немає навмисно: контролер віддає на обидва ту саму 404 (код відповіді теж
 * витік).
 *
 * @module api-dev/src/services/shop/shops
 */

import { ensureTables } from "@wwwuabot/shared/database/ensure-tables";
import { isPageManager, pageAdminIds, pageStaffIds } from "@wwwuabot/shared/pages";
import type { PublicShop } from "@wwwuabot/shared/shop";

/** Стеля списку магазинів: більше за один екран однаково ніхто не обходить. */
export const PUBLIC_SHOPS_LIMIT = 60;

/** Магазин, який дивиться сторонній: номер, адреса, продавець і підпис. */
export interface ShopScope {
  id: number;
  slug: string;
  ownerId: number;
  /** Адміни: кому разом із продавцем ідуть замовлення й повідомлення покупця. */
  adminIds: number[];
  title: string;
}

/**
 * Таблиці магазину — усі шість разом.
 *
 * `scenarios` тут тому, що без неї товар не має до чого прив'язатись: номер
 * магазину береться з неї, а власник таблиці — той самий (`api-dev`).
 */
export async function ensureShopSchema(db: D1Database): Promise<void> {
  await ensureTables(db, [
    "platform_pages",
    "shop_products",
    "shop_media",
    "shop_carts",
    "shop_orders",
    "shop_order_items",
    "shop_order_statuses",
  ]);
}

/** Номер магазину, який веде людина; `null` — рядка немає або він чужий. */
export async function managedShopId(
  db: D1Database,
  shopId: number,
  userId: number,
): Promise<number | null> {
  const row = await db
    .prepare("SELECT id, owner_id, admin_ids FROM platform_pages WHERE id = ?")
    .bind(shopId)
    .first<{ id: number; owner_id: string | number | null; admin_ids: string | null }>();
  if (!row) return null;

  return isPageManager(shopOwner(row.owner_id), pageAdminIds(row.admin_ids), userId)
    ? Number(row.id)
    : null;
}

/** Власник рядка числом; `null` — власника немає (контент платформи). */
function shopOwner(raw: string | number | null): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Усі, кому адресоване замовлення: продавець і адміни (`pageStaffIds`). */
export function shopStaffIds(shop: ShopScope): number[] {
  return pageStaffIds(shop.ownerId, shop.adminIds);
}

/**
 * Відкриті магазини — ті самі умови, що й у вітрини (`publicShopBySlug`),
 * плюс `template_key = 'shop'`: список не показує візиток і статей. Розійтися
 * цим двом не можна — рядок у списку вів би в 404 (`docs/SHOPS.md` §1, §9).
 */
export async function listPublicShops(
  db: D1Database,
  tenantId: number,
  limit = PUBLIC_SHOPS_LIMIT,
): Promise<PublicShop[]> {
  const result = await db
    .prepare(
      `SELECT s.id, s.slug, s.title
         FROM platform_pages s
         JOIN users u ON u.user_id = s.owner_id
        WHERE s.tenant_id = ?
          AND s.owner_id IS NOT NULL
          AND s.template_key = 'shop'
          AND COALESCE(s.is_public, 0) = 1
          AND s.is_active = 1
          AND COALESCE(u.is_blocked, 0) = 0
        ORDER BY s.updated_at DESC, s.id DESC LIMIT ?`,
    )
    .bind(tenantId, limit)
    .all<Record<string, unknown>>();

  return (result.results ?? []).map((row) => ({
    id: Number(row.id),
    slug: String(row.slug ?? ""),
    title: String(row.title ?? ""),
  }));
}

/**
 * Відкритий магазин за адресою — те, що бачить покупець.
 *
 * Три умови, і кожна щось відсікає: `is_public` — вибір продавця, `owner_id
 * NOT NULL` — контент платформи (він не «чужий магазин»), `is_active` —
 * вимкнена сторінка, а `is_blocked` прибирає людей, яких платформа
 * заблокувала: це рішення про людину, і жоден її прапорець його не скасовує.
 * Приватний магазин не дістається ні списком, ні товаром — та сама межа, що у
 * сторінок (`docs/VISIBILITY.md`).
 *
 * `COALESCE(is_public, 0)` — не перестраховка: колонку додано наявній таблиці,
 * тож у рядків платформи там `NULL`, і просте `is_public = 1` мовчки
 * відкинуло б усе.
 */
export async function publicShopBySlug(db: D1Database, slug: string): Promise<ShopScope | null> {
  const row = await db
    .prepare(
      `SELECT s.id, s.slug, s.title, s.owner_id, s.admin_ids
         FROM platform_pages s
         JOIN users u ON u.user_id = s.owner_id
        WHERE s.slug = ?
          AND s.owner_id IS NOT NULL
          AND COALESCE(s.is_public, 0) = 1
          AND s.is_active = 1
          AND COALESCE(u.is_blocked, 0) = 0`,
    )
    .bind(slug)
    .first<Record<string, unknown>>();

  return row
    ? {
        id: Number(row.id),
        slug: String(row.slug ?? ""),
        ownerId: Number(row.owner_id),
        adminIds: pageAdminIds(row.admin_ids),
        title: (row.title as string) ?? "",
      }
    : null;
}
