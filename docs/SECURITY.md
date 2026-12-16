# Безпека: заголовки, CORS, ідентичність, сесія

**Власник правил безпеки.** Код — `packages/shared/src/security/` (`headers.ts`, `access.ts`,
`session.ts`, `telegram.ts`); групи доступу ендпоїнтів — [`API.md`](./API.md) (генерований).
Правило продукту: платформа **закрита за запрошеннями**, гейт стоїть в `api-dev` перед
маршрутизацією, а роль допуску нікого не підвищує.

## Заголовки — одна реалізація на всі воркери

`secureResponse(response, { url, csp })` з `packages/shared/src/security/headers.ts` —
єдине місце, де live усі три воркери. Кожен накладає її на **виході**, а не в кожному
контролері: новий шлях не може «забути» заголовки, бо точку входу одна.

| Заголовок | Значення | Чому |
|---|---|---|
| `X-Frame-Options` | `DENY` | адмінку не можна вбудувати в чужий iframe (clickjacking) |
| `X-Content-Type-Options` | `nosniff` | браузер не вгадує тип відповіді — класичний вектор XSS |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | не витікає внутрішній шлях у треті сторони |
| `Permissions-Policy` | `geolocation/microphone/camera = ()` | Mini App не потребує жодного з них |
| `Strict-Transport-Security` | `max-age=31536000` | лише на HTTPS: на `http://localhost` браузер заблокував би сервер уперше |

**Асети — другий шар, і в нього свої правила.** Наявні файли (`/`, `/assets/*`) шар асетів віддає
**повз воркер**, тож `secureResponse` до них не доходить. Ті самі заголовки для них лежать у
`public/_headers` обох оболонок: Vite кладе його в `dist/client/`, шар асетів застосовує правила до
відповідей, а сам файл не віддає. Значення там не «на око»: `assets-headers.test.ts` кожної
оболонки падає, якщо її `_headers` розійшовся з `applySecurityHeaders`.

## CORS — не «*»

`Access-Control-Allow-Origin: *` стояв в **обох оболонках, зокрема на HTML адмінки**: будь-який
сайт міг прочитати відповідь панелі. Тепер заголовок ставиться **лише тоді, коли `Origin` запиту
збігається з origin самого запиту**, і супроводиться `Vary: Origin` — інакше кеш віддав би
відповідь із чужим заголовком. Запити без `Origin` (service binding, розклад) заголовка не
отримують: їм він не потрібен.

## CSP: три винятки, кожен із причиною

Стандартний набір (`default-src 'self'`, `object-src 'none'`, `base-uri 'self'`,
`frame-ancestors 'none'`, `form-action 'self'`) і три відхилення, які **не можна «полагодити»**:

| Відхилення | Причина |
|---|---|
| `script-src https://telegram.org` | SDK Mini App підвантажується зі Telegram в `index.html`; без нього `window.Telegram.WebApp` не існує |
| `style-src 'unsafe-inline'` | блоки Page Builder стилізуються інлайном (`style={{…}}`) — без цього їхні стилі зникли б |
| `img-src … https:` | фото людини й товару живуть у R2, URL зовнішні |

`frame-ancestors 'none'` безпечний: Telegram відкриває Mini App як **головний документ** WebView,
а не в iframe.

**Послаблення лише на localhost** (`localhost`, `127.0.0.1`, `[::1]`): Vite вставляє інлайнові
скрипти react-refresh і HMR, тож строгий CSP зламав би дев-сервер. Без `url` береться **строгий**
варіант: незнання середовища — не привід послабити політику.

## Ідентичність і доступ

- Людина — **лише з підписаного `initData`** (`packages/shared/src/security/telegram.ts`).
  `user_id` з тіла, заголовка чи cookie не приймається: `api-dev/src/shared/identity.ts`.
- **Адмін — cookie `admin_session`**, HMAC-підпис; секрет у заголовку заборонений (тече в логи й
  ретраї, не відкликається окремо від пароля). Розбір — `packages/shared/src/security/session.ts`.
- Перевірка доступу — **чиста функція** в `packages/shared/src/security/access.ts`; що робити при
  провалі — виклик. Гейт стоїть у `api-dev/src/router.ts` перед маршрутизацією.

## Вхід лише з Mini App

Платформа й адмінка показують продукт **тільки** з підписаним `initData` від Telegram. Гейт
спрацьовує до першого кадру й до бандла: одне спільне тіло (`packages/shared/src/security/entry-gate.ts`)
обидві оболонки вставляють через `entryGatePlugin()` у `vite.config.ts` (`entry-gate-vite.ts`), тож
копій у `index.html` немає. Скрипт їде окремим файлом `/entry-gate.js` (плагін кладе його в білд і
віддає в деві), а не інлайном: `script-src` без `'unsafe-inline'` інлайновий гейт **блокує**, і
сторінка встигає блимнути продуктом. Що гейт справді виконується під цим CSP, а не лише існує
в тексті, перевіряє `npm run check:gate`: зібрана сторінка оболонки відкривається Chromium і
падає на інлайновому скрипті. Вибір «Mini App чи веб» — `mini-app.ts`, тести — `src/entry-gate.dom.test.ts`
кожної оболонки: у браузері замість продукту — екран-блок, без блимання обкладинки. Це не авторизація: гейт лише не показує інтерфейс тому, кого не
ідентифікували, — дані все одно закриває підпис у `api-dev`.

Винятки два: `localhost`/`127.0.0.1` (розробка) і ключ прев'ю платформи `?preview=<ключ>`
(секрет `PREVIEW_SESSION_KEY` в `api-dev`, див. `web-platform-dev/README.md`). Адмінка має один
вхід — кнопку бота `/admin`, яку бачить лише власник **у приватній лістці**
(`bot-dev/src/modules/admin/admin-panel.ts`): у групі кнопка Mini App не працює, тож команда там мовчить.
Тестові акаунти агента — `docs/TEST_ACCOUNTS.md`.

## Відповіді третіх сторін — дані, не істина

`200` від Telegram означає «Telegram прийняв», а не «людина побачила»; текст профілю, `callback_data`,
`widget_query.data` і текст помилки Cloudflare — недовірені рядки. Перевірка форми, екранування перед
HTML, заборона `innerHTML`/`eval` із них, межі й таймаути — [`EXTERNAL.md`](./EXTERNAL.md). Там же —
Hyrum's Law: спостережувана поведінка нашого API стає контрактом для старого Mini App у руках людей.

## Що гейт ловить, а що — ні

Тести (`headers.test.ts`, `access.test.ts`, `session.test.ts`, `telegram.test.ts`) тримають заголовки,
CORS і підпис. `npm run check:gate` додає справжній Chromium, але лише для першого кадру: інлайновий
скрипт під строгим CSP і `data-web-block`. **Не ловиться** решта, що потребує живого клієнта:
реальний релой у Telegram WebView на iOS, клікджекінг із боку Telegram, XSS через `innerHTML` у
контенті сторінок — для цього браузерний тест теж потрібен, і `jsdom` його не замінює.

## Стережить

`npm test` (тести заголовків), `npm run check:gate` (перший кадр у Chromium під строгим CSP),
`npm run check:docs` (посилання на цей документ).