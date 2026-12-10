/**
 * Environment bindings for the API Cloudflare Worker.
 * Declared here once, imported by all controllers and the router.
 */
export interface Env {
  DB: D1Database;
  CONTENT_KV: KVNamespace;
  /**
   * Фото й файли магазину — R2-бакет середовища (`wwwuabot-shop-dev`).
   *
   * Байти лежать у бакеті, облік — у рядках `shop_media`: товар зберігає
   * **номери** рядків, а не адреси, бо адреса залежить від бакета й змінилася б
   * разом із ним (`docs/SHOPS.md` §5).
   *
   * Необов'язковий, як `CF_VERSION_METADATA`: він є в `wrangler.toml`, але
   * тестове оточення його не дає, а читати його буде лише магазин — тож той,
   * хто читає, сам відповідає за 503, коли біндингу немає (як із будь-якою
   * залежністю, якої може не бути в конкретному оточенні).
   */
  SHOP_MEDIA?: R2Bucket;
  /**
   * Фото в листуванні — **той самий бакет**, окремий простір ключів (`msg/`).
   *
   * Окремий бакет з'явиться разом із прод-воркером, якого ще немає (§1); доти
   * ключі розділені, тож квота й прибирання одного домену не зачіпають файли
   * іншого. Необов'язковий, як `SHOP_MEDIA` (503, коли біндингу немає).
   */
  MESSAGE_MEDIA?: R2Bucket;
  /**
   * Сирі відповіді Є-data, стиснуті gzip (`spending/…`). Окремий простір
   * ключів, як і в `MESSAGE_MEDIA`: архів джерела не змішується з файлами
   * продукту. Необов'язковий — колектор падає з дорогою помилкою в звіті,
   * якщо біндингу немає, а решта воркера працює (docs/SPENDING_COLLECTOR.md §2).
   */
  SPENDING_SNAPSHOTS?: R2Bucket;
  /**
   * Файли «Стола» — той самий бакет, окремий простір ключів (`desk/<thread>/…`).
   *
   * Окремий бакет з'явиться разом із прод-воркером, як і в `MESSAGE_MEDIA`:
   * доти домени ділять лише сховище, не ключі й не прибирання. Необов'язковий —
   * без нього маршрут файлів відповідає 503, а решта столу працює.
   */
  DESK_FILES?: R2Bucket;
  /** Токен Telegram бота — виклики api.telegram.org (налаштування вебхука). */
  BOT_TOKEN?: string;
  /**
   * Service binding до `bot-dev`: редагування й видалення повідомлень у
   * Telegram робить бот, а не API. Канал підписаний
   * (`@wwwuabot/shared/security/bot-channel`); без біндингу — 503.
   */
  BOT?: Fetcher;
  /** Секрет Telegram webhook — ставиться в secret_token при setWebhook. */
  SECRET_TOKEN?: string;
  /**
   * Пароль входу в адмінку І ключ підпису cookie `admin_session`.
   *
   * Використовується лише в `auth.controller.ts` (перевірка пароля) та
   * `@wwwuabot/shared/security/session` (HMAC-підпис токена).
   * Як заголовок для API-викликів НЕ використовується — усі адмін-дії
   * йдуть виключно через cookie-сесію (див. `router.ts`, адмін-гейт).
   */
  ADMIN_SECRET?: string;
  /**
   * Пароль другого входу — Buffy. Пускає лише в стіл (`/api/admin/desk/*`) і
   * ставить cookie `desk_session`, а не адмінську. Без нього входу немає.
   */
  DESK_BUFFY_SECRET?: string;
  /**
   * Telegram-id власника продукту (Cloudflare Secret) — єдиний виняток із
   * допуску за запрошеннями, бо його не може запросити ніхто. Те саме значення,
   * що й у `bot-dev`: правило допуску спільне
   * (`@wwwuabot/shared/security/access`), тож виняток мусить бути спільним.
   */
  ADMIN_TELEGRAM_ID?: string;
  /**
   * Відкритий доступ до платформи: `"true"` пускає будь-якого користувача з
   * підписаним `initData`, без запрошення. Це dev-перемикач для перегляду й
   * тестування; у проді його немає, тож закритий продукт лишається закритим.
   */
  PLATFORM_OPEN_ACCESS?: string;
  /**
   * Ключ прев'ю-сесії (Cloudflare Secret, ≥32 символів). Потрібен лише в `dev`:
   * `/api/dev/preview-session` підписує власника тільки тому, хто надіслав його
   * в заголовку `X-Preview-Key`. Без секрету ендпоїнта немає (404).
   */
  PREVIEW_SESSION_KEY?: string;
  /**
   * DSN із Sentry. Задається як Cloudflare Secret (`wrangler secret put` або
   * Dashboard). Без нього Sentry вимкнено — воркер працює як звичайно.
   * Див. `@wwwuabot/shared/observability/sentry`.
   */
  SENTRY_DSN?: string;
  /** Середовище для подій Sentry (`dev` / `production`). */
  ENVIRONMENT?: string;
  /**
   * Репозиторій моніторингу у форматі `owner/name` — звичайна змінна в
   * `wrangler.toml` `[vars]`, не секрет. Порожнє значення = типовий.
   */
  MONITOR_GITHUB_REPO?: string;
  /**
   * Read-only токен GitHub для збору показників (Cloudflare Secret
   * `GITHUB_MONITOR_TOKEN`). Без нього публічний репозиторій читається
   * анонімно (60 запитів/год на IP воркера), приватний — не читається зовсім.
   */
  GITHUB_MONITOR_TOKEN?: string;
  /**
   * Read-only токен Cloudflare (Cloudflare Secret `CF_MONITOR_TOKEN`) —
   * знадобиться для збору по D1/KV/R2/воркерах. Поки не використовується:
   * джерело показників етапу 2.
   */
  CF_MONITOR_TOKEN?: string;
  /** Account id Cloudflare (не секрет): `/accounts/{id}/analytics` етапу 2. */
  MONITOR_CF_ACCOUNT_ID?: string;
  /**
   * Service binding до воркера `kb` — база знань для адмінки. Сам воркер
   * закритий токеном `KB_TOKEN`, тож без пари біндинг + секрет маршрут
   * відповідає 503, а решта API працює.
   */
  KB?: Fetcher;
  /** Токен `kb` (той самий `KB_TOKEN`, що й у воркері бази). */
  KB_TOKEN?: string;
  /** Binding Cloudflare `CF_VERSION_METADATA` — дає `id` релізу для Sentry. */
  CF_VERSION_METADATA?: { id?: string };
}
