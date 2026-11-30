# Колекції людини

**Власник факту:** усе, що людина збирає про себе: обране, нотатки, контакти, трекери, дати, системи аналізу й самооцінка.

Частина моделі даних; карта й точка входу — [`DATA_MODEL.md`](./DATA_MODEL.md).
Сусіди: [`DATA_MODEL_CORE.md`](./DATA_MODEL_CORE.md) — люди, [`DATA_MODEL_INDEXES.md`](./DATA_MODEL_INDEXES.md) — індекси,
[`COLLECTIONS.md`](./COLLECTIONS.md) — правила колекцій.

**Джерело правди — реєстр `packages/shared/src/database/tables.ts`;** гейт `npm run check:db`
друкує той самий список, що й дашборд Cloudflare.

## Таблиці

| Таблиця | Власник | Хто створює | Хто читає / пише | Призначення |
|---|---|---|---|---|
| `favorites` | `api-dev` | api-dev (`ensureTables` у `favorites.controller`) | api-dev: `/api/favorites` | особисті лайки: лише посилання на сутність, назва й доступ перевіряються при читанні ([`FAVORITES.md`](./FAVORITES.md)) |
| `notes` | `api-dev` | api-dev (`ensureTables` у `notes.controller`) | api-dev: платформа — `/api/notes`, панель — `/api/admin/notes` | нотатки: чернетки людини (`scope = 'user'`, власник — Telegram-id із **підписаного `initData`**) і нотатки про проєкт з панелі (`scope = 'admin'`, власник — акаунт cookie-сесії). `tags` — JSON-масив |
| `contacts` | `api-dev` | api-dev (`ensureTables` у `contacts.controller`) | api-dev: довідник — `/api/contacts`; **bot-dev пише вхід у бота та `username`**, **api-dev — вхід на платформу** | контакти людини: **один рядок = один контакт**, а лінк — **одне з його полів** (`code` з `UNIQUE`, це і є payload бота `inv-8f3k2q`). `username` пише бот, `owner_id` — Telegram-id із **підписаного `initData`**. Правила — [`COLLECTIONS.md`](./COLLECTIONS.md) |
| `trackers` | `api-dev` | api-dev (`ensureTables` у `trackers.controller`) | api-dev: `/api/user/trackers` | трекери людини: один ряд «мірка → запис» на всі мірки (`unit`, `step`, `goal`, межі), `priority` — ранг 1–9 (`NULL` — не заданий), `source` — звідки копія, `is_public` — визначення відкрите іншим, `position` — порядок серед сусідів ([`TRACKERS.md`](./TRACKERS.md)) |
| `tracker_entries` | `api-dev` | api-dev (`ensureTables` у `trackers.controller`) | api-dev: `/api/user/trackers/entry` | дотики: рядок на день, число й момент запису (`logged_at`); записів за день може бути багато, аналітика бере їх суму; `owner_id` — для читання стрічки одним запитом |
| `my_dates` | `api-dev` | api-dev, `ensureMyDatesSchema` у `services/my-dates.service.ts` | api-dev: `/api/my-dates` (`GET`/`POST`/`PUT`/`DELETE`) | **дати людини — рядками**, а не JSON-ом у `users`: ключ `(user_id, id)`, `date` — рядок `рррр-мм-дд`, бо його порівнює й сортує сам SQL. Кожна зміна б'є в один рядок, тому два записи з фронтенду не заглибнуть один на одний. `type` — **власне слово людини**, а не ключ із переліку ([`GLOSSARY.md`](./GLOSSARY.md) — «Вид товару» пояснює, чому перелік не замикає) |
| `mydate_analysis` | `api-dev` | api-dev, `getAnalysis` | api-dev | кеш астрологічного аналізу на дату (KV — швидкий шар) |
| `analysis_systems` | `api-dev` | api-dev, `ensureTables` | api-dev: `/api/mydate/systems` | **системи аналізу — дані, а не код**: `parameters` — JSON, `position` — порядок, `implemented` — «є формула». Додати систему можна рядком у базі, без деплою |
| `assessment_results` | `api-dev` | api-dev, `ensureTables` у `assessments.controller` | api-dev: `/api/user/assessments` (проходження, історія, а разом з ними й анонімний розподіл `peers`) | **результат самооцінки — рядок на шкалу:** бал зберігається **разом із відповідями**, а `raw` / `percent` / `band_key` / `needs_attention` — **знімки на момент проходження**, тож зміна шкали чи порога не переписує минуле. Власник стоїть у `WHERE` кожного читання ([`ASSESSMENTS.md`](./ASSESSMENTS.md), [`ASSESSMENT_PEERS.md`](./ASSESSMENT_PEERS.md)) |

### `contacts`: два входи — дві дати, і жодну не пише власник

Людина може зайти в бота за лінком і **не відкрити платформу**: це **часткове** приєднання, і без
другої дати його не було б видно. Тому замість однієї колонки «приєднався» — три:

| Колонка | Хто пише | Що це |
|---|---|---|
| `joined_user_id` | бот (`ctx.from`) | **хто** прийшов — id людини, не вгаданий власником |
| `joined_bot_at` | бот, при `?start=<код>` | вхід **у бота** (часткове приєднання) |
| `joined_platform_at` | `api-dev`, на першому ж запиті з підписом | вхід **на платформу** (повне приєднання) |
| `username` | бот, при `?start=<код>` | Telegram-юзернейм людини — власник його **не вписує й не бачить до переходу** |

Правити ці колонки не може ніхто, крім того, хто бачив перехід: вписане руками число робило б
контакт «приєднаним», а лінк — «використаним» без жодного переходу. Закріплення — **один раз**:
`WHERE joined_user_id IS NULL` стоїть у самому `UPDATE`, який робить `bot-dev`, тож другий, хто
відкриє той самий лінк, контакту не змінить (але й не зламає закріпленого). Власник за власним
лінком контактом не стає, а `username` бот пише лише тоді, коли його ще немає (`COALESCE`) —
перехід не має права переписати те, що вже стоїть. Тіла запиту **`/api/contacts` не читає
взагалі**: надісланий клієнтом хендл не створив би контакту з чужим ім'ям.
