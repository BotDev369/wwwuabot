# Переписка людей

**Власник факту:** розмови, повідомлення, вкладення й чернетки — і чому непрочитане не колонка.

Частина моделі даних; карта й точка входу — [`DATA_MODEL.md`](./DATA_MODEL.md).
Сусіди: [`DATA_MODEL_CORE.md`](./DATA_MODEL_CORE.md) — люди, [`MESSAGES.md`](./MESSAGES.md) — правила переписки,
[`DATA_MODEL_INDEXES.md`](./DATA_MODEL_INDEXES.md) — індекси.

**Джерело правди — реєстр `packages/shared/src/database/tables.ts`;** гейт `npm run check:db`
друкує той самий список, що й дашборд Cloudflare.

## Таблиці

| Таблиця | Власник | Хто створює | Хто читає / пише | Призначення |
|---|---|---|---|---|
| `conversations` | `api-dev` | api-dev (`ensureTables` у `messages.controller`) | api-dev: `/api/messages` | переписка людей; модель і правила — [`MESSAGES.md`](./MESSAGES.md) |
| `messages` | `api-dev` | api-dev (`ensureTables` у `messages.controller`) | api-dev: `/api/messages/*` | повідомлення розмови; схема й поведінка — [`MESSAGES.md`](./MESSAGES.md) |
| `message_media` | `api-dev` | api-dev, `ensureTables` у `services/messages/schema.ts` | api-dev: завантаження — `/api/messages/media`, сам файл — `/api/messages/media/<…>` | облік фото переписки; байти в R2 — [`MESSAGES.md`](./MESSAGES.md) |
| `message_drafts` | `api-dev` | api-dev (`ensureTables` у `messages.controller`) | api-dev: `/api/messages/compose`, `/api/messages/draft` | приватні чернетки переписки — [`MESSAGES.md`](./MESSAGES.md) |
