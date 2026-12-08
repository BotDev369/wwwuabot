# Документація проєкту: покажчик

**Куди йти з задачею** — [`DOC_MAP.md`](./DOC_MAP.md): який документ відкрити під конкретну
роботу і куди писати нове. Тут — реєстр того, що є.

**Один документ = одна тема = один власник факту.** Якщо число чи правило потрібне в двох
місцях, його тримає один документ, а інші на нього посилаються.

## Де що лежить

Таблиця — це **реєстр документів**: кожен `.md` із `docs/` мусить мати тут рядок, інакше документ не
знайдуть (стежить `npm run check:docs`). Другий стовпчик — **тег**, а не опис: що документ тримає,
каже його власна шапка «Власник факту», а покажчик лише адресує (адреса, не копія).

| Документ | Тег |
|---|---|
| [`../AGENTS.md`](../AGENTS.md) | **правила роботи** |
| [`DOC_MAP.md`](./DOC_MAP.md) | **маршрут «задача → документ»** |
| [`KB.md`](./KB.md) | **база знань: коди, читання, публікація** |
| [`STATE.md`](./STATE.md) | **що розійшлося з документацією і як це закривається** |
| [`SECURITY.md`](./SECURITY.md) | **заголовки безпеки, CORS, CSP** |
| [`EXTERNAL.md`](./EXTERNAL.md) | **межа із зовнішнім світом: контракт і недовіра** |
| [`IDEMPOTENCY.md`](./IDEMPOTENCY.md) | **повторна доставка й повторний запит** |
| [`TEST_ACCOUNTS.md`](./TEST_ACCOUNTS.md) | **тестові акаунти агента** |
| [`COMMENTS.md`](./COMMENTS.md) | **коментарі в коді** |
| [`DECISIONS.md`](./DECISIONS.md) | **журнал рішень — карта доменів** |
| [`DECISIONS_DATA.md`](./DECISIONS_DATA.md) | рішення: дані й D1 |
| [`DECISIONS_CONTENT.md`](./DECISIONS_CONTENT.md) | рішення: контент і адреси |
| [`DECISIONS_UI.md`](./DECISIONS_UI.md) | рішення: вигляд і кирпичики |
| [`DECISIONS_TENANCY.md`](./DECISIONS_TENANCY.md) | рішення: проєкти й журнал |
| [`DECISIONS_ADMIN.md`](./DECISIONS_ADMIN.md) | рішення: адмінка, фічі, вступ |
| [`DECISIONS_QUALITY.md`](./DECISIONS_QUALITY.md) | рішення: безпека й докази |
| [`DOC_GROWTH.md`](./DOC_GROWTH.md) | **як ростити документацію** |
| [`RECIPES.md`](./RECIPES.md) | **як робити типові задачі** |
| [`GLOSSARY.md`](./GLOSSARY.md) | мова продукту |
| [`DESIGN_AGREED.md`](./DESIGN_AGREED.md) | **погоджений вигляд A · Світанок** |
| [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) | **карта нумерованих правил вигляду** |
| [`SCREEN_TEMPLATE.md`](./SCREEN_TEMPLATE.md) | **скелет екрана: архетипи й міри** |
| [`STYLE_BASELINE.md`](./STYLE_BASELINE.md) | вигляд: класи й кирпичики |
| [`STYLE_COLOR.md`](./STYLE_COLOR.md) | вигляд: колір і вибір |
| [`STYLE_CONTROLS.md`](./STYLE_CONTROLS.md) | вигляд: керування |
| [`STYLE_TABLE.md`](./STYLE_TABLE.md) | вигляд: таблиця |
| [`STYLE_CONTENT.md`](./STYLE_CONTENT.md) | вигляд: мова інтерфейсу |
| [`STYLE.md`](./STYLE.md) | **яким мусить бути стиль** |
| [`TOKENS.md`](./TOKENS.md) | токени вигляду |
| [`ICONS.md`](./ICONS.md) | знаки |
| [`SURFACES.md`](./SURFACES.md) | поверхні: аркуш і композер |
| [`MESSAGES.md`](./MESSAGES.md) | повідомлення й медіа |
| [`FAVORITES.md`](./FAVORITES.md) | обране |
| [`EVENTS.md`](./EVENTS.md) | журнал дій: карта |
| [`EVENTS_WRITE.md`](./EVENTS_WRITE.md) | журнал дій: запис |
| [`EVENTS_READ.md`](./EVENTS_READ.md) | журнал дій: читання й індекси |
| [`EVENTS_CHECKPOINTS.md`](./EVENTS_CHECKPOINTS.md) | журнал дій: чек-поінти |
| [`EVENTS_ADMIN.md`](./EVENTS_ADMIN.md) | журнал дій: «Аналітика» й прибирання |
| [`COLLECTIONS.md`](./COLLECTIONS.md) | колекції людини |
| [`VISIBILITY.md`](./VISIBILITY.md) | видимість профілю |
| [`THEMES.md`](./THEMES.md) | теми: світла й темна |
| [`STYLE_CATALOG.md`](./STYLE_CATALOG.md) | каталог стилю |
| [`API.md`](./API.md) | шляхи API й групи доступу |
| [`DATA_MODEL.md`](./DATA_MODEL.md) | **карта таблиць D1** |
| [`DATA_MODEL_CORE.md`](./DATA_MODEL_CORE.md) | таблиці: люди й доступ |
| [`DATA_MODEL_CONTENT.md`](./DATA_MODEL_CONTENT.md) | таблиці: контент і адреси |
| [`DATA_MODEL_PEOPLE.md`](./DATA_MODEL_PEOPLE.md) | таблиці: колекції людини |
| [`DATA_MODEL_MESSAGES.md`](./DATA_MODEL_MESSAGES.md) | таблиці: переписка |
| [`DATA_MODEL_BOT.md`](./DATA_MODEL_BOT.md) | таблиці: стан бота |
| [`DATA_MODEL_SHOP.md`](./DATA_MODEL_SHOP.md) | таблиці: магазин |
| [`DATA_MODEL_OPS.md`](./DATA_MODEL_OPS.md) | таблиці: журнал, моніторинг, Є-data |
| [`DATA_MODEL_INDEXES.md`](./DATA_MODEL_INDEXES.md) | індекси й унікальність |
| [`STORAGE.md`](./STORAGE.md) | **де живуть дані** |
| [`RESOURCE_PLAN.md`](./RESOURCE_PLAN.md) | **реєстр витрат** |
| [`CONTENT_MODEL.md`](./CONTENT_MODEL.md) | контент сторінок |
| [`WIDGETS.md`](./WIDGETS.md) | бот на віджетах |
| [`SEARCH.md`](./SEARCH.md) | пошук у боті |
| [`AGENT_REPORTS.md`](./AGENT_REPORTS.md) | **звіти агента** |
| [`BACKLOG.md`](./BACKLOG.md) | **борги й плани** |
| [`URL.md`](./URL.md) | контракт адреси |
| [`SCREEN_TEXTS.md`](./SCREEN_TEXTS.md) | **екран — рядок `platform_screens`** |
| [`FEATURES.md`](./FEATURES.md) | **фічі проєкту** |
| [`UI_RULES.md`](./UI_RULES.md) | **що заборонено в UI** |
| [`AGENT_LOOP.md`](./AGENT_LOOP.md) | **цикл одного запиту** |
| [`ENTRY_MODES.md`](./ENTRY_MODES.md) | **вхід у продукт і в проєкт** |
| [`COMMUNITY_MODEL.md`](./COMMUNITY_MODEL.md) | **модель спільноти: видимість × доступ** |
| [`NAVIGATION.md`](./NAVIGATION.md) | **ряди меню, адреси, обране** |
| [`COMMUNITIES.md`](./COMMUNITIES.md) | **шари продукту: простір, спільнота, фічі, акаунт** |
| [`HOME_STORIES.md`](./HOME_STORIES.md) | головна-сторіз і сторінка «Спільноти» |
| [`TEXT_AUDIT.md`](./TEXT_AUDIT.md) | аудит залишкових слів у коді |
| [`CLOUDFLARE_AUDIT.md`](./CLOUDFLARE_AUDIT.md) | що коштує запит |
| [`D1_QUERY_COST.md`](./D1_QUERY_COST.md) | що читає D1 за тиждень |
| [`PAGES.md`](./PAGES.md) | сторінки з шаблону |
| [`RESEARCH.md`](./RESEARCH.md) | дослідження «вірування і невірування» |
| [`PAGE_AUDIT.md`](./PAGE_AUDIT.md) | сторінки платформи |
| [`SPENDING.md`](./SPENDING.md) | **Є-data (`spending.gov.ua`)** |
| [`SPENDING_COLLECTOR.md`](./SPENDING_COLLECTOR.md) | колектор Є-data |
| [`SPENDING_SET.md`](./SPENDING_SET.md) | набір Є-data |
| [`SPENDING_UI.md`](./SPENDING_UI.md) | екрани Є-data в адмінці |
| [`SHOPS.md`](./SHOPS.md) | магазин |
| [`SHOP_ORDERS.md`](./SHOP_ORDERS.md) | замовлення, статуси, оповіщення продавця |
| [`PRODUCTS.md`](./PRODUCTS.md) | товар магазину |
| [`SHOP_UI.md`](./SHOP_UI.md) | екрани магазину |
| [`ADS.md`](./ADS.md) | дошка оголошень |
| [`TRACKERS.md`](./TRACKERS.md) | трекери |
| [`ASSESSMENTS.md`](./ASSESSMENTS.md) | розділ «Розвиток» |
| [`ANALYSIS.md`](./ANALYSIS.md) | **аналіз людей та подій** |
| [`ANALYSIS_DECISIONS.md`](./ANALYSIS_DECISIONS.md) | **рішення фічі** |
| [`ASSESSMENT_PEERS.md`](./ASSESSMENT_PEERS.md) | блок «Ти не один» |
| [`GAMES.md`](./GAMES.md) | ігри |
| [`D1_OPS.md`](./D1_OPS.md) | як міняти схему D1 |
| [`DB_LEGACY.md`](./DB_LEGACY.md) | легасі-хвіст дев-бази |
| [`PLATFORM.md`](./PLATFORM.md) | платформа: карта |
| [`PLATFORM_MOBILE.md`](./PLATFORM_MOBILE.md) | платформа: однаковість і мобільний |
| [`PLATFORM_CHROME.md`](./PLATFORM_CHROME.md) | платформа: екран і хром |
| [`PLATFORM_SHELLS.md`](./PLATFORM_SHELLS.md) | платформа: дві оболонки й межа |
| [`PLATFORM_BRICKS.md`](./PLATFORM_BRICKS.md) | платформа: каркас із кирпичиків (правило 12) |
| [`PLATFORM_SCREENS.md`](./PLATFORM_SCREENS.md) | платформа: сервіси, акаунт, замовлення |
| [`SKILLS.md`](./SKILLS.md) | **зовнішні Agent Skills: реєстр і піни** |
| [`QUALITY_GATE.md`](./QUALITY_GATE.md) | планка в CI |
| [`CI_PIPELINE.md`](./CI_PIPELINE.md) | прогін гейтів |
| [`DEPLOY_PROOF.md`](./DEPLOY_PROOF.md) | доказ деплою |
| [`TEST_LAYERS.md`](./TEST_LAYERS.md) | шари перевірок |
| [`CI_TRIAGE.md`](./CI_TRIAGE.md) | **розбір падінь деплою** |
| [`MONITORING.md`](./MONITORING.md) | health, логи, Sentry |
| [`../bot-dev/README.md`](../bot-dev/README.md) | бот як система |
## Бюджет розміру — два різні, і в кожного є права

Код і документація — різні жанри, тому ліміт у кожного свій. Межі тримають гейти, а не пам'ять
автора: код — `npm run check:quality`, документи — `npm run check:docs`. **Самі числа, межі й де
живуть права — [`QUALITY_GATE.md`](./QUALITY_GATE.md)**; тут — чому воно так.

**Право на більше — це не виняток для улюбленця, а записана причина.** Файл, який справді не
ділиться, отримує зсунуту м'яку межу разом із поясненням, чому саме він: без причини право через
місяць «оптимізують» назад. Сьогодні таке право **одне**: [`../AGENTS.md`](../AGENTS.md) — єдина
інструкція для агентів, яку читають повністю одним заходом. Правило, яке перестало потребувати права,
право **втрачає**: документ, що вліз у типову межу після поділу на теми, зі списку зникає (так
звільнився `DESIGN_SYSTEM.md`, коли поверхні й колекції поїхали у свої документи).

**Жорстка межа не зсувається нікому:** файл, який її перейшов, не читають — його гортають.

- **Вага рахується разом із рядками.** Полотно з довгих абзаців і полотно з коротких — однакова
  проблема при однаковій кількості рядків, і саме вага (а не рядки) з'їдає контекст.
- **Генеровані документи розмір не нормують** — їхній розмір визначає код, а гейт перевіряє
  **свіжість**: [`API.md`](./API.md), який розійшовся з роутером, — помилка.
- **Файли-дані** (таблиці констант на кшталт `icons.tsx`) у бюджет коду не рахуються: дробити їх
  навпіл — шкодити.
- **Правило росте не текстом, а адресою.** Нове правило — рядок у `AGENTS.md` (з причиною одним
  реченням); тема, довша за три рядки, їде в окремий маленький `.md` за покажчиком.
- **Межа редагування — реальна стеля, а не смак.** Правка в хвості довгого файлу «не знаходить» текст і приходить мовчки; значення меж — [`QUALITY_GATE.md`](./QUALITY_GATE.md), стережить `check:docs`.
- **Реєстр руками не пишуть.** Перелік класів, ендпоїнтів, таблиць, іконок дрейфує першим, тому
  його або друкує гейт (`check:css`, `check:db`, `doc:api`), або він живе в одному місці й
  перевіряється на живість (шляхи, посилання, згадки з коду, `AGENTS.md §N`, рядок у цьому покажчику
  — теж `check:docs`).
- **Дати й розміри в покажчику не стоять.** Дату тримає `git log`: документ правлять комітом, а не
  полем у таблиці, тож поле старіє першим і бреше тихо. Розмір друкує сам `npm run check:docs`
  (скільки файлів, найбільший, разом, хто за межею редагування) у кожному прогоні — вписане число
  поступається місцем тому, яке завжди правдиве.

Причина, чому бюджет взагалі є: **довгий документ неможливо правити акуратно.** Щоб змінити абзац у
полотні, треба відтворити довгий якір байт-у-байт — і будь-яка невидима розбіжність робить правку
неможливою, причому мовчки. Тому стеля стоїть **нижче** за реальну шкоду: вона робить зростання
видимим за місяць до того, як документ стане некерованим, а не в день, коли правити вже нічого.
