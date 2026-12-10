# api-dev

Cloudflare Worker: єдиний REST API для wwwuabot (D1 + KV).

## Налаштування

- **D1:** `wwwuabot-db-dev` (біндинг `DB`)
- **KV:** `CONTENT_KV`
- **Секрети:** `BOT_TOKEN`, `SECRET_TOKEN`, `ADMIN_SECRET`, `SENTRY_DSN` (необовʼязковий)
- **Середовище:** `ENVIRONMENT = "dev"` — задеплоєний лише дев-воркер, прода немає

`ADMIN_SECRET` — пароль входу в адмінку й ключ підпису cookie `admin_session`.
Усі адмін-маршрути (`/api/admin/*`, `/api/portal/*`, `/api/bot/*`) авторизуються
виключно цією cookie — секретів у заголовках немає (`docs/PROJECT_RULES.md` §5 і §7).

Ідентичність користувача береться **тільки** з підписаного Telegram `initData`
(`src/shared/identity.ts`): `resolveUserId()` — обовʼязкова, `tryResolveUserId()` — для
публічних ендпоїнтів. `X-Telegram-User-Id`, cookie `user_id` і `?user_id=` не приймаються.

## Фреймворку немає

Маршрутизація — розбір `pathname` у `src/router.ts` + контролери в `src/controllers/`.
Сервіси з бізнес-логікою — в `src/services/`. Увесь інвентар шляхів із групами доступу —
`docs/API.md` (генерований, `npm run doc:api`).

## Ендпоїнти здоров'я

`GET /health` (liveness, без БД і KV) і `GET /health/deep` (D1 + KV, **503** при деградації) —
саме другий опитує зовнішній монітор. Правила, кроки для власника й чому `/health` на цю роль не
годиться — [`docs/MONITORING.md`](../docs/MONITORING.md).
