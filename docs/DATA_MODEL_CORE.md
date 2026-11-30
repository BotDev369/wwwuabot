# Ядро: люди, проєкти й доступ

**Власник факту:** хто такий користувач, що таке проєкт і членство, перемикачі фіч і прохання про доступ.

Частина моделі даних; карта й точка входу — [`DATA_MODEL.md`](./DATA_MODEL.md).
Сусіди: [`DATA_MODEL_CONTENT.md`](./DATA_MODEL_CONTENT.md) — контент, [`DATA_MODEL_PEOPLE.md`](./DATA_MODEL_PEOPLE.md) — колекції,
[`ENTRY_MODES.md`](./ENTRY_MODES.md) — режими входу, [`DATA_MODEL_INDEXES.md`](./DATA_MODEL_INDEXES.md) — індекси.

**Джерело правди — реєстр `packages/shared/src/database/tables.ts`;** гейт `npm run check:db`
друкує той самий список, що й дашборд Cloudflare.

## Таблиці

| Таблиця | Власник | Хто створює | Хто читає / пише | Призначення |
|---|---|---|---|---|
| `users` | `bot-dev` | bot-dev, `createUser` | bot-dev (стан, профіль, блокування, `telegram_json`); api-dev (адмін-CRUD, `/api/user/profile`, `platform_username`, `my_dates`, публічний профіль — `photo_url` / `about` / `profile_public*`) | стан користувача Telegram: `tenant_id` — проєкт, у якому людина зараз у боті (`/start p_<key>`, D28; `NULL`/`1` — головний); профіль, роль, тариф, блокування, **ім'я на платформі**. Профіль і видимість — [`VISIBILITY.md`](./VISIBILITY.md). `created_at` ставить `createUser`: у живій базі колонка `NOT NULL` без значення за замовчуванням, а `ensureTables` констрейнтів не переписує |
| `settings` | `bot-dev` | bot-dev, `SettingsRepository.initialize` | bot-dev | один рядок (`id = 1`): `chat_id` груп, прапорець активності |
| `tenants` | `api-dev` | api-dev, `ensureDefaultTenant` (головний проєкт) | api-dev: `/api/admin/tenants` (список, заведення), `/api/user/tenant` (який зараз) | **проєкт (орендар):** `key` — адреса в deep link (`?startapp=p_<key>`) і `UNIQUE` у `CREATE TABLE`; `name`, `status`, `join_mode` — режим входу (`request` типово, `open` — безкоштовний вступ; [`ENTRY_MODES.md`](./ENTRY_MODES.md)). Один рядок = один клієнт у спільному ядрі (D25) |
| `tenant_members` | `api-dev` | api-dev, `ensureDefaultTenant` | api-dev: резолвер проєкту (`shared/tenant.ts`) | **членство людини в проєкті:** ключ `(tenant_id, user_id)`, `role` — `owner`/`member`. Заводить власник проєкту, вступ у режимі `open` або підтвердження прохання в адмінці. Головний проєкт членства не потребує (D26) |
| `tenant_features` | `api-dev` | api-dev (`ensureTables`) | api-dev: `/api/screens` і гейт фіч; **bot-dev читає** перед дією кошика | **перемикачі фіч проєкту:** ключ `(tenant_id, feature_key)`, `enabled = 0` — вимкнено, рядка немає — увімкнено (типове «так» живе в правилі читання). Реєстр — [`FEATURES.md`](./FEATURES.md) |
| `access_requests` | `api-dev` | api-dev, `ensureTables` у `access-request.controller` та `access-requests-admin.controller`; **bot-dev** — `modules/access/contact/flow` | api-dev; **bot-dev пише** зверження з чату | **повідомлення адміну** — зі сторінки відмови **або з діалогу в чаті** (`bot-dev`): `user_id` — обов'язковий Telegram-id (на платформі з підписаного `initData`, у чаті — `ctx.from`). `tenant_id` — проєкт, у який просяться (`NULL` — повідомлення адміну про продукт). Єдиний шлях поза гейтом допуску, який **пише**. Незавершена чернетка — не тут, а в `users.admin_dialog_text`. З панелі — CRUD під `/api/admin/access-requests` і `POST …/approve` (членство в проєкті прохання): правиться лише текст, автора не рухають |

### Дві різні «імена» в `users`

| Колонка | Хто пише | Що це |
|---|---|---|
| `username` | бот (`ctx.from`) | Telegram-юзернейм людини: ми його **не обираємо**, він може бути відсутнім або змінитись |
| `platform_username` | сам користувач (TWA → `/api/user/username`) | ім'я на wwwuabot — головне ім'я в продукті; правила одні на всі поверхні (`packages/shared/src/user/platform-username.ts`), зайняте → **409** |
| `telegram_json` | бот (`ctx.from` як JSON) | усе, що Telegram віддав про людину, **як є** — щоб профіль показував справжні дані, а не перелік, який ми склали самі |
