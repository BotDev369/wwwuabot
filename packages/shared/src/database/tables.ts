/**
 * Реєстр таблиць D1 — єдина точка правди про схему бази.
 *
 * **Навіщо це з'явилось.** DDL був розсипаний по чотирьох місцях (контролер
 * сценаріїв, фабрика контролерів, схема видаленого домену, репозиторій
 * налаштувань), а дві таблиці — `users` і `mydate_analysis` — не створював
 * **ніхто**: вони існували лише тому, що їх колись завели руками в дашборді
 * Cloudflare. На чистій базі перший же запис користувача і `/api/mydate/analysis/*`
 * падали б з `no such table`.
 *
 * **Правило.** Таблиця описується тут один раз: ім'я, власник, призначення, DDL.
 * Створювати таблицю повз цей файл заборонено — стереже `npm run check:db`.
 * Колонки не оголошуються окремим списком: вони **виводяться з самого DDL**,
 * бо два списки (DDL і «колонки») неминуче розійдуться — саме так дві копії
 * таблиці сценаріїв колись отримали різні схеми.
 *
 * **Це файл даних.** Тут немає логіки: ані `ensureTables`, ані розбору колонок.
 * Код, який застосовує ці оголошення, живе в
 * `packages/shared/src/database/ensure-tables.ts` — інакше реєстр переростає
 * 400 рядків (помилка `check:quality`) і його неможливо правити впевнено.
 *
 * **Жива база.** `ensureTables()` тільки **додає**: `CREATE TABLE IF NOT EXISTS`
 * і `ALTER TABLE … ADD COLUMN` для тих колонок, яких у наявній таблиці немає.
 * Він нічого не видаляє, не перейменовує і не змінює типів, тому його безпечно
 * викликати на базі з даними. Порядок і типи колонок у наявній таблиці мають
 * значення лише для читання — саме тому другорядні колонки оголошені з `DEFAULT`.
 *
 * **Імена індексів глобальні** для бази, а не для таблиці: однойменний
 * `CREATE UNIQUE INDEX IF NOT EXISTS` на другій таблиці — не помилка, а
 * **порожня дія**, і таблиця лишається без унікальності (так `idx_pages_slug`
 * колись зайняла `site_pages`). Збіги імен стереже `tables.test.ts`.
 *
 * @module @wwwuabot/shared/database/tables
 */

/** Хто господар таблиці: воркер, який її створює й відповідає за її дані. */
export type TableOwner = "bot-dev" | "api-dev";

export interface TableDefinition {
  /** Ім'я таблиці в D1 — те саме, що стоїть у SQL (у лапках, якщо треба). */
  readonly name: string;
  /** Воркер-власник: він і тільки він створює таблицю. */
  readonly owner: TableOwner;
  /** Одним рядком: для чого таблиця. Те саме — у `docs/DATA_MODEL.md`. */
  readonly purpose: string;
  /** `CREATE TABLE IF NOT EXISTS …` — повне оголошення. Іншого DDL не буває. */
  readonly create: string;
  /** Індекси таблиці; створюються після неї, також ідемпотентно. */
  readonly indexes?: readonly string[];
}

/**
 * Усі таблиці D1. Ключ — ім'я таблиці, і воно ж мусить стояти в `create`:
 * розбіжність ловить `check:db` (і `tables.test.ts`).
 */
export const TABLES = {
  // ── bot-dev ────────────────────────────────────────────────────────────

  /**
   * Стан користувача Telegram. Господар — `bot-dev` (він пише першим),
   * читають обидві оболонки через `api-dev`.
   *
   * **Дві різні «імена» — навмисно, і це не дубль.** `username` — те, що Telegram
   * віддав у `initData` (`@handle` людини в Telegram, ми його не обираємо);
   * `platform_username` — те, що людина обрала **на нашій платформі**, і саме воно
   * є її іменем у продукті (профіль, майбутні підписи, пошук). Друге — не копія
   * першого: у Telegram handle може бути відсутнім або змінитись, а ім'я в нас — ні.
   *
   * `telegram_json` — усе, що Telegram віддав про користувача (`ctx.from` як є),
   * щоб профіль показував **справжні** дані, а не перелічені нами поля. Пише його
   * `bot-dev` під час звернення до бота; `api-dev` цю колонку не заповнює.
   *
   * **Публічність — три колонки, а не друга таблиця.** `photo_url` — фото, яке
   * людина ставить собі **на платформі** (не аватар Telegram); `about` — «Про
   * себе»; `profile_public` — прапорець «показувати мене іншим»;
   * `profile_public_fields` — JSON-масив відкритих полів. Це все ознаки **тієї
   * самої** людини, тож живуть у її рядку: окрема таблиця `profiles` завела б
   * другий рядок на людину й друге правило «які дані публічні» (docs/PROJECT_RULES.md §7).
   * Правила набору й фільтр видимості — `@wwwuabot/shared/user/public-profile`.
   *
   * `inviter_id` — хто запросив людину (`users.user_id`); `NULL` — ніхто. Продукт
   * закритий за запрошеннями, тож це та ознака, за якою людині взагалі показують
   * контент — і в чаті, і на платформі (див.
   * `@wwwuabot/shared/security/access`). Пише його той самий перехід, що
   * закріплює контакт (`contacts.joined_user_id`), щоб «хто запросив» і «за ким
   * прийшли» не були двома різними правдами.
   *
   * `admin_dialog_open` / `admin_dialog_text` / `admin_dialog_count` /
   * `admin_panel_id` — незавершене звертення людини без допуску, яку вона пише
   * прямо в чаті (`bot-dev/src/modules/access/contact`). Це стан розмови, а не
   * окремий документ: самі звернення живуть у рядку `access_requests`, а тут
   * лише те, що людина ще не відіслала, лічильник її повідомлень і номер
   * повідомлення, під яким тримаються кнопки діалогу.
   */
  users: {
    name: "users",
    owner: "bot-dev",
    purpose:
      "Стан користувача Telegram: профіль, роль, тариф, блокування, ім'я на платформі, збережені дати.",
    create: `CREATE TABLE IF NOT EXISTS users (
        user_id INTEGER PRIMARY KEY,
        tenant_id INTEGER DEFAULT 1,
        first_name TEXT,
        last_name TEXT,
        username TEXT,
        language TEXT,
        role TEXT DEFAULT 'user',
        tariff TEXT DEFAULT 'free',
        status TEXT DEFAULT 'active',
        discount INTEGER DEFAULT 0,
        permissions TEXT DEFAULT '[]',
        is_blocked INTEGER DEFAULT 0,
        rate_limit_json TEXT,
        active_scenario TEXT,
        message_id INTEGER,
        my_dates TEXT,
        telegram_json TEXT,
        platform_username TEXT,
        photo_url TEXT,
        about TEXT,
        profile_public INTEGER DEFAULT 0,
        profile_public_fields TEXT,
        inviter_id INTEGER,
        admin_dialog_open INTEGER DEFAULT 0,
        admin_dialog_text TEXT,
        admin_dialog_count INTEGER DEFAULT 0,
        admin_panel_id INTEGER,
        created_at TEXT,
        updated_at TEXT
      )`,
  },

  settings: {
    name: "settings",
    owner: "bot-dev",
    purpose: "Один рядок (id = 1) налаштувань бота: chat_id груп і прапорець активності.",
    create: `CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY DEFAULT 1,
        bot_active INTEGER DEFAULT 1,
        group_admin TEXT DEFAULT ''
      )`,
  },

  // ── Спільне ядро: проєкти (орендарі) ───────────────────────────────────

  /**
   * Проєкт клієнта — рядок, а не набір воркерів (D25). `key` — адреса в deep
   * link `?startapp=p_<key>`; префікс `p_` відділяє її від payload'ів бота.
   * `UNIQUE` — у `CREATE TABLE`, бо імена індексів у SQLite глобальні.
   * Головний проєкт (`main`) заводить `ensureDefaultTenant`; членства він не
   * потребує (D26).
   */
  tenants: {
    name: "tenants",
    owner: "api-dev",
    purpose:
      "Tenant (project): deep-link key, display name, status and entry mode (`join_mode`: request needs approval, open joins at once). One row = one client inside the shared core.",
    create: `CREATE TABLE IF NOT EXISTS tenants (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        key TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        join_mode TEXT NOT NULL DEFAULT 'request',
        description TEXT,
        price_cents INTEGER,
        cover TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
  },

  /**
   * Членство людини в проєкті: `(tenant_id, user_id)` — рівно одне на пару.
   * `role` — `owner` або `member`; перелік спільний із ботом та оболонками
   * (`@wwwuabot/shared/tenants`). Колонка в `users` не вміє кількох проєктів.
   */
  tenant_members: {
    name: "tenant_members",
    owner: "api-dev",
    purpose:
      "Membership of a person in a project: role `owner`/`member`. The default project needs no membership.",
    create: `CREATE TABLE IF NOT EXISTS tenant_members (
        tenant_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        role TEXT NOT NULL DEFAULT 'member',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (tenant_id, user_id)
      )`,
    indexes: ["CREATE INDEX IF NOT EXISTS idx_tenant_members_user ON tenant_members(user_id)"],
  },

  /**
   * Перемикачі фіч проєкту: рядок — виняток, а не повний перелік.
   * `enabled = 0` вимикає фічу, рядка немає — ввімкнено (docs/FEATURES.md).
   */
  tenant_features: {
    name: "tenant_features",
    owner: "api-dev",
    purpose:
      "Feature switches per project: `enabled = 0` turns a feature off, no row means on. Registry lives in code (`features.json`).",
    create: `CREATE TABLE IF NOT EXISTS tenant_features (
        tenant_id INTEGER NOT NULL,
        feature_key TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (tenant_id, feature_key)
      )`,
  },

  /**
   * Спроби вступу в спільноту — лічильник антиспаму (`docs/COMMUNITIES.md`, P4).
   * Ліміт рахує і людину, і спільноту; старші за добу прибираються, щоб таблиця
   * не росла вічно.
   */
  join_attempts: {
    name: "join_attempts",
    owner: "api-dev",
    purpose:
      "Join attempts per user and per community within an hour — the anti-spam limit (BACKLOG #18). Rows older than a day are pruned.",
    create: `CREATE TABLE IF NOT EXISTS join_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        tenant_id INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_join_attempts_user ON join_attempts(user_id, created_at)",
      "CREATE INDEX IF NOT EXISTS idx_join_attempts_tenant ON join_attempts(tenant_id, created_at)",
    ],
  },

  /**
   * Відгуки про спільноту — один рядок на людину й спільноту.
   *
   * Зірки на картці каталогу та на головній спільноти рахуються **з цих же
   * рядків**, а не з окремого середнього в `tenants`: друге число розійшлося б
   * із відгуками на першій же правці.
   */
  community_reviews: {
    name: "community_reviews",
    owner: "api-dev",
    purpose:
      "One review per person per community: rating 1–5 and text. The stars on catalog cards and the community page are aggregated from these rows.",
    create: `CREATE TABLE IF NOT EXISTS community_reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tenant_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        rating INTEGER NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (tenant_id, user_id)
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_community_reviews_tenant ON community_reviews(tenant_id)",
    ],
  },

  // ── api-dev ────────────────────────────────────────────────────────────

  /**
   * **Єдине місце, де живе контент.** Рядок = сторінка вебу (`page_data`, який
   * рендерить `PageRenderer`) **разом із поданням у боті** (`caption_*`,
   * `buttons`, `rich_message`): саме так це описав власник — «два інтерфейси,
   * бот і веб; кожен рядок — одна сторінка + бот».
   *
   * Три сусідні сховища того самого — `sites` + `site_pages` (друга реалізація
   * для вебу) і `scenarios-admin` (тестова копія без читача) — видалено
   * 13.09.2026 разом із таблицями, маршрутами й сторінками: вони **дублювали**
   * цю таблицю, а не доповнювали її.
   *
   * Таблиця `pages`, яку було додано в реєстр як «цільову», видалена того ж
   * дня: на дев-базі вона не існувала, нічого не читала й нічого не
   * зберігала — тобто була п'ятим сховищем замість одного. Деталі —
   * `docs/CONTENT_MODEL.md`.
   *
   * **Адреса.** Адреса рядка одна — `slug`; саме її використовують веб-шлях і
   * payload діплінка. Подання адреси (`/dateanalysis/…` і `?start=dateanalysis_…`) будує
   * `@wwwuabot/shared/content`.
   *
   * **Номер рядка — `id`.** Адреса жива: її редагують, і сторінка від цього не
   * мусить ставати іншою. Тому ідентичність — номер (`INTEGER PRIMARY KEY
   * AUTOINCREMENT`), а `slug` лишається **адресою** з `UNIQUE`: саме на неї
   * спирається `ON CONFLICT(slug)` в адмінському UPSERT.
   *
   * **Чому `UNIQUE` у DDL, а не окремим індексом.** Імена індексів у SQLite
   * глобальні для бази (див. вище): іменований `idx_scenarios_slug` міг би
   * виявитись зайнятим індексом **іншої** таблиці, і тоді `CREATE UNIQUE INDEX
   * IF NOT EXISTS` не створив би нічого, а таблиця лишилася б без
   * унікальності — без помилки. Обмеження в `CREATE TABLE` цієї пастки не має.
   *
   * **14.09.2026 на дев-базі:** таблицю перебудовано (номер + `UNIQUE`-адреса),
   * легасі-колонки `codeword`/`web_slug` прибрано, стару таблицю лишено як
   * `scenarios_legacy_20260914` — скрипт і звіт у `scripts/migrations/`.
   *
   * **Три колонки для сторінок, які створює людина** (22.09.2026) — і жодної
   * нової таблиці: `owner_id` (Telegram-id автора з підписаного `initData`;
   * `NULL` — контент платформи), `is_public` (видимість назовні, типово `0`) і
   * `template_key` (з якого шаблону зроблено сторінку — щоб форма відкрила
   * ті самі поля). Ознака контенту — колонка тут, а не таблиця поруч
   * (`docs/PROJECT_RULES.md` §7).
   *
   * **`admin_ids` — ті, хто веде сторінку разом із власником, а не копія
   * власника.** JSON-масив Telegram-id: у магазину їх буває кілька (продавець і
   * той, хто допомагає з товарами), і замовлення разом із повідомленнями
   * покупців мусять бачити **усі** вони — саме тому це роль, а не «ще один
   * власник». Окрема таблиця `page_admins` дала б другий рядок на кожну людину й
   * друге правило «хто має доступ»; список у колонці — те саме рішення, що
   * `permissions` у `users`. Ролі читає `pageRole` / `pageStaffIds`
   * (`@wwwuabot/shared/pages`), а не SQL: адміни лежать JSON-ом.
   *
   * **`bot_command` — команда, якою екран відкривається в чаті.** Доти єдиний
   * вхід у бота — `/start` — ніде не був записаний: головна сторінка має
   * порожній `slug` (це `HOME_SLUG`, адреса веб-кореня), і в базі рядок
   * виглядав просто порожнім. Тепер у нього є явна команда `/start`, і бот
   * шукає головну саме за нею, а не за порожнім рядком. `slug` лишається
   * адресою сторінки: `/start` — вхід у бот, а не адреса вебу.
   *
   * **`COALESCE(is_public, 0)` — не перестраховка.** Колонка додана наявній
   * таблиці, а `ensureTables` додає її як `DEFAULT NULL` (`ensure-tables.ts`),
   * тож у рядках платформи там `NULL`, і просте `is_public = 1` мовчки
   * відкинуло б усе.
   */
  platform_pages: {
    name: "platform_pages",
    owner: "api-dev",
    purpose:
      "Сторінки платформи: адреса (`slug`), контент (`page_data`), шаблон, власник і видимість. Читають веб і бот; список того, що веде людина, віддає /api/user/pages. Запису з інтерфейсу немає — рядки заводять код і міграції.",
    create: `CREATE TABLE IF NOT EXISTS "platform_pages" (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tenant_id INTEGER NOT NULL DEFAULT 1,
        slug TEXT NOT NULL,
        title TEXT,
        photo_url TEXT,
        page_data TEXT DEFAULT NULL,
        template_key TEXT,
        owner_id TEXT,
        admin_ids TEXT,
        is_public INTEGER DEFAULT 0,
        viewer_ids TEXT,
        is_active INTEGER DEFAULT 1,
        search_terms TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (tenant_id, slug)
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_platform_pages_owner ON platform_pages(owner_id)",
      "CREATE INDEX IF NOT EXISTS idx_platform_pages_tenant ON platform_pages(tenant_id, id)",
    ],
  },

  /**
   * **Екран платформи — один рядок на екран, і це джерело правди про нього.**
   *
   * Назва, батько (звідси хлібний шлях), місце в меню, іконка й порядок живуть
   * тут, а не в п'яти списках коду: доти один екран описували маршрути, журнал,
   * меню й рядок назви в компоненті. Розбіжність між ними була не помилкою, а
   * нормою.
   *
   * **Чому не `platform_pages`.** Там `slug` — `NOT NULL UNIQUE` і є адресою
   * контенту; у динамічного екрана (`/trackers/:id`, `/analysis/tests/:key`)
   * `slug` немає й бути не може. Крім того екранні рядки в тій таблиці
   * потрапляли в пошук як сторінки.
   *
   * **Ключ — ідентичність.** `key` не змінюється разом із назвою чи адресою:
   * його знають журнал, крохи й код, який рендерить екран. Шаблон адреси
   * лишається в коді (`app/screen-routes.tsx`), бо роутер — це код; реєстр і
   * карта компонентів звіряються гейтом `check:screens`.
   *
   * **Слова — у `page_data`**, тим самим механізмом блоків `text`, що й у
   * сторінок: `readScreenTexts` не знає, з якого рядка прийшли слова.
   */
  platform_screens: {
    name: "platform_screens",
    owner: "api-dev",
    purpose:
      "Екран платформи: ключ, назва, батько для хлібного шляху, місце в меню, слова (`page_data`) і пошукові терміни. Seed — `packages/shared/src/screens/registry.json`.",
    create: `CREATE TABLE IF NOT EXISTS "platform_screens" (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tenant_id INTEGER NOT NULL DEFAULT 1,
        key TEXT NOT NULL,
        parent_key TEXT,
        title TEXT NOT NULL,
        icon TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        in_menu INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        page_data TEXT DEFAULT NULL,
        search_terms TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (tenant_id, key)
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_platform_screens_parent ON platform_screens(parent_key)",
      "CREATE INDEX IF NOT EXISTS idx_platform_screens_tenant ON platform_screens(tenant_id, id)",
    ],
  },

  /**
   * Екран бота — **окремо від сторінки**, бо це різні речі: у вебсторінки є
   * `page_data` і шаблон, у екрана бота — команда, підписи, фото, кнопки й
   * rich-розмітка. Доти вони лежали в одному рядку `scenarios`, і кожна таблиця
   * тягла чужі колонки: адмінка показувала ботові поля у списку сторінок, а
   * бот читав `page_data`, щоб дістати заголовок.
   *
   * **Зв'язок — `slug`, а не номер.** Адреса однакова в обох таблицях і є тим,
   * за чим ходять і веб, і бот. Номерів два: `platform_pages.id` — ідентичність
   * сторінки (її знають магазини й обране), `bot_scenarios.id` — ідентичність
   * екрана. `slug` у `bot_scenarios` унікальний: один екран на адресу.
   *
   * **`bot_command` — вхід у бот.** `/start` записаний саме тут; головна
   * сторінка має порожній `slug` (адреса веб-кореня), і без команди її рядок
   * виглядав би порожнім.
   */
  bot_scenarios: {
    name: "bot_scenarios",
    owner: "api-dev",
    purpose:
      "Сценарій бота за ключем lookup: віджет (HTML) або rich-повідомлення. З платформою не пов'язаний.",
    create: `CREATE TABLE IF NOT EXISTS "bot_scenarios" (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tenant_id INTEGER NOT NULL DEFAULT 1,
        lookup TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('widget', 'rich')),
        widget_html TEXT,
        widget_data TEXT,
        rich_html TEXT,
        notify_groups TEXT,
        notify_template TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (tenant_id, lookup),
        CHECK (
          (kind = 'widget' AND widget_html IS NOT NULL AND length(trim(widget_html)) > 0)
          OR
          (kind = 'rich' AND rich_html IS NOT NULL AND length(trim(rich_html)) > 0)
        )
      )`,
  },

  /**
   * Deploy reports written by the agent and sent into the owner's chat.
   *
   * `run_id` is unique: a re-run of the same pipeline updates its row instead of
   * adding a second one. `html` keeps the exact rich source that was sent, so the
   * history screen replays it without re-rendering from older data.
   */
  agent_reports: {
    name: "agent_reports",
    owner: "bot-dev",
    purpose:
      "Agent deploy reports: status, checks, commit and the exact rich message that was sent.",
    create: `CREATE TABLE IF NOT EXISTS agent_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        status TEXT NOT NULL,
        sha TEXT,
        branch TEXT,
        html TEXT NOT NULL,
        message_id INTEGER
      )`,
    indexes: [
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_reports_run ON agent_reports(run_id)",
      "CREATE INDEX IF NOT EXISTS idx_agent_reports_time ON agent_reports(created_at)",
    ],
  },

  bot_widget_messages: {
    name: "bot_widget_messages",
    owner: "bot-dev",
    purpose:
      "Повідомлення-віджет у чаті: координати, widget_id і стан, щоб тап знав, що саме оновити.",
    create: `CREATE TABLE IF NOT EXISTS "bot_widget_messages" (
        user_id INTEGER PRIMARY KEY,
        message_id INTEGER NOT NULL,
        widget_id TEXT,
        lookup TEXT NOT NULL,
        chat_data TEXT,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
  },

  /**
   * Журнал доставлених апдейтів Telegram. Telegram доставляє апдейт
   * **щонайменше один раз**: якщо наша відповідь не дійшла, той самий пакет
   * приходить повторно з тим самим `update_id`. `PRIMARY KEY` — це замок:
   * повторний `INSERT OR IGNORE` не додає рядок і не запускає дію вдруге.
   * Чистка — старші за 48 годин (Telegram не повторює довше за добу).
   * Правила — `docs/IDEMPOTENCY.md`.
   */
  webhook_updates: {
    name: "webhook_updates",
    owner: "bot-dev",
    purpose:
      "Журнал доставлених апдейтів Telegram за `update_id`: повторна доставка не обробляється вдруге. Старші за 48 годин прибираються.",
    create: `CREATE TABLE IF NOT EXISTS webhook_updates (
        update_id INTEGER PRIMARY KEY,
        received_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_webhook_updates_time ON webhook_updates(received_at)",
    ],
  },

  /**
   * Переписка людини з ботом: обидва боки в одній таблиці — розмова
   * читається одним запитом за `user_id`. `direction` — `in` (людина) або
   * `out` (бот); `message_id` — номер у Telegram; `text` — текст або HTML
   * rich-екрана; `meta` — решта (запит, кількість збігів); `edited_at` і
   * `deleted_at` ставить адмін, рядок при цьому не стирається.
   */
  bot_messages: {
    name: "bot_messages",
    owner: "bot-dev",
    purpose:
      "Переписка людини з ботом: напрямок (`in`/`out`), номер у Telegram, вид, текст і позначки правки та видалення.",
    create: `CREATE TABLE IF NOT EXISTS bot_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        chat_id INTEGER NOT NULL,
        direction TEXT NOT NULL,
        message_id INTEGER,
        kind TEXT NOT NULL DEFAULT 'text',
        text TEXT NOT NULL DEFAULT '',
        meta TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        edited_at TEXT,
        deleted_at TEXT
      )`,
    indexes: ["CREATE INDEX IF NOT EXISTS idx_bot_messages_user ON bot_messages(user_id, id)"],
  },

  /**
   * Адреси, які сторінка мала раніше: `alias` → `slug`.
   *
   * Адреса — контракт, тож переїзд лишає по собі рядок, а не 404: за ним
   * веде `api-dev/src/services/aliases.service.ts` (301 у `web-platform-dev`
   * через `/api/public/redirect`). Рядок не видаляється ніколи.
   */
  slug_aliases: {
    name: "slug_aliases",
    owner: "api-dev",
    purpose:
      "Старі адреси сторінок: `alias` → `slug`. Читає api-dev (редирект), пише він же при перейменуванні й міграціях.",
    create: `CREATE TABLE IF NOT EXISTS slug_aliases (
        tenant_id INTEGER NOT NULL DEFAULT 1,
        alias TEXT NOT NULL,
        slug TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (tenant_id, alias)
      )`,
  },

  /**
   * Нотатки — чернетки, а не контент: `text` і `tags` людини в платформі
   * (`scope = 'user'`) та нотатки про проєкт з адмінки (`scope = 'admin'`).
   *
   * **Чому не `scenarios`.** Там `slug` — `NOT NULL UNIQUE`, тобто рядка без
   * адреси не існує, і це *опублікований* контент (видимість — `is_active`).
   * Нотатку не бачить ніхто, крім власника; поклавши її туди, ми мали б у
   * одній таблиці другий фільтр видимості («моє» проти «опублікованого») — та
   * сама паста, що колись дала дві копії сценаріїв (docs/PROJECT_RULES.md §7).
   *
   * **Власник — дві колонки, а не одна з префіксом.** `scope` каже, чия
   * ідентичність має значення, `owner_id` — хто саме: Telegram-id із
   * **підписаного `initData`** (жодних заголовків, docs/PROJECT_RULES.md §7) або акаунт
   * cookie-сесії панелі. Тому `owner_id` — `TEXT`: id людини і акаунт сесії
   * мають різну природу, і зводити їх до числа не можна.
   *
   * `tags` — JSON-масив, як `buttons` чи `page_data`: правила, за якими він
   * складається, живуть у `@wwwuabot/shared/notes` і однакові для браузера й
   * сервера. Колонки `attachments` тут поки немає навмисно — додавання фото й
   * відео окрема тема; `ensureTables` додасть її одним рядком у цьому
   * оголошенні, без міграції й без правок у логіці.
   */
  /**
   * Повідомлення адміну — те, що людина написала зі сторінки відмови.
   *
   * **Чому це таблиця, а не лист у Telegram.** Відмова — це не помилка, а
   * відповідь, тож людина має десь сказати «ось моє питання», навіть не маючи
   * доступу до платформи. Лист у Telegram жив би у чужій системі й не лишив
   * би слідів у базі; тут же це рядок, який видно в панелі.
   *
   * **`user_id` — хто написав**, Telegram-id із підписаного `initData`, тому
   * він обов'язковий: поза ботом платформа не відкривається взагалі, тож
   * «хтось без підпису» сюди не потрапляє взагалі.
   *
   * **Текст обрізає сервер, не клієнт.** Правило межі одне й воно біля бази,
   * тож його не можна обійти, надіславши довший рядок напряму (§7).
   */
  access_requests: {
    name: "access_requests",
    owner: "api-dev",
    purpose:
      "Повідомлення зі сторінки відмови або прохання вступити в проєкт: хто (`user_id` — обов'язковий, тільки з підписаного `initData`), що написав, у який проєкт проситься (`tenant_id`; `NULL` — про продукт узагалі) і рішення (`status`, `decided_at`).",
    create: `CREATE TABLE IF NOT EXISTS access_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        text TEXT NOT NULL DEFAULT '',
        tenant_id INTEGER,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        status TEXT NOT NULL DEFAULT 'pending',
        decided_at TEXT
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_access_requests_user ON access_requests(user_id, id)",
      "CREATE INDEX IF NOT EXISTS idx_access_requests_tenant ON access_requests(user_id, tenant_id)",
      "CREATE INDEX IF NOT EXISTS idx_access_requests_status ON access_requests(status, id)",
    ],
  },

  /**
   * Історія рішень: **один рядок — одне рішення, і він не змінюється**.
   *
   * `access_requests` тримає лише поточний стан, а повторне прохання скидає
   * його в `pending` — без окремого сліду відмова зникала б із бази та панелі.
   * Нічого не видаляється й не переписується.
   */
  access_request_decisions: {
    name: "access_request_decisions",
    owner: "api-dev",
    purpose:
      "Кожне рішення по проханню (`approved`/`rejected`) з часом і тим, хто вирішив: незмінний слід для панелі й для розборок.",
    create: `CREATE TABLE IF NOT EXISTS access_request_decisions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        request_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        tenant_id INTEGER,
        status TEXT NOT NULL,
        decided_at TEXT NOT NULL DEFAULT (datetime('now')),
        decided_by INTEGER
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_access_request_decisions_request ON access_request_decisions(request_id, id)",
      "CREATE INDEX IF NOT EXISTS idx_access_request_decisions_user ON access_request_decisions(user_id, id)",
    ],
  },

  favorites: {
    name: "favorites",
    owner: "api-dev",
    purpose: "Особисті лайки: посилання на контент, без копій його тексту чи прав доступу.",
    create: `CREATE TABLE IF NOT EXISTS favorites (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        target_id INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (owner_id, kind, target_id)
      )`,
    indexes: ["CREATE INDEX IF NOT EXISTS idx_favorites_owner ON favorites(owner_id, id)"],
  },

  /**
   * Журнал дій людей: **один рядок — одна дія, а не стан**; імена беруться
   * `JOIN`-ом із `users`. Пишуть обидва воркери, господар — `api-dev`.
   * Правила — `docs/EVENTS.md`.
   */
  user_events: {
    name: "user_events",
    owner: "api-dev",
    purpose:
      "Журнал дій людей: проєкт, поверхня (бот / платформа), вид дії, що саме й коли зробили. `tenant_id` NULL — головний проєкт: так виглядають і старі рядки.",
    create: `CREATE TABLE IF NOT EXISTS user_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        tenant_id INTEGER,
        surface TEXT NOT NULL,
        kind TEXT NOT NULL,
        action TEXT NOT NULL,
        details TEXT,
        node TEXT,
        status TEXT NOT NULL DEFAULT 'ok',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_user_events_user ON user_events(user_id, id)",
      "CREATE INDEX IF NOT EXISTS idx_user_events_user_time ON user_events(user_id, created_at)",
      "CREATE INDEX IF NOT EXISTS idx_user_events_time ON user_events(created_at)",
      "CREATE INDEX IF NOT EXISTS idx_user_events_tenant_time ON user_events(tenant_id, created_at)",
      "CREATE INDEX IF NOT EXISTS idx_user_events_tenant_user ON user_events(tenant_id, user_id, created_at)",
    ],
  },

  /**
   * Трекери — рядок на мірку людини (кроки, вода, вага, витрати), не `scenarios`:
   * трекер не має адреси й не публікується.
   *
   * `UNIQUE (owner_id, key)` — перший вхід створює стандартні трекери рівно раз:
   * `INSERT OR IGNORE` не дублює рядок і не воскрешає прибраний.
   */
  trackers: {
    name: "trackers",
    owner: "api-dev",
    purpose:
      "Трекери людини: назва, одиниця, крок, ціль, межі, `mode` (як читати записи: сума дня чи останній вимір), `value_type` (тип запису: число чи так-ні), група (`group_id`), пріоритет (`priority` 1–9, NULL — не заданий), порядок серед сусідів (`position`), походження копії (`source`) і публічність визначення (`is_public`) — одна модель на всі мірки.",
    create: `CREATE TABLE IF NOT EXISTS trackers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id TEXT NOT NULL,
        key TEXT NOT NULL,
        title TEXT NOT NULL,
        unit TEXT NOT NULL DEFAULT '',
        step REAL NOT NULL DEFAULT 1,
        goal REAL,
        min_value REAL NOT NULL DEFAULT 0,
        max_value REAL,
        mode TEXT NOT NULL DEFAULT 'sum',
        value_type TEXT NOT NULL DEFAULT 'number',
        icon TEXT NOT NULL DEFAULT 'bar-chart',
        group_id INTEGER,
        priority INTEGER,
        is_builtin INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        position INTEGER,
        source TEXT,
        is_public INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (owner_id, key)
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_trackers_owner_key ON trackers(owner_id, key)",
      "CREATE INDEX IF NOT EXISTS idx_trackers_owner_active ON trackers(owner_id, is_active, id)",
      "CREATE INDEX IF NOT EXISTS idx_trackers_owner_group ON trackers(owner_id, group_id)",
      "CREATE INDEX IF NOT EXISTS idx_trackers_public ON trackers(is_public, is_active)",
    ],
  },

  /**
   * Групи трекерів — **дерево власника** (`parent_id`), без обмеження глибини.
   * `UNIQUE (owner_id, key)` — типові тематики каталогу сіються ключем і не
   * дублюються; власні групи мають `key = NULL`, і в SQLite такі рядки
   * унікальністю не обмежуються (NULL ≠ NULL) — це свідомо, а не прогалина.
   */
  tracker_groups: {
    name: "tracker_groups",
    owner: "api-dev",
    purpose:
      "Групи трекерів: дерево (`parent_id`) тематик стрічки; `key` — типова група каталогу, «Свої» — системний корінь; `position` — порядок серед сусідів (рух вгору/вниз).",
    create: `CREATE TABLE IF NOT EXISTS tracker_groups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id TEXT NOT NULL,
        key TEXT,
        parent_id INTEGER,
        position INTEGER,
        title TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (owner_id, key)
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_tracker_groups_owner ON tracker_groups(owner_id, id)",
      "CREATE INDEX IF NOT EXISTS idx_tracker_groups_parent ON tracker_groups(parent_id)",
    ],
  },

  /**
   * Записи трекерів: **один рядок = один вимір** із моментом (`logged_at`,
   * секунди), а `day` — лише кошик дня, який ставить сервер. Скільки записів на
   * день і як їх зводити, каже `trackers.mode`.
   * `UNIQUE (tracker_id, day)` прибрала перебудова
   * `scripts/migrations/2026-10-17-tracker-entries-01-copy.sql` (див. `docs/D1_OPS.md`).
   */
  tracker_entries: {
    name: "tracker_entries",
    owner: "api-dev",
    purpose: "Дотики трекерів: день, число, нотатка й момент запису — звідси рахують день.",
    create: `CREATE TABLE IF NOT EXISTS tracker_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tracker_id INTEGER NOT NULL,
        owner_id TEXT NOT NULL,
        day TEXT NOT NULL,
        value REAL NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        logged_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_tracker_entries_tracker_day ON tracker_entries(tracker_id, day)",
      "CREATE INDEX IF NOT EXISTS idx_tracker_entries_owner_day ON tracker_entries(owner_id, day)",
    ],
  },

  notes: {
    name: "notes",
    owner: "api-dev",
    purpose:
      "Нотатки: чернетки людини в платформі (`scope = 'user'`) і нотатки про проєкт з адмінки (`scope = 'admin'`).",
    create: `CREATE TABLE IF NOT EXISTS notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        scope TEXT NOT NULL DEFAULT 'user',
        owner_id TEXT NOT NULL,
        text TEXT NOT NULL DEFAULT '',
        tags TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: ["CREATE INDEX IF NOT EXISTS idx_notes_scope_owner ON notes(scope, owner_id)"],
  },

  /**
   * Оголошення — дошка: куплю, продам, здам, шукаю, обміняю,
   * подарую, надаю послуги. Пишуть **усі**, читають у стрічці.
   *
   * **Чому не `scenarios`.** Там `slug` — `NOT NULL UNIQUE`: це *опублікований
   * контент із адресою*, сторінка, яку відкривають за посиланням. Оголошення
   * адреси не має й не матиме — його читають у стрічці, і правила в нього свої
   * (вид, ціна, місто, зняти з дошки). Поклавши його в `scenarios`, ми мали б
   * вигадувати `slug` кожному рядку й тримати в тій самій таблиці другий
   * фільтр видимості — та сама пастка, що колись дала дві копії сценаріїв
   * (docs/PROJECT_RULES.md §7).
   *
   * **`is_active` тут — не те саме, що в `scenarios`.** Це «показати на дошці»:
   * вимкнене оголошення лишається в списку власника (чернетка), але на дошці
   * його немає. Видаляти його для цього не потрібно.
   *
   * `price` — **текст**, і це не недогляд: «договірна» й «за домовленістю» —
   * теж ціна, а число змусило б людину вигадувати нуль. Правила виду, меж і
   * перевірки — `@wwwuabot/shared/ads`.
   */
  /**
   * Замовлення магазину — **рядок, а не повідомлення**.
   *
   * Замовлення не живе ні в рядку користувача, ні в тексті листування: `users`
   * пише бот під час звернення, і структурованого замовлення там немає, а
   * переписка — це текст, у якому факт замовлення не існує як дані
   * (`docs/SHOP_ORDERS.md` §6 і §8).
   *
   * **`status` — ключ, а не підпис.** Підпис людина переписує під свій процес
   * скільки завгодно, і якби в замовленні лежав він, перейменування статусу
   * переписувало б історію. Типові ключі — у коді (`DEFAULT_ORDER_STATUSES`),
   * а магазин тримає лише відхилення (`shop_order_statuses`).
   *
   * **`contact` — JSON**, і це не «гнучкість»: склад полів залежить від виду
   * товару (фізичному потрібна адреса, цифровому — канал), тож колонки під
   * кожне поле змусили б `ALTER TABLE` на кожен новий вид. Пише його сервер і
   * лише за переліком `orderContactFields` — зайвих ключів у JSON не буває.
   *
   * **`buyer_profile` — знімок Telegram-профілю**, а не посилання: швидке
   * замовлення не питає нічого, тож ім'я, @нік, мова й фото покупця мусять
   * лишитись такими, якими були на момент замовлення.
   */
  /**
   * Кошик покупця — **рядок на товар**, а не JSON у профілі.
   *
   * Один кошик на пару «покупець + магазин»: ключ із трьох колонок не дає
   * змішати магазини й не заводить другий рядок на той самий товар. Пишуть
   * обидві оболонки — веб через `api-dev`, бот напряму в D1, — а читає кожен
   * перед показом, тож кошик один, а не два.
   */
  shop_carts: {
    name: "shop_carts",
    owner: "api-dev",
    purpose:
      "Кошик покупця: по рядку на товар магазину (`user_id` + `shop_id` + `product_id`), кількість і час зміни. Читають веб і бот; веб пише через api-dev, бот — прямо в D1.",
    create: `CREATE TABLE IF NOT EXISTS shop_carts (
        user_id INTEGER NOT NULL,
        shop_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        qty INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (user_id, shop_id, product_id)
      )`,
  },

  shop_orders: {
    name: "shop_orders",
    owner: "api-dev",
    purpose:
      "Замовлення магазину: покупець, ключ статусу, контакт покупця JSON-ом, знімок Telegram-профілю, нотатка покупця й окремо коментар продавця. Позиції — знімком у `shop_order_items`.",
    create: `CREATE TABLE IF NOT EXISTS shop_orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id INTEGER NOT NULL,
        buyer_id INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'new',
        contact TEXT NOT NULL DEFAULT '{}',
        buyer_profile TEXT,
        note TEXT NOT NULL DEFAULT '',
        seller_note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_shop_orders_shop ON shop_orders(shop_id, id)",
      "CREATE INDEX IF NOT EXISTS idx_shop_orders_buyer ON shop_orders(buyer_id, id)",
    ],
  },

  /**
   * Позиція замовлення — **знімок, а не посилання**.
   *
   * Назва, ціна й вид **копіюються** на момент замовлення, і це суть таблиці:
   * правка ціни заднім числом переписувала б історію, а видалений товар зникав
   * би із замовлення, яке вже прийняли. `product_id` лишається поруч — щоб
   * знайти, про що було, коли товар ще є; зникати він при цьому не мусить, тож
   * `NOT NULL` тут немає (видалення товару позицію не чіпає).
   *
   * `kind` — **текстом**, а не ключем із кодом: перелік видів може змінитися, а
   * історія замовлення мусить читатись як є.
   */
  shop_order_items: {
    name: "shop_order_items",
    owner: "api-dev",
    purpose:
      "Знімок позиції замовлення: назва, ціна й вид на момент замовлення + `product_id` як посилання.",
    create: `CREATE TABLE IF NOT EXISTS shop_order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        product_id INTEGER,
        title TEXT NOT NULL DEFAULT '',
        price TEXT NOT NULL DEFAULT '',
        kind TEXT NOT NULL DEFAULT '',
        qty INTEGER NOT NULL DEFAULT 1
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_shop_order_items_order ON shop_order_items(order_id, id)",
    ],
  },

  /**
   * Статуси замовлення магазину — **лише відхилення від типових**.
   *
   * Типові народжуються з `DEFAULT_ORDER_STATUSES` у коді, а сюди потрапляє
   * тільки те, чим магазин відрізняється: перейменування (той самий ключ, свій
   * підпис), вимкнення (`is_active = 0`) і власні статуси. Без цього правила
   * кожен новий магазин починався б із копії тих самих п'яти рядків, а зміна
   * типового набору в коді не доїхала б до жодного з них.
   *
   * **Статус не видаляють — його вимикають:** підпис потрібен і для старих
   * замовлень, тож рядок лишається, а для нових статус не пропонується.
   *
   * Порожній `label` означає «лишається типовий підпис»; розрізняє це
   * `resolveOrderStatuses`, а не схема.
   */
  shop_order_statuses: {
    name: "shop_order_statuses",
    owner: "api-dev",
    purpose:
      "Відхилення статусів замовлення магазину: перейменування типового, вимкнення й власні статуси. Ключ — контракт, підпис — слово магазину.",
    create: `CREATE TABLE IF NOT EXISTS shop_order_statuses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id INTEGER NOT NULL,
        key TEXT NOT NULL,
        label TEXT NOT NULL DEFAULT '',
        stage TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (shop_id, key)
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_shop_order_statuses_shop ON shop_order_statuses(shop_id, id)",
    ],
  },

  ads: {
    name: "ads",
    owner: "api-dev",
    purpose:
      "Оголошення дошки: вид (куплю/продам/здам/шукаю/…), заголовок, текст, ціна й місто; `is_active` — показати на дошці чи лишити чернеткою.",
    create: `CREATE TABLE IF NOT EXISTS ads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id INTEGER NOT NULL,
        kind TEXT NOT NULL,
        title TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        price TEXT NOT NULL DEFAULT '',
        place TEXT NOT NULL DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_ads_owner ON ads(owner_id)",
      "CREATE INDEX IF NOT EXISTS idx_ads_doska ON ads(is_active, id)",
    ],
  },

  /**
   * Контакти людини — її власний довідник, а не список лінків.
   *
   * **Один рядок = один контакт.** Запис заводять руками (ім'я, `@username`,
   * Telegram-id, хештеги, примітки), і **лінк — одне з його полів**
   * (`code`), а не окрема сутність: контакт може жити без лінка, і це
   * нормальний стан, а не «незавершене створення». Тому таблиці поруч
   * (наприклад `invites`) немає: вона була б другим сховищем того самого
   * контакту (docs/PROJECT_RULES.md §7).
   *
   * `code` — те, що їде в `?start=` (`inv-8f3k2q`), тож воно `UNIQUE` (інакше
   * два лінки вели б до одного контакту) і мусить проходити
   * `isValidBotPayload` — правила коду живуть у `@wwwuabot/shared/contacts`, а
   * не тут: у `UNIQUE` про формат payload не сказано нічого. `NULL` у `code`
   * дозволений і повторюваний (SQLite не вважає два `NULL` однаковими), бо
   * контактів без лінка може бути скільки завгодно.
   *
   * **Закріплення — один раз і назавжди.** `joined_user_id` пише `bot-dev`
   * лише коли колонка порожня (`WHERE joined_bot_at IS NULL`): лінк
   * персональний, і другий, хто за ним прийде, контакту вже не змінить.
   *
   * **Два входи — дві дати, і жодну з них не пише власник.** `joined_bot_at`
   * ставить бот, коли людина відкрила `?start=<код>`; `joined_platform_at` —
   * `api-dev`, коли та сама людина (за своїм Telegram-id) зайшла на
   * платформу. Це не дублювання: людина може зайти в бота й не відкрити
   * платформу, і тоді приєднання **часткове** — стан, який ніде більше не
   * видно. Id людини при цьому один (`joined_user_id`): його дає `ctx.from`
   * бота, а не власник — вгадане число робило б контакт приєднаним, а лінк
   * використаним без жодного переходу.
   *
   * **Господар — `api-dev`:** контакти створює й показує платформа. `bot-dev`
   * лише закріплює факт приєднання, коли людина приходить із діплінка, — і теж
   * кличе `ensureTables`, бо пише **першим**: людина відкриває бота раніше, ніж
   * платформа встигає створити таблицю.
   */
  contacts: {
    name: "contacts",
    owner: "api-dev",
    purpose:
      "Контакти людини: ім'я, `@username`, хештеги, примітки й особистий лінк-запрошення (`code`) як поле. `tenant_id` — спільнота, з якої лінк запрошує (слот із каталогу, P5), у звичайного контакту порожній. Створює й показує платформа; `bot-dev` пише вхід у бота (`joined_user_id`, `joined_bot_at`), `api-dev` — вхід на платформу (`joined_platform_at`).",
    create: `CREATE TABLE IF NOT EXISTS contacts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id INTEGER NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        username TEXT,
        telegram_user_id INTEGER,
        tags TEXT NOT NULL DEFAULT '[]',
        notes TEXT NOT NULL DEFAULT '',
        code TEXT UNIQUE,
        tenant_id INTEGER,
        joined_user_id INTEGER,
        joined_bot_at TEXT,
        joined_platform_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_contacts_owner ON contacts(owner_id)",
      "CREATE INDEX IF NOT EXISTS idx_contacts_tenant ON contacts(owner_id, tenant_id)",
    ],
  },

  /**
   * Розмова **двох** людей платформи.
   *
   * **Один рядок на пару, а не на напрямок.** `peer_a` і `peer_b` — це та
   * сама пара, впорядкована за зростанням id (`conversationPair` зі
   * `@wwwuabot/shared/messages`), тож `UNIQUE (peer_a, peer_b)` справді
   * означає «одна розмова на двох». Без порядку та сама переписка мала б
   * **два** рядки — по одному на кожного, хто написав першим, і кожен бачив би
   * половину повідомлень.
   *
   * `last_message_at` / `last_message_text` / `last_sender_id` — **легасі**:
   * копія останнього повідомлення, яку писав `sendMessage`. Список розмов її
   * більше не читає (джерело — `MAX(id)` у `messages`, див.
   * `listConversations`): копія розходилася з оригіналом саме там, де про неї
   * забували. Колонки лишаються в схемі, щоб не перебудовувати таблицю заради
   * видалення; ніхто їх не оновлює і не читає.
   *
   * **Прибрана розмова ховається, а не зникає.** `hidden_a` / `hidden_b`
   * кажуть, кому з двох розмова не показується (індекси ті самі, що в `peer_a`
   * / `peer_b` — пара ж упорядкована), і ставляться **разом**: переписка
   * спільна, тож лишити її одному означало б дати двом різний результат тієї
   * самої дії. Рядка не можна видаляти: без нього не лишається ні шляху
   * написати, ні входу в розмову — і пара замовкла б назавжди. Тому прапорці
   * знімає наступне повідомлення (`sendMessage`), і розмова вертається обом.
   *
   * `greeted_at` — дата **одноразового** вітання пари (людину запросили за
   * лінком, і вона відкрила чат). Це не «лічильник повідомлень» і не копія
   * `messages`: ознака стоїть на парі, а не на рядку переписки, і саме вона
   * робить вітання одноразовим — заявку на нього виграє один `UPDATE`
   * (`WHERE greeted_at IS NULL`), тому двоє одночасних відкриттів не дають
   * двох привітань.
   *
   * `UNIQUE` — у `CREATE TABLE`, а не окремим індексом: імена індексів у
   * SQLite глобальні для бази, і однойменний `CREATE UNIQUE INDEX IF NOT
   * EXISTS` на другій таблиці був би **порожньою дією** без помилки (див.
   * шапку файлу).
   *
   * **Хто з ким може листуватись — не тут.** Правило «зв'язані через контакти»
   * читає таблицю `contacts` і живе в `api-dev/src/services/messages/links.ts`:
   * у схемі про контакти не сказано нічого, а дублювати правило в SQL означало б
   * мати дві правди про те, кому можна писати.
   */
  conversations: {
    name: "conversations",
    owner: "api-dev",
    purpose:
      "Розмова двох людей: пара Telegram-id за зростанням, одноразове вітання пари й приховування на стороні кожного (`hidden_a` / `hidden_b`).",
    create: `CREATE TABLE IF NOT EXISTS conversations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        peer_a INTEGER NOT NULL,
        peer_b INTEGER NOT NULL,
        last_message_at TEXT,
        last_message_text TEXT,
        last_sender_id INTEGER,
        greeted_at TEXT,
        hidden_a INTEGER NOT NULL DEFAULT 0,
        hidden_b INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (peer_a, peer_b)
      )`,
    indexes: ["CREATE INDEX IF NOT EXISTS idx_conversations_peer_b ON conversations(peer_b)"],
  },

  /**
   * Чернетка нового повідомлення — **власні дані того, хто пише**.
   *
   * Існує до першого повідомлення, тож ключ тут — пара людей (`owner_id`,
   * `peer_id`), а не розмова: розмови на цей момент може ще не бути взагалі.
   * Співрозмовник про чернетку не знає, і тому вона не в `messages`: у тей
   * таблиці лежить **спільне**, а чернетка належить одному (як нотатка чи
   * контакт — з тією ж різницею, що адресат у неї є).
   *
   * `UNIQUE (owner_id, peer_id)` — це не прикраса: чернетка на пару рівно
   * одна, а `ON CONFLICT … DO UPDATE` без неï дав би їх скільки завгодно, і
   * «остання» визначалася б випадковим порядком рядків.
   *
   * Порожне тіло — законний стан («обрав людину, а не написав»), але тоді
   * рядка немає: його прибирає `saveDraft`, бо чернетка без тіла нічого не несе.
   */
  message_drafts: {
    name: "message_drafts",
    owner: "api-dev",
    purpose:
      "Ненадісланий текст листа: документ зі своїм номером і необов'язковим адресатом, окремо від переписки (співрозмовник її не бачить).",
    // Пари «власник + адресат» тут немає навмисно: чернеток людині може бути
    // кілька, у тому числі одній і тій самій, а `UNIQUE (owner_id, peer_id)`
    // робив із них один слот — друга збережена чернетка тихо переписувала першу.
    // `peer_id` без `NOT NULL` — те саме: лист буває й без адресата.
    // Наявній у дев-базі таблиці ні те, ні те `ensureTables` дати не може (він
    // лише додає колонки), тож перебудував окремий SQL —
    // `scripts/migrations/2026-09-19-message-drafts-*.sql`.
    create: `CREATE TABLE IF NOT EXISTS message_drafts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id INTEGER NOT NULL,
        peer_id INTEGER,
        body TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: ["CREATE INDEX IF NOT EXISTS idx_drafts_owner ON message_drafts(owner_id)"],
  },

  /**
   * Повідомлення розмови — тіло, автор і **коли прочитано**.
   *
   * Прочитання позначене датою в тому ж рядку (`read_at`), а не окремою
   * таблицею чи стовпчиком-лічильником у розмові: непрочитані — це запит
   * `sender_id <> ? AND read_at IS NULL`, і він працює по індексу. Друге
   * сховище того самого факту неминуче розійшлося б із першим (docs/PROJECT_RULES.md §7).
   *
   * `body` зберігається **як є** (обрізане й притиснуте по краях
   * `sanitizeMessageBody`), без розбору розмітки: у платформі тіло — це текст,
   * а не HTML-фрагмент, і будь-яке «форматування» тут означало б другу мову
   * розмітки поруч із `page_data`.
   *
   * `is_system` — позначка платформи, а не людини (`SYSTEM_SENDER_ID` у
   * `sender_id`): таких рядків у переписці рівно два, і обидва — вітання пари
   * (`greeting.ts`). Окрема колонка, а не «нуль у `sender_id` на здогад»:
   * сторона бульбашки береться з `sender_id`, тож магічне число без прапорця
   * виглядало б як ще один учасник переписки. `read_at` таким рядкам ставиться
   * одразу — вони не «непрочитані», бо їх ніхто не писав.
   */
  messages: {
    name: "messages",
    owner: "api-dev",
    purpose:
      "Повідомлення розмови: автор, тіло, прикріплене фото (`media_id` → `message_media`) і дата прочитання (непрочитані — `read_at IS NULL`).",
    create: `CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        conversation_id INTEGER NOT NULL,
        sender_id INTEGER NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        media_id INTEGER,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        read_at TEXT,
        is_system INTEGER NOT NULL DEFAULT 0
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages(conversation_id, id)",
      "CREATE INDEX IF NOT EXISTS idx_messages_unread ON messages(conversation_id, read_at)",
    ],
  },

  /**
   * Фото в листуванні — облік у рядку, байти в R2 (як `shop_media`).
   *
   * **Рядок потрібен, бо файл завантажують до надсилання:** між кроками він уже
   * існує, і без обліку його неможливо приєднати, прибрати чи порахувати.
   * `messages.media_id` — **номер** цього рядка, а не байти й не адреса. Префікс
   * ключа `msg/` відділяє ці файли від фото магазину, а `owner_id` — автор.
   */
  message_media: {
    name: "message_media",
    owner: "api-dev",
    purpose:
      "Облік фотографій у листуванні: ключ у спільному R2-бакеті (`msg/<user_id>/…`), тип і розмір. Повідомлення посилається на номер цього рядка.",
    create: `CREATE TABLE IF NOT EXISTS message_media (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id INTEGER NOT NULL,
        r2_key TEXT NOT NULL UNIQUE,
        mime TEXT NOT NULL DEFAULT '',
        bytes INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: ["CREATE INDEX IF NOT EXISTS idx_message_media_owner ON message_media(owner_id, id)"],
  },

  /**
   * Товар магазину — **окремий рядок, а не сторінка**.
   *
   * Рядок `scenarios` — це сторінка: `page_data` плюс подання в боті
   * (`caption_*`, `buttons`, `rich_*`). Каталог на триста позицій роздув би
   * таблицю, у якій кожен рядок несе бота, і зробив би «сторінки» й «товари»
   * нерозрізнюваними. Товар не має ані подання в боті, ані власного хвоста
   * параметрів: адресу йому дає магазин (`docs/SHOPS.md` §2–3).
   *
   * **`shop_id` — номер рядка `scenarios`**, а не окремої таблиці магазинів:
   * магазин і є сторінка, тож другої ідентичності в нього немає.
   * `UNIQUE (shop_id, slug)` — у `CREATE TABLE`, а не індексом: імена індексів
   * у SQLite глобальні для бази, і однойменний `CREATE UNIQUE INDEX IF NOT
   * EXISTS` на другій таблиці був би **порожньою дією** (див. шапку файлу).
   *
   * **Ціна — текст**, як в оголошеннях: «договірна» теж ціна. **`images` —
   * номери файлів `shop_media`**, а не адреси: адресу будує читання з ключа R2,
   * і вона змінилася б разом із бакетом.
   *
   * **`category` — розділ каталогу назвою.** Окремої таблиці розділів немає
   * навмисно: у розділу немає нічого, крім назви, а перелік розділів магазину
   * складається з його товарів (`shopCatalogs`). Порожній розділ читається як
   * «Інші товари», тож порожнього місця в каталозі не буває ніколи.
   */
  shop_products: {
    name: "shop_products",
    owner: "api-dev",
    purpose:
      "Товар магазину: адреса унікальна в межах магазину (`UNIQUE (shop_id, slug)`), вид — ключ із коду, ціна — текст, фото — номери `shop_media`.",
    create: `CREATE TABLE IF NOT EXISTS shop_products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id INTEGER NOT NULL,
        slug TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'physical',
        title TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT '',
        summary TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        price TEXT NOT NULL DEFAULT '',
        images TEXT NOT NULL DEFAULT '[]',
        attributes TEXT NOT NULL DEFAULT '[]',
        search_terms TEXT NOT NULL DEFAULT '[]',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (shop_id, slug)
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_shop_products_shop ON shop_products(shop_id, is_active, id)",
    ],
  },

  /**
   * Облік файлів R2 — **рядок на файл, а не поле товару**.
   *
   * Порядок дій розв'язує питання «одне фото в товарі чи бібліотека»: файл
   * спершу **завантажують**, потім **приєднують**. Між цими кроками він уже
   * існує, і якщо ніде не записаний — його нічим не прибрати, не порахувати й
   * не перевикористати. Тому товар посилається на **номери** цих рядків, а
   * байти лежать у R2.
   *
   * `r2_key` — `shop/<shop_id>/<випадкове>-<ім'я>`: магазин у ключі навмисно, бо
   * за ним рахують квоту й прибирають файли магазину цілком. `UNIQUE (r2_key)`
   * забороняє **два облікові рядки на один файл** — інакше видалення одного з
   * них лишало б другий із мертвим ключем.
   */
  shop_media: {
    name: "shop_media",
    owner: "api-dev",
    purpose:
      "Облік файлів магазину в R2: ключ у бакеті, тип і розмір. Товар посилається на номери цих рядків, а не на байти.",
    create: `CREATE TABLE IF NOT EXISTS shop_media (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id INTEGER NOT NULL,
        r2_key TEXT NOT NULL UNIQUE,
        mime TEXT NOT NULL DEFAULT '',
        bytes INTEGER NOT NULL DEFAULT 0,
        kind TEXT NOT NULL DEFAULT 'image',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: ["CREATE INDEX IF NOT EXISTS idx_shop_media_shop ON shop_media(shop_id, id)"],
  },

  mydate_analysis: {
    name: "mydate_analysis",
    owner: "api-dev",
    purpose: "Кеш астрологічного аналізу на дату (KV — швидкий шар, ця таблиця — довгий).",
    create: `CREATE TABLE IF NOT EXISTS mydate_analysis (
        date TEXT PRIMARY KEY,
        systems_data TEXT,
        updated_at TEXT
      )`,
  },

  /**
   * Дати людини — **рядками**, а не JSON-ом у `users`: дату шукають, фільтрують і
   * порівнюють, а в JSON це важка колонка без пошуку й фільтра (`docs/DATA_MODEL.md`).
   *
   * Ключ — **`(user_id, id)`**: номер придумала людина, тож однакові номери в різних
   * людей законні. `date` — **рядок `рррр-мм-дд`**, який порівнює сам SQL, а `type` —
   * **своїм словом** (`BUILTIN_TYPES` = палітра).
   */
  my_dates: {
    name: "my_dates",
    owner: "api-dev",
    purpose:
      "Дати людини (подія, людина, інше): дата `рррр-мм-дд`, вид, назва, теги, нотатки. Живуть рядками, а не JSON-ом у `users`.",
    create: `CREATE TABLE IF NOT EXISTS my_dates (
        user_id INTEGER NOT NULL,
        id TEXT NOT NULL,
        date TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'other',
        name TEXT NOT NULL DEFAULT '',
        tags TEXT NOT NULL DEFAULT '[]',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT,
        updated_at TEXT,
        PRIMARY KEY (user_id, id)
      )`,
    indexes: ["CREATE INDEX IF NOT EXISTS idx_my_dates_user_date ON my_dates(user_id, date)"],
  },

  /**
   * Набори для співставлення — **склад, а не значення**: у рядку лежать лише
   * дати й підписи, тож рівні рахуються щоразу заново й не старіють.
   *
   * Ключ — `(user_id, id)` з тієї ж причини, що й у `my_dates`: номер набір
   * отримує на клієнті, а однакові номери в різних людей законні.
   */
  analysis_sets: {
    name: "analysis_sets",
    owner: "api-dev",
    purpose:
      "Збережений склад людей і подій для співставлення: назва й перелік `{date, name}`. Значення не зберігаються.",
    create: `CREATE TABLE IF NOT EXISTS analysis_sets (
        user_id INTEGER NOT NULL,
        id TEXT NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        items TEXT NOT NULL DEFAULT '[]',
        created_at TEXT,
        updated_at TEXT,
        PRIMARY KEY (user_id, id)
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_analysis_sets_user ON analysis_sets(user_id, created_at)",
    ],
  },

  /**
   * Реєстр систем аналізу — **дані, а не хардкод**: у коді лишається лише
   * розрахунок, а «яка система є, як її звуть, які в неї параметри» живе тут;
   * реєстр спільний для всіх, тож це не JSON у рядку людини.
   *
   * `implemented` — **ключ розрахунку** (`SYSTEM_CALCULATORS`), а не «усе
   * готово»: описану систему видно з вибору, навіть поки формули немає.
   */
  analysis_systems: {
    name: "analysis_systems",
    owner: "api-dev",
    purpose:
      "Реєстр систем аналізу дати: назва, опис, порядок, перелік параметрів і ключ розрахунку (`implemented`). Хардкод — лише сам розрахунок.",
    create: `CREATE TABLE IF NOT EXISTS analysis_systems (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        position INTEGER NOT NULL DEFAULT 0,
        parameters TEXT NOT NULL DEFAULT '[]',
        is_active INTEGER NOT NULL DEFAULT 1,
        implemented INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT
      )`,
  },

  /**
   * Зріз моніторингу: **коли** зібрано, **чим** і **з яким результатом**.
   *
   * Числа тут не живуть — вони в `metrics_values`, і це головне рішення
   * цієї схеми. Зріз мусить фіксувати **набір** показників, який з часом
   * росте (спершу код і GitHub, далі D1, KV, R2, воркери): колонки під
   * кожен показник означали б `ALTER TABLE` на кожен новий параметр і
   * втрату історії (у новій колонці старих зрізів немає). Рядок на
   * значення росте в довжину, але не ламає форму — усі зрізи читаються
   * однаково (docs/PROJECT_RULES.md §7: нова ознака = рядок у реєстрі, не друга таблиця).
   *
   * `collectors` — JSON звіту колекторів (`[{ id, status, durationMs }]`):
   * він пояснює, чому зріз `partial`, і лишається при ньому назавжди. Це не
   * дубль логів, а частина зрізу: логи живуть 3 дні, а питання «чому тут
   * нулі» виникає через місяць.
   *
   * `git_ref` — коміт, на якому зібрано зріз. Без нього динаміка «код виріс
   * на 8 000 рядків» не відповідає на єдине цікаве питання — **на якому саме**
   * коміті.
   */
  metrics_snapshots: {
    name: "metrics_snapshots",
    owner: "api-dev",
    purpose:
      "Зріз показників проєкту: момент збору, ручний він чи за розкладом, стан, коміт і звіт колекторів.",
    create: `CREATE TABLE IF NOT EXISTS metrics_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        collected_at TEXT NOT NULL,
        trigger_kind TEXT NOT NULL DEFAULT 'manual',
        status TEXT NOT NULL DEFAULT 'ok',
        git_ref TEXT,
        collectors TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
  },

  /**
   * Значення зрізу: **один рядок = один показник у одній групі**.
   *
   * Ключ `(snapshot_id, group_key, metric)` — це і є вся ідентичність
   * виміру: зріз без групи (воркспейса) не має сенсу, а два значення одного
   * показника в одному зрізі — це помилка збору, а не дані. `PRIMARY KEY`
   * ловить її вставкою, а не «останній переміг» при читанні.
   *
   * `value REAL` — навмисно не `INTEGER`: динаміка буває дробовою (частки,
   * середні), і окрема таблиця під відсотки була б другою правдою про
   * виміри. `group_key` (`total`, `api-dev`, `packages`, …) — саме група, а
   * не «власник»: показники знімаються з проєкту, а не з людини, і власника
   * тут не існує.
   */
  metrics_values: {
    name: "metrics_values",
    owner: "api-dev",
    purpose:
      "Значення показників зрізу: ключ `(зріз, група, метрика)` — набір параметрів росте без зміни схеми.",
    create: `CREATE TABLE IF NOT EXISTS metrics_values (
        snapshot_id INTEGER NOT NULL,
        group_key TEXT NOT NULL DEFAULT 'total',
        metric TEXT NOT NULL,
        value REAL NOT NULL,
        PRIMARY KEY (snapshot_id, group_key, metric)
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_metrics_values_metric ON metrics_values(metric, group_key)",
      "CREATE INDEX IF NOT EXISTS idx_metrics_values_group ON metrics_values(group_key, snapshot_id)",
    ],
  },

  /**
   * Результат самооцінки: один рядок — одне проходження одного тесту.
   *
   * **Найчутливіші дані в базі, і це не фігуративно.** Бал «благополуччя»
   * розповідає про людину більше, ніж будь-яке інше поле профілю, тому
   * `owner_id` ставиться з **підписаного `initData`** і потрапляє в `WHERE`
   * кожного читання: чужий результат не віддається ні списком, ні за номером
   * (те саме правило, що в нотатках і контактах). У публічний профіль ці рядки
   * **не потрапляють ніколи** — `profile_public_fields` їх не знає.
   *
   * **Бал зберігається разом із відповідями, а не замість них.** Без
   * відповідей результат неможливо перерахувати, коли зміниться шкала або
   * з'явиться інша версія інструменту, а людина не зможе зрозуміти, звідки
   * взялося її число. `raw`, `percent` і `band_key` — **знімки на момент
   * проходження**, а не формула: вони не перераховуються заднім числом, бо
   * тоді минулий результат тихо змінив би сенс.
   *
   * `needs_attention` зберігається окремо від `percent`, бо це **висновок на
   * момент тоді**, а не властивість бала: зміниться поріг — і минулі рядки
   * мають лишити такими, якими їх показали тоді.
   */
  assessment_results: {
    name: "assessment_results",
    owner: "api-dev",
    purpose:
      "Результати самооцінки («Розвиток»): один результат однієї шкали, з відповідями та знімком балу на момент проходження.",
    create: `CREATE TABLE IF NOT EXISTS assessment_results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id TEXT NOT NULL,
        test_key TEXT NOT NULL,
        scale_key TEXT NOT NULL DEFAULT '',
        answers TEXT NOT NULL DEFAULT '[]',
        raw INTEGER NOT NULL DEFAULT 0,
        percent INTEGER NOT NULL DEFAULT 0,
        band_key TEXT NOT NULL DEFAULT '',
        needs_attention INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_assessment_results_owner ON assessment_results(owner_id, test_key, scale_key, created_at)",
    ],
  },
  /**
   * Розпорядник Є-data: те, що джерело саме каже про себе (`orgName`,
   * `kopfg`, `koatuu`). Не копія реєстру: тут лише ті, за ким справді є що
   * імпортувати — тому школа з власним ЄДРПОУ сюди не потрапляє, якщо кошти
   * проводить відділ освіти (docs/SPENDING_SET.md §2).
   */
  spending_orgs: {
    name: "spending_orgs",
    owner: "api-dev",
    purpose:
      "Розпорядники Є-data: назва, форма, kopfg, koatuu, КВЕД, тип, головний розпорядник і контакти.",
    create: `CREATE TABLE IF NOT EXISTS spending_orgs (
        edrpou TEXT PRIMARY KEY,
        name TEXT NOT NULL DEFAULT '',
        form TEXT NOT NULL DEFAULT '',
        kopfg TEXT NOT NULL DEFAULT '',
        koatuu TEXT NOT NULL DEFAULT '',
        kved TEXT NOT NULL DEFAULT '',
        org_type TEXT NOT NULL DEFAULT '',
        parent_edrpou TEXT NOT NULL DEFAULT '',
        region TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        registered_at TEXT NOT NULL DEFAULT '',
        first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
  },

  /**
   * Довідник областей із `/regions`: 27 рядків, які джерело віддає одним
   * запитом. `code` — `regionCode` із платежу (`region_id`), тож це єдина
   * ланка між платежем і областю.
   */
  spending_regions: {
    name: "spending_regions",
    owner: "api-dev",
    purpose: "Довідник областей Є-data: код джерела, назва й КОАТУУ.",
    create: `CREATE TABLE IF NOT EXISTS spending_regions (
        code TEXT PRIMARY KEY,
        name TEXT NOT NULL DEFAULT '',
        koatuu TEXT NOT NULL DEFAULT '',
        synced_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
  },

  /**
   * Контрагенти, зібрані з договорів і платежів: окремого довідника джерело
   * не має, тож каталог будується з того, що прийшло. `HIDDEN` не пишемо —
   * це не код, а ознака приховування.
   */
  spending_counterparties: {
    name: "spending_counterparties",
    owner: "api-dev",
    purpose: "Контрагенти з договорів і платежів: ЄДРПОУ, назва, місто й область.",
    create: `CREATE TABLE IF NOT EXISTS spending_counterparties (
        edrpou TEXT PRIMARY KEY,
        name TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        region TEXT NOT NULL DEFAULT '',
        first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
  },

  /**
   * Договір у тому вигляді, у якому його показують: сума, предмет, КПКВ і
   * контрагенти. `id` — ідентифікатор джерела, тому повторний прогін
   * оновлює рядок, а не додає другий.
   *
   * `contractors` — JSON, а не таблиця: контрагент без договору не існує, і
   * другий рядок на кожного дав би друге правило «хто сторона договору».
   */
  spending_documents: {
    name: "spending_documents",
    owner: "api-dev",
    purpose: "Договори розпорядників: номер, дати, сума, предмет, КПКВ і контрагенти (JSON).",
    create: `CREATE TABLE IF NOT EXISTS spending_documents (
        id TEXT PRIMARY KEY,
        edrpou TEXT NOT NULL DEFAULT '',
        kind TEXT NOT NULL DEFAULT 'contract',
        number TEXT NOT NULL DEFAULT '',
        document_date TEXT NOT NULL DEFAULT '',
        sign_date TEXT NOT NULL DEFAULT '',
        amount REAL NOT NULL DEFAULT 0,
        currency TEXT NOT NULL DEFAULT 'UAH',
        subject TEXT NOT NULL DEFAULT '',
        cpv TEXT NOT NULL DEFAULT '',
        contractors TEXT NOT NULL DEFAULT '[]',
        fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_spending_documents_org ON spending_documents(edrpou, document_date)",
    ],
  },

  /**
   * Платіж казначейства: хто, кому, коли, скільки і за якою класифікацією.
   *
   * `recipt_edrpou` — з друкарською помилкою в самому джерелі; колонка
   * повторює його, щоб збіг з API був буквальним (docs/SPENDING.md §2).
   * Порожній код означає «не оприлюднено», а не «не платили».
   */
  spending_transactions: {
    name: "spending_transactions",
    owner: "api-dev",
    purpose: "Платежі Є-data: платник, отримувач, дата, сума, призначення, КЕКВ/КПК і договір.",
    create: `CREATE TABLE IF NOT EXISTS spending_transactions (
        id TEXT PRIMARY KEY,
        payer_edrpou TEXT NOT NULL DEFAULT '',
        payer_name TEXT NOT NULL DEFAULT '',
        recipt_edrpou TEXT NOT NULL DEFAULT '',
        recipt_name TEXT NOT NULL DEFAULT '',
        trans_date TEXT NOT NULL DEFAULT '',
        amount REAL NOT NULL DEFAULT 0,
        currency TEXT NOT NULL DEFAULT 'UAH',
        payment_details TEXT NOT NULL DEFAULT '',
        kekv TEXT NOT NULL DEFAULT '',
        kpk TEXT NOT NULL DEFAULT '',
        budget_code TEXT NOT NULL DEFAULT '',
        contract_id TEXT NOT NULL DEFAULT '',
        contract_number TEXT NOT NULL DEFAULT '',
        source_name TEXT NOT NULL DEFAULT '',
        region_code TEXT NOT NULL DEFAULT '',
        fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_spending_transactions_payer ON spending_transactions(payer_edrpou, trans_date)",
      "CREATE INDEX IF NOT EXISTS idx_spending_transactions_recipt ON spending_transactions(recipt_edrpou, trans_date)",
      // Межі дат: без індексу кожен промах кеша читав усю таблицю (див. range.ts).
      "CREATE INDEX IF NOT EXISTS idx_spending_transactions_date ON spending_transactions(trans_date)",
    ],
  },

  /**
   * Курсор прогону: рядок на крок (договори розпорядника, пачка платежів).
   * Живе в базі, а не в пам'яті: обірваний прогін продовжується з нього, а
   * стан видно адміну без читання логів. `error` лишається при рядку —
   * наступний прогін його перезапише лише при спробі знову.
   */
  spending_sync: {
    name: "spending_sync",
    owner: "api-dev",
    purpose: "Стан збору Є-data: крок, період, статус, кількість рядків і причина збою.",
    create: `CREATE TABLE IF NOT EXISTS spending_sync (
        key TEXT PRIMARY KEY,
        kind TEXT NOT NULL DEFAULT '',
        period TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending',
        rows INTEGER NOT NULL DEFAULT 0,
        started_at TEXT NOT NULL DEFAULT (datetime('now')),
        finished_at TEXT,
        error TEXT NOT NULL DEFAULT ''
      )`,
  },

  // ── Стіл: спільний простір двох сторін ────────────────────────────────

  /**
   * Тема «Стола» — одиниця розмови, а не папка. `turn` — **рішення**, а не
   * висновок з останнього запису: нотатка перекидала б хід без питання.
   * `tags` — JSON, `archived_at` ховає тему, не стираючи історію.
   */
  desk_threads: {
    name: "desk_threads",
    owner: "api-dev",
    purpose: "Теми «Стола»: група й підгрупа, статус, чия черга, теги, строк боргу й архів.",
    create: `CREATE TABLE IF NOT EXISTS desk_threads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_key TEXT NOT NULL DEFAULT 'plan',
        subgroup TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        turn TEXT NOT NULL DEFAULT 'none',
        tags TEXT NOT NULL DEFAULT '[]',
        due_at TEXT,
        priority INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        last_entry_at TEXT NOT NULL DEFAULT (datetime('now')),
        archived_at TEXT
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_desk_threads_group ON desk_threads(group_key, status)",
      "CREATE INDEX IF NOT EXISTS idx_desk_threads_turn ON desk_threads(turn, last_entry_at)",
      "CREATE INDEX IF NOT EXISTS idx_desk_threads_last ON desk_threads(last_entry_at)",
    ],
  },

  /**
   * Запис стрічки: `author` — **сторона** (`serhii`/`buffy`), не користувач, і
   * саме з нього робиться чип «від кого». `meta` — те, що не текст.
   */
  desk_entries: {
    name: "desk_entries",
    owner: "api-dev",
    purpose: "Записи стрічки «Стола»: сторона-автор, вид, текст і знімок додаткових полів.",
    create: `CREATE TABLE IF NOT EXISTS desk_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        thread_id INTEGER NOT NULL,
        author TEXT NOT NULL DEFAULT 'serhii',
        kind TEXT NOT NULL DEFAULT 'note',
        body TEXT NOT NULL DEFAULT '',
        meta TEXT NOT NULL DEFAULT '{}',
        reply_to INTEGER,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        edited_at TEXT
      )`,
    indexes: ["CREATE INDEX IF NOT EXISTS idx_desk_entries_thread ON desk_entries(thread_id, id)"],
  },

  /**
   * Файли «Стола»: рядок на файл, байти — в R2 під `desk/<thread_id>/…`.
   * `r2_key` унікальний у `CREATE TABLE`; `entry_id` порожній, коли файл
   * прикріплено до теми без запису.
   */
  desk_files: {
    name: "desk_files",
    owner: "api-dev",
    purpose: "Файли «Стола»: ім'я, тип, розмір і ключ R2; байти лежать у бакеті, не в базі.",
    create: `CREATE TABLE IF NOT EXISTS desk_files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        thread_id INTEGER NOT NULL,
        entry_id INTEGER,
        author TEXT NOT NULL DEFAULT 'serhii',
        name TEXT NOT NULL,
        mime TEXT NOT NULL DEFAULT '',
        bytes INTEGER NOT NULL DEFAULT 0,
        r2_key TEXT NOT NULL UNIQUE,
        sha256 TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    indexes: [
      "CREATE INDEX IF NOT EXISTS idx_desk_files_thread ON desk_files(thread_id, id)",
      "CREATE INDEX IF NOT EXISTS idx_desk_files_entry ON desk_files(entry_id)",
    ],
  },

  /**
   * Прочитане по сторонах: до якого запису тема вичитана. Ключ
   * `(side, thread_id)` — сторін рівно дві, і «нове з твого візиту» має сенс
   * лише для них.
   */
  desk_reads: {
    name: "desk_reads",
    owner: "api-dev",
    purpose: "До якого запису кожна сторона вичитала тему — для позначки «нове».",
    create: `CREATE TABLE IF NOT EXISTS desk_reads (
        side TEXT NOT NULL,
        thread_id INTEGER NOT NULL,
        last_seen_entry_id INTEGER NOT NULL DEFAULT 0,
        seen_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (side, thread_id)
      )`,
  },
} satisfies Record<string, TableDefinition>;

/** Імена всіх оголошених таблиць. */
export type TableName = keyof typeof TABLES;

/** Список оголошених таблиць (для тестів і гейта). */
export const TABLE_NAMES = Object.keys(TABLES) as TableName[];

/** Опис таблиці за іменем або `undefined`, якщо її не оголошено. */
export function tableDefinition(name: string): TableDefinition | undefined {
  return (TABLES as Record<string, TableDefinition>)[name];
}
