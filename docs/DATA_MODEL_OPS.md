# Журнал, моніторинг, Є-data і «Стіл»

**Власник факту:** журнал дій, зрізи моніторингу, таблиці Є-data й теми «Стола» — службові дані, а не колекції людей.

Частина моделі даних; карта й точка входу — [`DATA_MODEL.md`](./DATA_MODEL.md).
Сусіди: [`EVENTS.md`](./EVENTS.md) — журнал, [`MONITORING.md`](./MONITORING.md) — зрізи,
[`SPENDING_SET.md`](./SPENDING_SET.md) — Є-data, [`DATA_MODEL_INDEXES.md`](./DATA_MODEL_INDEXES.md) — індекси.

**Джерело правди — реєстр `packages/shared/src/database/tables.ts`;** гейт `npm run check:db`
друкує той самий список, що й дашборд Cloudflare.

## Таблиці

| Таблиця | Власник | Хто створює | Хто читає / пише | Призначення |
|---|---|---|---|---|
| `user_events` | `api-dev` | api-dev (`ensureTables` у спільному `recordUserEvent`); **bot-dev пише** тим самим `recordUserEvent` | адмінка: `/api/admin/events`, `/api/admin/events/summary` | **журнал дій людей:** рядок на дію — `surface` (бот / платформа), `kind`, `action` (текст, `callback_data` або `METHOD /api/…`), `status`. Імена не копіюються — беруться `JOIN`-ом із `users`. Правила — [`EVENTS.md`](./EVENTS.md) |
| `metrics_snapshots` | `api-dev` | api-dev, `ensureTables` у `store.ts` | api-dev: `/api/admin/monitoring/summary`, `collect` і `scheduled` | зріз моніторингу проєкту: коли зібрано, ручний він чи за розкладом, стан, коміт і звіт колекторів |
| `metrics_values` | `api-dev` | api-dev, `ensureTables` у `store.ts` | api-dev — ті самі шляхи + історія | значення зрізу: **рядок на показник** — `(зріз, група, метрика)`, тому набір параметрів росте без зміни схеми ([`MONITORING.md`](./MONITORING.md)) |
| `spending_orgs` | `api-dev` | api-dev, `ensureTables` у `api-dev/src/services/spending/store.ts` | api-dev: колектор — лише вручну, без публічного читання | **розпорядник Є-data** так, як його називає джерело: `orgName`, `orgForm`, `kopfg`, `koatuu`, КВЕД, тип (`org_type`), головний розпорядник (`parent_edrpou`), адреса й контакти. `koatuu` мішає КАТОТТГ і старий КОАТУУ — це джерело, не наша помилка. Не копія реєстру — лише ті, за ким є що імпортувати ([`SPENDING_SET.md`](./SPENDING_SET.md) §2) |
| `spending_regions` | `api-dev` | api-dev, `ensureTables` у `api-dev/src/services/spending/store.ts` | api-dev: колектор, ендпоінт `/api/v2/regions` | **довідник областей:** `code` (= `region_id` платежу), назва й КОАТУУ. 27 рядків, перезаписуються щопрогону; не зібрані області не вигадуються |
| `spending_counterparties` | `api-dev` | api-dev, `ensureTables` у `api-dev/src/services/spending/store.ts` | api-dev: колектор — з `contractors[]` договорів і сторін платежів | **каталог контрагентів**, якого джерело не має: ЄДРПОУ, назва, місто, область. `HIDDEN` не пишеться. Порожнє поле не затирає відоме: платіж дає лише назву, договір — ще й місто |
| `spending_documents` | `api-dev` | api-dev, `ensureTables` у `api-dev/src/services/spending/store.ts` | api-dev: колектор — лише вручну | **договір:** номер, дати, сума, предмет, КПКВ; `id` — ідентифікатор джерела, тому повторний прогін оновлює рядок. `contractors` — JSON: контрагент без договору не існує, а `identifier` буває `HIDDEN` |
| `spending_transactions` | `api-dev` | api-dev, `ensureTables` у `api-dev/src/services/spending/store.ts` | api-dev: колектор — лише вручну | **платіж казначейства:** платник, отримувач, дата, сума, призначення, КЕКВ/КПК, договір. `recipt_edrpou` повторює друкарську помилку джерела; порожній код — «не оприлюднено», а не «не платили». `region_code` — зв'язок із `spending_regions` |
| `spending_sync` | `api-dev` | api-dev, `ensureTables` у `api-dev/src/services/spending/store.ts` | api-dev: колектор — лише вручну | **курсор прогону:** рядок на крок (договори розпорядника, пачка платежів) — обірваний прогін продовжується з нього, а `error` лишається при рядку, щоб причина була видна без логів |
