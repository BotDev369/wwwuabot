# Індекси й унікальність: одне ім'я на базу

**Власник факту:** які індекси оголошені, чому унікальність живе в `CREATE TABLE`, а не в іменованому
індексі, і що тримає унікальність без індексу взагалі.

Частина моделі даних; карта — [`DATA_MODEL.md`](./DATA_MODEL.md). Сусіди: таблиці живуть у
[`DATA_MODEL_CORE.md`](./DATA_MODEL_CORE.md), [`DATA_MODEL_CONTENT.md`](./DATA_MODEL_CONTENT.md),
[`DATA_MODEL_PEOPLE.md`](./DATA_MODEL_PEOPLE.md), [`DATA_MODEL_MESSAGES.md`](./DATA_MODEL_MESSAGES.md),
[`DATA_MODEL_BOT.md`](./DATA_MODEL_BOT.md), [`DATA_MODEL_SHOP.md`](./DATA_MODEL_SHOP.md),
[`DATA_MODEL_OPS.md`](./DATA_MODEL_OPS.md).

**Індекси** (`indexes`) живуть поруч із таблицею, щоб не «губились» окремо від неї.
Їх оголошують п'ятнадцять таблиць — `trackers` (`idx_trackers_owner_key`, `idx_trackers_owner_active`, `idx_trackers_public`),
`tracker_entries` (`idx_tracker_entries_tracker_day`, `idx_tracker_entries_owner_day`),
`notes` (`idx_notes_scope_owner` за `(scope, owner_id)`), `contacts`
(`idx_contacts_owner`), `conversations` (`idx_conversations_peer_b`), `messages` (`idx_messages_thread`,
`idx_messages_unread`), `message_media` (`idx_message_media_owner` — квота файлів однієї людини),
`ads` (`idx_ads_owner`, `idx_ads_doska` — дошка за `(is_active, id)`),
`theme_schemes` (`idx_themes_owner`, `idx_themes_public`), `metrics_values`
(`idx_metrics_values_metric` — історія одного показника за часом, `idx_metrics_values_group` — історія групи за зрізами) і шість таблиць магазину:
`shop_products` (`idx_shop_products_shop` — товари за `(shop_id, is_active, id)`), `shop_media`,
`shop_carts` (ключ `(user_id, shop_id, product_id)` — префікс уже покриває читання кошика),
`shop_orders` (`idx_shop_orders_shop` і `idx_shop_orders_buyer` — список покупця), `shop_order_items`,
`shop_order_statuses` (кожна — за своїм `shop_id` чи `order_id`). Унікальність `contacts.code`,
`platform_pages.slug`, `bot_scenarios.lookup`, `shop_products (shop_id, slug)`, `shop_media.r2_key` і
`shop_order_statuses (shop_id, key)` тримає `UNIQUE` у самому `CREATE TABLE`, а не іменований індекс:
імена індексів у SQLite **глобальні для бази**, тому однойменний `CREATE UNIQUE INDEX IF NOT EXISTS`
на другій таблиці — не помилка, а **порожня дія**, і таблиця лишилась би без унікальності, не сказавши
про це нікому. Те саме стосується `platform_username` — його унікальність тримає сам запит
(`SELECT … WHERE platform_username = ?` перед записом).
