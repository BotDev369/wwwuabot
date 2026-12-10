/**
 * Контролер замовлень магазину.
 *
 *   GET    /api/user/shop/orders        — замовлення свого магазину (за `shop`)
 *   POST   /api/user/shop/orders        — змінити замовлення (статус, контакт, позиції, коментар)
 *   POST   /api/user/shop/orders/status — поставити статус замовленню свого магазину
 *   DELETE /api/user/shop/orders        — прибрати замовлення зі своєї черги
 *   GET    /api/user/shop/statuses      — статуси магазину (типові з його правками)
 *   POST   /api/public/shop/orders      — **замовити** у відкритому магазині за адресою
 *   POST   /api/public/shop/orders/quick — замовити одним тапом, дані з Telegram
 *
 * **Зміна й статус — один шлях у двох адресах.** `POST /orders` несе все, що
 * продавець міняє (`docs/SHOP_ORDERS.md` §6), а `/orders/status` лишається тим самим
 * тілом з одним полем: він уже стоїть у клієнта, і другий шлях під ту саму дію
 * розійшовся б із першим у правах та перевірках. `GET /orders/status` (і
 * `DELETE` там само) — 405, щоб адреса, яка обіцяє дію, не віддавала список.
 *
 * **Покупець — із підписаного `initData`, як і скрізь** (`resolveUserId`):
 * ні заголовка, ні параметра, який би називав покупця, тут немає (`docs/PROJECT_RULES.md`
 * §7). Номер магазину, навпаки, приходить від клієнта — тому право на нього
 * перевіряє **сервіс** (`managedShopId`: власник або адмін), а не цей файл.
 *
 * **Замовляти можна без продавського номера магазину, і це не послаблення.**
 * Покупцеві відомий лише **хвіст адреси** (`/<магазин>`), і саме його він
 * надсилає: адресу перекладає в номер запит до бази, який одночасно відсіює
 * чуже й закрите (`publicShopBySlug`).
 *
 * **Читання замовлень — поки що лише з боку магазину.** Свої покупки покупець
 * бачить у розмові, яку відкрило замовлення (§8), а власного списку покупок
 * ще немає — і шлях для нього не заводимо, доки немає екрана
 * (`docs/SHOPS.md` §10).
 *
 * @module api-dev/src/controllers/shop-orders.controller
 */

import { z } from "zod";
import type { Env } from "../shared/types";
import { readBody } from "../shared/body";
import { apiLog } from "../shared/logger";
import { resolveUserId } from "../shared/identity";
import { ShopOrdersService } from "../services/shop/orders.service";
import { QuickOrderService } from "../services/shop/quick-order.service";
import { attachBuyerProfiles } from "../services/shop/buyer-profiles";

/** Текст невдачі — без подробиць: у винятку бувають назви таблиць і значення. */
const FAILURE = "Не вдалося виконати дію";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Номер із запиту (магазин, замовлення): ціле, більше за нуль. */
/**
 * Замовлення: `shop` і `id` перевіряє `positiveId` (вона одна й на зміну, і на
 * інших гілках), тож схема тут — охоронець форми. Для **розміщення** замовлення
 * (`place`) тіло перевіряє `validateOrderDraft` всередині сервісу: кошик і
 * контакти приходять разом, і розбивати їх на два розбори означало б другу
 * копію правила.
 */
const orderUpdateBody = z
  .object({ shop: z.unknown().optional(), id: z.unknown().optional() })
  .passthrough();
const orderBody = z.object({}).passthrough();

function positiveId(raw: unknown): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * `GET` / `POST` / `DELETE /api/user/shop/orders` — черга замовлень, зміна й
 * прибирання.
 *
 * Номер магазину приходить від клієнта, тож право на нього перевіряє сервіс
 * роллю (`managedShopId`) — «немає» й «чуже» тут нерозрізненні навмисно.
 */
export async function handleUserShopOrders(request: Request, env: Env): Promise<Response> {
  const identity = await resolveUserId(request, env);
  if (!identity.ok) return identity.response;

  const service = new ShopOrdersService(env);

  try {
    if (request.method === "GET") {
      // Шлях зміни статусу читати нічого: інакше `GET …/orders/status` тихо
      // віддавав би список замовлень під адресою, яка обіцяє інше.
      if (new URL(request.url).pathname.endsWith("/status")) {
        return json({ ok: false, error: "Method not allowed" }, 405);
      }

      const shopId = positiveId(new URL(request.url).searchParams.get("shop"));
      if (shopId === null) return json({ ok: false, error: "Missing shop" }, 400);

      const orders = await service.listOwn(shopId, identity.userId);
      if (orders === null) return json({ ok: false, error: "Not found" }, 404);
      return json({ ok: true, orders: await attachBuyerProfiles(env.DB, orders) });
    }

    if (request.method === "POST") {
      const parsed = await readBody(request, orderUpdateBody);
      if (!parsed.ok) return parsed.response;

      const source: Record<string, unknown> = parsed.body;
      const shopId = positiveId(source.shop);
      const orderId = positiveId(source.id);
      if (shopId === null || orderId === null) return json({ ok: false, error: "Missing id" }, 400);

      const outcome = await service.update(shopId, identity.userId, orderId, source);
      if (outcome.kind === "not_found") return json({ ok: false, error: "Not found" }, 404);
      if (outcome.kind === "rejected") return json({ ok: false, error: outcome.message }, 400);

      const [order] = await attachBuyerProfiles(env.DB, [outcome.order]);
      return json({ ok: true, order });
    }

    // Прибирання — теж номер у запиті, а не в шляху: це дія над записом, і
    // адреса з номером замовлення в ній нічого не додає.
    if (request.method === "DELETE") {
      if (new URL(request.url).pathname.endsWith("/status")) {
        return json({ ok: false, error: "Method not allowed" }, 405);
      }

      const params = new URL(request.url).searchParams;
      const shopId = positiveId(params.get("shop"));
      const orderId = positiveId(params.get("id"));
      if (shopId === null || orderId === null) return json({ ok: false, error: "Missing id" }, 400);

      const outcome = await service.remove(shopId, identity.userId, orderId);
      if (outcome.kind === "not_found") return json({ ok: false, error: "Not found" }, 404);
      return json({ ok: true, id: orderId });
    }

    return json({ ok: false, error: "Method not allowed" }, 405);
  } catch (e: unknown) {
    apiLog.error("Shop orders error", e);
    return json({ ok: false, error: FAILURE }, 500);
  }
}

/** `GET /api/user/shop/statuses` — статуси свого магазину. */
export async function handleUserShopStatuses(request: Request, env: Env): Promise<Response> {
  const identity = await resolveUserId(request, env);
  if (!identity.ok) return identity.response;

  const shopId = positiveId(new URL(request.url).searchParams.get("shop"));
  if (shopId === null) return json({ ok: false, error: "Missing shop" }, 400);

  try {
    const statuses = await new ShopOrdersService(env).statuses(shopId, identity.userId);
    if (statuses === null) return json({ ok: false, error: "Not found" }, 404);
    return json({ ok: true, statuses });
  } catch (e: unknown) {
    apiLog.error("Shop statuses error", e);
    return json({ ok: false, error: FAILURE }, 500);
  }
}

/**
 * `POST /api/public/shop/orders/quick` — швидке замовлення одним тапом.
 *
 * Тіло — лише позиції: контакт і фото покупця сервер бере з Telegram, тож
 * анкети тут немає. Магазин, як і в звичайному замовленні, приходить адресою і
 * перевіряється запитом до бази.
 */
export async function handlePublicShopQuickOrder(request: Request, env: Env): Promise<Response> {
  const identity = await resolveUserId(request, env);
  if (!identity.ok) return identity.response;

  const slug = (new URL(request.url).searchParams.get("shop") ?? "").trim();
  if (!slug) return json({ ok: false, error: "Missing shop" }, 400);

  const parsed = await readBody(request, orderBody);
  if (!parsed.ok) return parsed.response;

  try {
    const outcome = await new QuickOrderService(env).place(slug, identity.userId, parsed.body);
    if (outcome.kind === "not_found") return json({ ok: false, error: "Not found" }, 404);
    if (outcome.kind === "rejected") return json({ ok: false, error: outcome.message }, 400);
    return json({ ok: true, order: outcome.order });
  } catch (e: unknown) {
    apiLog.error("Quick shop order error", e);
    return json({ ok: false, error: "Не вдалося надіслати замовлення" }, 500);
  }
}

/**
 * `POST /api/public/shop/orders` — прийняти замовлення.
 *
 * Без авторизації за номером магазину, але **не без покупця**: ідентичність
 * потрібна, щоб замовлення було кому показати й кому відповісти. Видимість
 * магазину при цьому відбирає запит до бази (`publicShopBySlug`), а не цей файл.
 */
export async function handlePublicShopOrders(request: Request, env: Env): Promise<Response> {
  const identity = await resolveUserId(request, env);
  if (!identity.ok) return identity.response;

  const slug = (new URL(request.url).searchParams.get("shop") ?? "").trim();
  if (!slug) return json({ ok: false, error: "Missing shop" }, 400);

  const parsed = await readBody(request, orderBody);
  if (!parsed.ok) return parsed.response;

  try {
    const outcome = await new ShopOrdersService(env).place(slug, identity.userId, parsed.body);
    if (outcome.kind === "not_found") return json({ ok: false, error: "Not found" }, 404);
    if (outcome.kind === "rejected") return json({ ok: false, error: outcome.message }, 400);
    return json({ ok: true, order: outcome.order });
  } catch (e: unknown) {
    apiLog.error("Shop order place error", e);
    return json({ ok: false, error: "Не вдалося надіслати замовлення" }, 500);
  }
}
