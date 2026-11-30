# Магазин

**Власник факту:** товар, файли R2, кошик, замовлення, знімок позиції й статуси — і що з них копія, а що посилання.

Частина моделі даних; карта й точка входу — [`DATA_MODEL.md`](./DATA_MODEL.md).
Сусіди: [`DATA_MODEL_CONTENT.md`](./DATA_MODEL_CONTENT.md) — сторінка-магазин, [`PRODUCTS.md`](./PRODUCTS.md) — товар,
[`DATA_MODEL_INDEXES.md`](./DATA_MODEL_INDEXES.md) — індекси.

**Джерело правди — реєстр `packages/shared/src/database/tables.ts`;** гейт `npm run check:db`
друкує той самий список, що й дашборд Cloudflare.

## Таблиці

| Таблиця | Власник | Хто створює | Хто читає / пише | Призначення |
|---|---|---|---|---|
| `shop_products` | `api-dev` | api-dev, `ensureTables` у `services/shop/shops.ts` | api-dev: своє — `/api/user/shop/products`, каталог — `/api/public/shop/products` | **товар магазину:** `shop_id` — **номер рядка `platform_pages`** (магазин і є сторінка), `slug` унікальний **у межах магазину**, `kind` — ключ із `PRODUCT_KINDS`, `price` — **текст**, `images` — номери `shop_media`, `category` — **розділ каталогу назвою**. Правила — [`PRODUCTS.md`](./PRODUCTS.md) |
| `shop_media` | `api-dev` | api-dev, `ensureTables` у `services/shop/shops.ts` | api-dev: своє — `/api/user/shop/media`, сам файл — `/api/shop/media/<…>` | **облік файлів R2:** рядок на файл, `r2_key` = `shop/<shop_id>/<випадкове>-<ім'я>` (`UNIQUE` — два облікові рядки на один файл зробили б ключ мертвим при видаленні одного з них). Байти — в R2, тут — ключ: товар посилається на **номери рядків** |
| `shop_carts` | `api-dev` | api-dev, `ensureTables` у `services/shop/shops.ts`; бот — `ensureTables` у `modules/search/cart.repository.ts` | api-dev: `/api/user/shop/cart` (`GET`/`PUT`/`DELETE`); бот пише прямо в D1 | **кошик покупця:** по рядку на товар магазину, ключ — `(user_id, shop_id, product_id)`, `qty` 1–99. Один кошик на веб і бота; ціну й наявність перевіряє замовлення, зниклий товар прибирається при читанні |
| `shop_orders` | `api-dev` | api-dev, `ensureTables` у `services/shop/shops.ts` | api-dev: замовлення — `/api/public/shop/orders` (швидке — `/api/public/shop/orders/quick`), черга продавця — `/api/user/shop/orders` (`GET`/`POST`/`DELETE`) | **замовлення магазину:** `status` — **ключ**, а не підпис (перейменування статусу не має переписувати історію), `contact` — JSON (склад полів залежить від виду товару), `buyer_profile` — **знімок Telegram-профілю** (ім'я, @нік, мова, фото) для швидкого замовлення, `note` — **примітка покупця**, `seller_note` — **внутрішній коментар продавця** (покупцеві його не показують — про це каже розмова), позиції — знімком поруч. Замовлення не живе ні в `users`, ні в тексті листування |
| `shop_order_items` | `api-dev` | api-dev, `ensureTables` у `services/shop/shops.ts` | api-dev: позиції пише й читає `services/shop/orders.service.ts` (окремого шляху в них немає — вони частина замовлення) | **знімок позиції:** `title`, `price`, `kind` **копіюються** на момент замовлення — інакше правка ціни заднім числом переписувала б історію, а видалений товар зникав би з уже прийнятого замовлення. `product_id` лишається посиланням, і `NOT NULL` у нього немає |
| `shop_order_statuses` | `api-dev` | api-dev, `ensureTables` у `services/shop/shops.ts` | api-dev: `/api/user/shop/statuses` | **лише відхилення від типових** (`DEFAULT_ORDER_STATUSES` у коді): перейменування (той самий ключ, свій підпис), вимкнення (`is_active = 0`) і власні статуси. Статус не видаляють — **вимикають**: підпис потрібен і для старих замовлень |
