/**
 * Клієнт магазину — форма запиту, спільна для оболонок.
 *
 * **Два боки, і різниця між ними принципова:** власні товари читаються з-під
 * підписаного `initData` (разом із чернетками), а каталог і **список відкритих
 * магазинів** — публічні. Тримати це в одній функції означало б «залежить від того,
 * хто кличе», тобто правило, яке легко забути — а помилка тут показала б
 * чернетки покупцеві.
 *
 * **Товари їдуть разом із рядками файлів.** Галерея товару тримає **номери**
 * `shop_media`, а не адреси (`docs/SHOPS.md` §5), тож адресу з них будує той,
 * хто показує: одна відповідь на список, а не запит на кожне фото.
 *
 * **Замовлення має той самий поділ, і навіть різкіший.** Замовити можна в
 * **відкритому** магазині за адресою — від покупця потрібна лише ідентичність із
 * підписаного `initData`; а от **читати** замовлення можна лише з продавського
 * боку свого магазину. Покупцеві про його замовлення каже розмова, яку воно ж і
 * відкрило (`docs/SHOP_ORDERS.md` §8).
 *
 * **Транспорт передається аргументом** і їх два: звичайний (JSON) і
 * завантаження. Завантаження мусить іти **повз** JSON-транспорт, бо multipart
 * сам ставить `Content-Type` із межею — заголовок `application/json` зіпсував
 * би його, і сервер не розібрав би форми.
 *
 * @module @wwwuabot/shared/shop
 */

import type { CartLine } from "./cart";
import type { OrderDraftInput, OrderItemInput } from "./orders";
import type { OrderStatus } from "./statuses";
import type {
  CatalogResponse,
  MediaDeleteResponse,
  MediaListResponse,
  MediaSaveResponse,
  OrderDeleteResponse,
  OrderEditDraft,
  OrderListResponse,
  OrderSaveResponse,
  ProductDeleteResponse,
  ProductDraft,
  ProductListResponse,
  ProductSaveResponse,
  PublicShop,
  ShopMedia,
  ShopListResponse,
  ShopOrder,
  ShopProduct,
  StatusListResponse,
} from "./types";

/** Мінімум, який потрібен від JSON-транспорту оболонки. */
export interface ShopTransport {
  <T>(path: string, init?: RequestInit): Promise<T>;
}

/** Транспорт завантаження файлу: сама форма, без JSON-заголовка. */
export interface ShopUploadTransport {
  <T>(path: string, form: FormData): Promise<T>;
}

/** Товари разом із файлами, на які вони посилаються. */
export interface ShopProducts {
  products: ShopProduct[];
  media: ShopMedia[];
}

export interface ShopApi {
  /** Власні товари — разом із чернетками: їх треба бачити саме продавцю. */
  products: (shopId: number) => Promise<ShopProducts>;
  /** Зберегти: без `id` — новий, з `id` — правка свого. */
  saveProduct: (shopId: number, draft: ProductDraft) => Promise<ShopProduct | null>;
  /** Прибрати свій товар. Чужого номера тут бути не може: власника додає сервер. */
  removeProduct: (shopId: number, id: number) => Promise<void>;
  /** Каталог відкритого магазину за його адресою. */
  catalog: (shopSlug: string) => Promise<ShopProducts>;
  /** Відкриті магазини платформи — вхід у кожен за його адресою. */
  shops: () => Promise<PublicShop[]>;
  /** Власна бібліотека файлів — щоб одне фото можна було поставити двом товарам. */
  media: (shopId: number) => Promise<ShopMedia[]>;
  /** Завантажити фото: файл спершу стає рядком, потім його приєднує товар. */
  upload: (shopId: number, file: File) => Promise<ShopMedia>;
  /** Прибрати файл; товар, який на нього посилався, лишається. */
  removeMedia: (shopId: number, id: number) => Promise<void>;
  /** Замовлення свого магазину — те, що бачить продавець. */
  orders: (shopId: number) => Promise<ShopOrder[]>;
  /** Замовити у **відкритому** магазині за його адресою. */
  placeOrder: (shopSlug: string, draft: OrderDraftInput) => Promise<ShopOrder>;
  /**
   * Замовити одним тапом: дані покупця бере сервер із Telegram.
   *
   * Контакт і примітка не питаються зовсім — телефон та адресу сторони
   * узгоджують у розмові, яку відкриває саме замовлення.
   */
  quickOrder: (shopSlug: string, items: readonly OrderItemInput[]) => Promise<ShopOrder>;
  /** Поставити статус замовленню свого магазину. */
  setOrderStatus: (shopId: number, orderId: number, status: string) => Promise<void>;
  /** Змінити замовлення свого магазину: позиції, контакт, коментар (і статус теж). */
  saveOrder: (shopId: number, orderId: number, draft: OrderEditDraft) => Promise<ShopOrder>;
  /** Прибрати замовлення зі своєї черги; чужого зробити цим шляхом не можна. */
  removeOrder: (shopId: number, orderId: number) => Promise<void>;
  /** Статуси магазину: типові з його правками — те, з чого вибирає екран. */
  statuses: (shopId: number) => Promise<OrderStatus[]>;
  /** Кошик покупця в магазині — спільний із ботом. */
  cart: (shopSlug: string) => Promise<CartLine[]>;
  /** Поставити кількість позиції; нуль і менше — прибрати. */
  setCartLine: (shopSlug: string, productId: number, qty: number) => Promise<CartLine[]>;
  /** Додати до позиції — атомарно на сервері, а не «останній переміг». */
  addCartLine: (shopSlug: string, productId: number, delta?: number) => Promise<CartLine[]>;
  removeCartLine: (shopSlug: string, productId: number) => Promise<CartLine[]>;
  /** Порожній кошик після замовлення. */
  clearCart: (shopSlug: string) => Promise<CartLine[]>;
}

/** Шляхи поверхонь: свої товари, файли, каталог і замовлення. */
export interface ShopApiPaths {
  products: string;
  media: string;
  catalog: string;
  /** Список відкритих магазинів — без параметрів: відбір робить запит. */
  shops: string;
  orders: string;
  /** Зміна статусу — окремий шлях: список і дія не плутаються навіть адресою. */
  orderStatus: string;
  placeOrder: string;
  /** Швидке замовлення — окремий шлях: без анкети й з іншими перевірками. */
  quickOrder: string;
  statuses: string;
  /** Кошик покупця: читання, позиція й очищення — один шлях. */
  cart: string;
}

/** Шлях із параметрами: `?shop=…&limit=…`. */
function withQuery(path: string, params: Record<string, string | number>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) search.set(key, String(value));
  return `${path}?${search.toString()}`;
}

interface CartResponse {
  ok: boolean;
  lines?: CartLine[];
  error?: string;
}

export function createShopApi(
  fetchJson: ShopTransport,
  uploadForm: ShopUploadTransport,
  paths: ShopApiPaths,
): ShopApi {
  const read = (body: ProductListResponse | CatalogResponse): ShopProducts => ({
    products: body.products ?? [],
    media: body.media ?? [],
  });

  return {
    products: async (shopId) =>
      read(await fetchJson<ProductListResponse>(withQuery(paths.products, { shop: shopId }))),

    catalog: async (shopSlug) =>
      read(await fetchJson<CatalogResponse>(withQuery(paths.catalog, { shop: shopSlug }))),

    shops: async () => (await fetchJson<ShopListResponse>(paths.shops)).shops ?? [],

    // Номер магазину їде **в адресі**, як і в решті шляхів товарів: він називає
    // магазин, а не товар, тож у тілі він був би полем чернетки — і контролер
    // читав би його звідти, де його немає. Тіло — рівно те, що зберігаємо.
    saveProduct: async (shopId, draft) =>
      (
        await fetchJson<ProductSaveResponse>(withQuery(paths.products, { shop: shopId }), {
          method: "POST",
          body: JSON.stringify(draft),
        })
      ).product ?? null,

    removeProduct: async (shopId, id) => {
      const response = await fetchJson<ProductDeleteResponse>(
        withQuery(paths.products, { shop: shopId, id }),
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error(response.error ?? "Не вдалося прибрати товар");
    },

    media: async (shopId) =>
      (await fetchJson<MediaListResponse>(withQuery(paths.media, { shop: shopId }))).media ?? [],

    upload: async (shopId, file) => {
      const form = new FormData();
      form.set("shop", String(shopId));
      form.set("file", file);
      const response = await uploadForm<MediaSaveResponse>(paths.media, form);
      if (!response.ok || !response.media) {
        throw new Error(response.error ?? "Не вдалося завантажити файл");
      }
      return response.media;
    },

    removeMedia: async (shopId, id) => {
      const response = await fetchJson<MediaDeleteResponse>(
        withQuery(paths.media, { shop: shopId, id }),
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error(response.error ?? "Не вдалося прибрати файл");
    },

    orders: async (shopId) =>
      (await fetchJson<OrderListResponse>(withQuery(paths.orders, { shop: shopId }))).orders ?? [],

    placeOrder: async (shopSlug, draft) => {
      const response = await fetchJson<OrderSaveResponse>(
        withQuery(paths.placeOrder, { shop: shopSlug }),
        { method: "POST", body: JSON.stringify(draft) },
      );
      if (!response.ok || !response.order) {
        throw new Error(response.error ?? "Не вдалося надіслати замовлення");
      }
      return response.order;
    },

    quickOrder: async (shopSlug, items) => {
      const response = await fetchJson<OrderSaveResponse>(
        withQuery(paths.quickOrder, { shop: shopSlug }),
        { method: "POST", body: JSON.stringify({ items }) },
      );
      if (!response.ok || !response.order) {
        throw new Error(response.error ?? "Не вдалося надіслати замовлення");
      }
      return response.order;
    },

    setOrderStatus: async (shopId, orderId, status) => {
      const response = await fetchJson<OrderSaveResponse>(paths.orderStatus, {
        method: "POST",
        body: JSON.stringify({ shop: shopId, id: orderId, status }),
      });
      if (!response.ok) throw new Error(response.error ?? "Не вдалося змінити статус");
    },

    // Правка йде **тим самим тілом**, що й статус, і на той самий шлях: це
    // одна дія над одним замовленням, і другий шлях розійшовся б із першим у
    // правах та перевірках. Адреса магазину — на цей раз у тілі (`shop`), бо
    // тіло вже несе й сам запис.
    saveOrder: async (shopId, orderId, draft) => {
      const response = await fetchJson<OrderSaveResponse>(paths.orders, {
        method: "POST",
        body: JSON.stringify({ shop: shopId, id: orderId, ...draft }),
      });
      if (!response.ok || !response.order) {
        throw new Error(response.error ?? "Не вдалося зберегти замовлення");
      }
      return response.order;
    },

    removeOrder: async (shopId, orderId) => {
      const response = await fetchJson<OrderDeleteResponse>(
        withQuery(paths.orders, { shop: shopId, id: orderId }),
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error(response.error ?? "Не вдалося прибрати замовлення");
    },

    statuses: async (shopId) =>
      (await fetchJson<StatusListResponse>(withQuery(paths.statuses, { shop: shopId }))).statuses ??
      [],

    cart: async (shopSlug) =>
      (await fetchJson<CartResponse>(withQuery(paths.cart, { shop: shopSlug }))).lines ?? [],

    setCartLine: async (shopSlug, productId, qty) => {
      const response = await fetchJson<CartResponse>(withQuery(paths.cart, { shop: shopSlug }), {
        method: "PUT",
        body: JSON.stringify({ productId, qty }),
      });
      if (!response.ok) throw new Error(response.error ?? "Не вдалося оновити кошик");
      return response.lines ?? [];
    },

    addCartLine: async (shopSlug, productId, delta = 1) => {
      const response = await fetchJson<CartResponse>(withQuery(paths.cart, { shop: shopSlug }), {
        method: "PUT",
        body: JSON.stringify({ productId, delta }),
      });
      if (!response.ok) throw new Error(response.error ?? "Не вдалося оновити кошик");
      return response.lines ?? [];
    },

    removeCartLine: async (shopSlug, productId) => {
      const response = await fetchJson<CartResponse>(
        withQuery(paths.cart, { shop: shopSlug, productId }),
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error(response.error ?? "Не вдалося оновити кошик");
      return response.lines ?? [];
    },

    clearCart: async (shopSlug) => {
      const response = await fetchJson<CartResponse>(withQuery(paths.cart, { shop: shopSlug }), {
        method: "DELETE",
      });
      if (!response.ok) throw new Error(response.error ?? "Не вдалося очистити кошик");
      return response.lines ?? [];
    },
  };
}
