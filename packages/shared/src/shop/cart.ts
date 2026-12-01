/**
 * Кошик покупця: **номери товарів і кількості, і нічого більше** — ціну називає
 * база на момент замовлення. Межі ті самі, що в прийомі замовлення
 * (`ORDER_ITEMS_MAX`, `ORDER_QTY_MAX`), а сума рахується лише з тих цін, де є
 * число. Розгорнуто — `docs/SHOP_ORDERS.md` §6 і `docs/PRODUCTS.md` §3.
 *
 * @module @wwwuabot/shared/shop
 */

import { ORDER_ITEMS_MAX, ORDER_QTY_MAX, orderNeedsShipping } from "./orders";
import type { OrderItemInput } from "./orders";
import type { ShopProduct } from "./types";

/**
 * Типова одиниця грошей: у ній рахують ціни без одиниці й нею ж підписана
 * сума, коли позиції названо різними одиницями.
 */
export const DEFAULT_CURRENCY = "₴";

/** Позиція кошика: товар і скільки його взяли. */
export interface CartLine {
  productId: number;
  qty: number;
}

/** Кількість у межах, які приймає сервер: 1…`ORDER_QTY_MAX`. */
function clampQty(raw: number): number {
  const value = Math.floor(Number(raw));
  if (!Number.isFinite(value) || value < 1) return 1;
  return Math.min(value, ORDER_QTY_MAX);
}

/**
 * Додати товар; повторний дотик **додає**, а не замінює кількість.
 *
 * Те саме правило, що в прийомі замовлення (`cleanOrderItems`): покупець, який
 * торкнувся двічі, замовив два — і мовчазне «останній переміг» зменшило б
 * кошик без його відома. Стеля позицій спиняє ріст списку, а не кількості.
 */
export function cartAdd(lines: CartLine[], productId: number, qty = 1): CartLine[] {
  if (!Number.isInteger(productId) || productId <= 0) return lines;

  const existing = lines.find((line) => line.productId === productId);
  if (existing) {
    return lines.map((line) =>
      line.productId === productId ? { ...line, qty: clampQty(line.qty + clampQty(qty)) } : line,
    );
  }
  if (lines.length >= ORDER_ITEMS_MAX) return lines;

  return [...lines, { productId, qty: clampQty(qty) }];
}

/** Поставити кількість позиції; `0` і менше — прибирає її (`cartRemove`). */
export function cartSetQty(lines: CartLine[], productId: number, qty: number): CartLine[] {
  if (Math.floor(Number(qty)) < 1) return cartRemove(lines, productId);

  return lines.map((line) =>
    line.productId === productId ? { ...line, qty: clampQty(qty) } : line,
  );
}

export function cartRemove(lines: CartLine[], productId: number): CartLine[] {
  return lines.filter((line) => line.productId !== productId);
}

/** Скільки всього одиниць у кошику — число на кнопці, а не кількість позицій. */
export function cartCount(lines: readonly CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.qty, 0);
}

/**
 * Чи потрібна доставка хоч чомусь у кошику.
 *
 * Питаємо за **кошиком**, а не за одним товаром (те саме правило, що в
 * `orderNeedsShipping`): змішане замовлення мусить дістати адресу, бо фізичній
 * частині її нікуди подіти. Виду, якого більше немає в магазині, тут немає —
 * його не було в кошику.
 */
export function cartNeedsShipping(
  lines: readonly CartLine[],
  products: readonly ShopProduct[],
): boolean {
  const kinds = cartProducts(lines, products).map((product) => product.kind);
  return orderNeedsShipping(kinds);
}

/**
 * Товари кошика в порядку, у якому їх набрали.
 *
 * Товар, якого більше немає в магазині, **пропускається**: показати його ціну
 * нема звідки, а замовлення з ним однаково відхилить сервер. Саме тому
 * `cartLines` рахує позиції вже з того, що лишилось, — і покупець бачить
 * кошик, з якого зникле прибрано, а не суму з привидом.
 */
export function cartProducts(
  lines: readonly CartLine[],
  products: readonly ShopProduct[],
): ShopProduct[] {
  const byId = new Map(products.map((product) => [product.id, product]));
  return lines
    .map((line) => byId.get(line.productId))
    .filter((product): product is ShopProduct => product !== undefined);
}

/** Позиції для замовлення — те, що надсилають на сервер (`OrderItemInput`). */
export function cartLines(
  lines: readonly CartLine[],
  products: readonly ShopProduct[],
): OrderItemInput[] {
  const available = new Set(products.map((product) => product.id));
  return lines
    .filter((line) => available.has(line.productId))
    .map((line) => ({ productId: line.productId, qty: line.qty }));
}

/**
 * Число з ціни-тексту; `null` — у ній числа немає.
 *
 * Ціна в магазині — текст («2 000 ₴», «від 300 грн», «договірна»), і **це не
 * помилка даних**, а спосіб продавати. Тому беремо перше число, яке є, а
 * «договірна» чесно лишається без числа: вигадати нуль означало б показати
 * покупцеві безкоштовне замовлення.
 */
export function parsePriceAmount(price: string): number | null {
  const match = /(\d[\d\s\u00a0]*(?:[.,]\d+)?)/u.exec(price);
  if (!match) return null;

  const value = Number(match[1].replace(/[\s\u00a0]/gu, "").replace(",", "."));
  return Number.isFinite(value) ? value : null;
}

/**
 * Скільки знаків після коми в ціні: «USD 2.40» → 2, «320 ₴» → 0.
 *
 * Сума не округлюється до цілого: «4.80» у сумі округлилося б до «5», а це вже
 * **інша цифра в грошах**. Дробову частину беремо з кінця рядка, бо в «8,5 × 11
 * дюймів» кома з цифрою теж є, і це розмір, а не копійки (`docs/PRODUCTS.md` §3).
 */
export function priceDecimals(price: string): number {
  const match = /([.,])(\d+)\s*\D*$/u.exec(price.trim());
  return match ? match[2].length : 0;
}

/**
 * Одиниця грошей, названа в ціні: «USD 6.00» → `USD`, «320 ₴» → `₴`, «$6» → `$`.
 *
 * Одиниця береться з **тексту ціни**, а не з константи платформи: магазин у
 * доларах інакше показував би покупцеві «18 ₴» за те, що коштує 18 доларів.
 * `null` — одиниці в ціні немає («договірна», «150»), тоді чинна типова; число
 * вимагаємо разом з одиницею, бо «USD» без цифри — не ціна, а слово.
 */
export function priceCurrency(price: string): string | null {
  const text = price.trim();
  if (!text || !/\d/u.test(text)) return null;

  // Код валюти словом: «USD 6.00», «6,00 EUR», «1 200 UAH».
  const code = /\b(USD|EUR|UAH|GBP|PLN|CAD|AUD|CHF|JPY|TRY)\b/iu.exec(text);
  if (code) return code[1].toUpperCase();

  // Знак валюти: «$6», «6 €», «320 ₴».
  const symbol = /[$€£¥₴₺₽]/u.exec(text);
  return symbol ? symbol[0] : null;
}

/**
 * Число з розділювачами розрядів і знаком валюти: «1 250 ₴», «$18», «4.80 USD».
 *
 * Знак стоїть так, як пишуть самі ці гроші (перед числом для знаків, після — для
 * `₴` і кодів словом), а розряди тримає нерозривний пробіл: перенос «1» / «250»
 * читався б як два різні числа. `decimals` — це точність, а не прикраса: скільки
 * знаків має сума, вирішує ціна (`priceDecimals`), нуль лишає її цілою.
 * Розділювач — крапка, бо нею пишуть ціни самі магазини; розряди групуємо лише в
 * цілій частині («4.80» — це не «4.8 0»). Порожня одиниця — сума без валюти,
 * так показують разом, у якому позиції названо різними одиницями (`cartTotal`).
 */
export function amountLabel(
  amount: number,
  currency: string = DEFAULT_CURRENCY,
  decimals = 0,
): string {
  const [whole, fraction] = amount.toFixed(decimals).split(".");
  const digits =
    whole.replace(/\B(?=(\d{3})+(?!\d))/gu, "\u00a0") + (fraction ? `.${fraction}` : "");
  if (!currency) return digits;
  return /^[$€£¥₺₽]/u.test(currency) ? `${currency}${digits}` : `${digits} ${currency}`;
}

/**
 * Сума позиції: ціна × кількість.
 *
 * `null` — у ціні немає числа («договірна», «за домовленістю»). Нуль тут
 * замість `null` показав би покупцеві безкоштовне замовлення — те саме
 * правило, за яким `cartTotal` не вигадує суму.
 */
export function cartLineTotal(price: string, qty: number): number | null {
  const amount = parsePriceAmount(price);
  return amount === null ? null : amount * qty;
}

/**
 * Сума позиції одним підписом: «4.80 USD» — те, що показують і плитка вітрини,
 * і картка товару. Спільна вона тому, що поверхонь дві, а гроші одні: два місця
 * з власним складанням розійшлися б тихо. `null` — ціна без числа («договірна»):
 * підсумок тоді не називають узагалі, бо нуль читався б як безкоштовний товар.
 */
export function cartLineLabel(price: string, qty: number): string | null {
  const line = cartLineTotal(price, qty);
  if (line === null) return null;
  return amountLabel(line, priceCurrency(price) ?? DEFAULT_CURRENCY, priceDecimals(price));
}

/** Що показувати замість суми, коли частина цін — домовленість. */
export interface CartTotal {
  /** Сума відомих цін; `null` — жодної відомої (самі домовленості). */
  amount: number | null;
  /** Хоч одна позиція має ціну без числа — сума неповна, і це видно словом. */
  hasUnknown: boolean;
  /** Скільки одиниць у кошику — разом із тими, чиєї ціни не знаємо. */
  count: number;
  /**
   * Одиниця суми, **спільна** для поцінованих позицій; `null` — вони названі
   * різними одиницями, і тоді сума йде без валюти (підробити одну не можна).
   */
  currency: string | null;
  /**
   * Скільки знаків після коми має сума — **найбільше** серед поцінованих
   * позицій: у кошику з «320 ₴» і «2.40 ₴» сума мусить показати копійки, бо
   * вони є в одній із цін.
   */
  decimals: number;
}

/**
 * Разом по кошику: сума **того, що можна порахувати**, і позначка неповноти.
 *
 * Це не «сума замовлення»: замовлення не має суми взагалі, бо ціну називає
 * продавець. Тут лише довідка для покупця, і вона мусить бути чесною — саме
 * тому `hasUnknown` окремим полем, а не нуль у сумі.
 */
export function cartTotal(lines: readonly CartLine[], products: readonly ShopProduct[]): CartTotal {
  const byId = new Map(products.map((product) => [product.id, product]));
  let amount = 0;
  let known = false;
  let hasUnknown = false;
  let count = 0;
  let decimals = 0;
  // Одиниці саме поцінованих позицій: ціна без числа одиниці не називає, і
  // входити нею в суму означало б вибирати валюту за «договірною».
  const units = new Set<string>();

  for (const line of lines) {
    // Товар, якого більше немає, у суму не входить — як і в кошику на екрані.
    const product = byId.get(line.productId);
    if (!product) continue;

    count += line.qty;
    const price = parsePriceAmount(product.price);
    if (price === null) {
      hasUnknown = true;
      continue;
    }
    known = true;
    amount += price * line.qty;
    decimals = Math.max(decimals, priceDecimals(product.price));
    units.add(priceCurrency(product.price) ?? DEFAULT_CURRENCY);
  }

  const [only] = units;
  return {
    amount: known ? amount : null,
    hasUnknown,
    count,
    currency: units.size === 1 ? only : null,
    decimals,
  };
}
