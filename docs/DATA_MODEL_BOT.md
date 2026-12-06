# Стан бота: переписка, віджети, звіти

**Власник факту:** що бот пам'ятає про чат: рядки переписки, активний екран віджета й звіти агента.

Частина моделі даних; карта й точка входу — [`DATA_MODEL.md`](./DATA_MODEL.md).
Сусіди: [`DATA_MODEL_CONTENT.md`](./DATA_MODEL_CONTENT.md) — сценарії, [`WIDGETS.md`](./WIDGETS.md) — віджети,
[`DATA_MODEL_INDEXES.md`](./DATA_MODEL_INDEXES.md) — індекси.

**Джерело правди — реєстр `packages/shared/src/database/tables.ts`;** гейт `npm run check:db`
друкує той самий список, що й дашборд Cloudflare.

## Таблиці

| Таблиця | Власник | Хто створює | Хто читає / пише | Призначення |
|---|---|---|---|---|
| `webhook_updates` | `bot-dev` | bot-dev (`claimUpdate`) | **bot-dev пише й читає** | **журнал доставлених апдейтів:** `update_id` — `PRIMARY KEY`, `received_at`. Повторна доставка того самого апдейта не обробляється вдруге. Старші за 48 годин прибираються; правила — [`IDEMPOTENCY.md`](./IDEMPOTENCY.md) |
| `bot_messages` | `bot-dev` | bot-dev (`recordBotMessage`) | bot-dev — обидва боки розмови; api-dev — читання в адмінці (`/api/admin/users/:id/messages`) і лист адміна | **переписка людини з ботом:** `direction` (`in` — людина, `out` — бот), `message_id` — номер у Telegram, `kind` (`text` / `command` / `photo` / `rich` / `sticker` / `other`), `text` (для rich — HTML екрана), `meta` — JSON. `edited_at` / `deleted_at` — позначки правки й видалення; видалення в Telegram рядок не стирає. Правку й видалення (до 48 годин) робить **бот** за підписаним каналом `api-dev → bot`; адмінка лише просить, а рядок оновлюється після «ok» Telegram |
| `bot_widget_messages` | `bot-dev` | bot-dev | **bot-dev пише й читає** | **повідомлення-віджет:** `user_id` → `message_id`, `widget_id`, `lookup`, `chat_data`. Потрібне, щоб тап знав, який екран зараз у чаті |
| `agent_reports` | `bot-dev` | bot-dev | **bot-dev пише й читає** | **звіти агента:** `run_id` (унікальний) → `status`, `sha`, `branch`, `html`, `message_id`. `html` — точний rich-текст, який пішов у чат, тож історія відтворюється без перерахунку |
