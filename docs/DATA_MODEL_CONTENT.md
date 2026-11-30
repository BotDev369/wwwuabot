# Контент, адреси й дошка

**Власник факту:** сторінки платформи, дерево екранів, сценарії бота, старі адреси й оголошення дошки.

Частина моделі даних; карта й точка входу — [`DATA_MODEL.md`](./DATA_MODEL.md).
Сусіди: [`DATA_MODEL_CORE.md`](./DATA_MODEL_CORE.md) — проєкти, [`CONTENT_MODEL.md`](./CONTENT_MODEL.md) — модель контенту,
[`DATA_MODEL_INDEXES.md`](./DATA_MODEL_INDEXES.md) — індекси.

**Джерело правди — реєстр `packages/shared/src/database/tables.ts`;** гейт `npm run check:db`
друкує той самий список, що й дашборд Cloudflare.

## Таблиці

| Таблиця | Власник | Хто створює | Хто читає / пише | Призначення |
|---|---|---|---|---|
| `platform_pages` | `api-dev` | api-dev (`ensureBase`, `ensureTables` у `PagesService`) | api-dev (сторінки людини — `/api/user/pages`, рендер — `/api/scenario/:slug`); **bot-dev читає** для назви й видимості | **сторінка платформи:** `tenant_id` — проєкт, унікальність `(tenant_id, slug)`; `slug`, `page_data`, `template_key`, `owner_id`/`admin_ids`/`is_public`/`viewer_ids`, `is_active`. Одна сторінка — один рядок ([`PAGES.md`](./PAGES.md)) |
| `platform_screens` | `api-dev` | api-dev (seed — `scripts/migrations/*-screens-registry.sql` із `packages/shared/src/screens/registry.json`) | api-dev: `GET /api/screens` для оболонки; журнал читає ключі | **екран платформи:** `tenant_id` — проєкт, унікальність `(tenant_id, key)`; `key` (ідентичність), `parent_key` (звідси хлібний шлях), `title`, `icon`, `sort_order`, `in_menu`, `page_data` (слова). Шаблон адреси лишається в коді — роутер не буває даними ([`SCREEN_TEXTS.md`](./SCREEN_TEXTS.md)) |
| `bot_scenarios` | `api-dev` | api-dev (`ensureTables`) | **bot-dev читає** | **сценарій бота:** `tenant_id` — проєкт, унікальність `(tenant_id, lookup)`; `lookup` (ключ: команда, callback, діплінк або текст), `kind` (`widget` або `rich`), `widget_html`/`widget_data`, `rich_html`, `notify_*`. З платформою не пов'язаний |
| `slug_aliases` | `api-dev` | api-dev (`ensureTables` у `aliases.service`) | api-dev: `/api/public/redirect` (питає веб-воркер); пише `PagesService.save` при перейменуванні й міграції контенту | **старі адреси сторінок:** первинний ключ `(tenant_id, alias)`; `alias` → `slug`. Адреса незмінна після публікації, тож переїзд лишає рядок назавжди, а за ним веде `301` ([`URL.md`](./URL.md)) |
| `ads` | `api-dev` | api-dev (`ensureTables` у `ads.service`) | api-dev: своє — `/api/user/ads`, дошка — `/api/public/ads` | **оголошення дошки:** вид, заголовок, текст, ціна й місто (обидва — **текст**). `is_active` — не «чи опубліковано», а **показати на дошці**: вимкнене лишається в списку власника чернеткою. Правила — [`ADS.md`](./ADS.md) |

**`platform_pages` і `bot_scenarios`.** Дві **незалежні** речі, і плутати їх не можна: **`id`** — номер рядка
(`PRIMARY KEY`), тобто ідентичність, яка не змінюється ніколи; **`slug`** — адреса сторінки
(`NOT NULL UNIQUE`), яку редагують вільно. `platform_pages.id` зберіг номери колишньої `scenarios` — на
нього посилаються `shop_orders.shop_id` і `favorites.target_id`. У `bot_scenarios` адреси немає:
є лише `lookup`, і жодного зв'язку зі сторінкою платформи немає — `/start` у боті й головна
сторінка вебу це різні речі.
