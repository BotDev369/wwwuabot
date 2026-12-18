# Куди йти з задачею

**Власник факту:** маршрут «задача → документ» і «що з'явилось → куди писати». Реєстр самих
документів — [`README.md`](./README.md); як виносити тему — [`DOC_GROWTH.md`](./DOC_GROWTH.md).

## Який документ відкрити під задачу

Код після документа — його адреса в базі: `node scripts/kb.mjs get RULE-02` віддає розділ
цілком. Таблиця каже, **що відкрити, коли я саме це роблю**; реєстр «що є» —
[`README.md`](./README.md).
Великі сховища (`CONTENT_MODEL`, `DATA_MODEL`, `DESIGN_SYSTEM`) читати з
початку не потрібно: правило нижче каже, який саме розділ має сенс.

| Задача | Спершу відкрити · код бази | Потім |
|---|---|---|
| Новий REST-ендпоінт | [`RECIPES.md`](./RECIPES.md) · `OPS-01` §1, валідація тіла — §1a, [`API.md`](./API.md) · `API-01` (група доступу) | [`DATA_MODEL.md`](./DATA_MODEL.md) · `DATA-01` — таблиця й власник |
| Нова таблиця або колонка D1 | [`RECIPES.md`](./RECIPES.md) · `OPS-01` §2, [`D1_OPS.md`](./D1_OPS.md) · `DATA-15` | [`DATA_MODEL.md`](./DATA_MODEL.md) · `DATA-01` |
| Перейменування / перебудова таблиці | [`RECIPES.md`](./RECIPES.md) · `OPS-01` §3, [`D1_OPS.md`](./D1_OPS.md) · `DATA-15` «Перебудова» | — |
| Повідомлення: доступ, модель, чернетки й фото | [`MESSAGES.md`](./MESSAGES.md) · `DATA-25` | [`API.md`](./API.md) · `API-01`, [`DATA_MODEL.md`](./DATA_MODEL.md) · `DATA-01` |
| Новий блок сторінки | [`RECIPES.md`](./RECIPES.md) · `OPS-01` §10, [`GLOSSARY.md`](./GLOSSARY.md) · `RULE-11` | [`STYLE_BASELINE.md`](./STYLE_BASELINE.md) · `UI-41` — правило 14 |
| Новий клас `.wb-*` | [`RECIPES.md`](./RECIPES.md) · `OPS-01` §4 | [`PLATFORM_BRICKS.md`](./PLATFORM_BRICKS.md) · `UI-35` — кирпичик чи стиль оболонки |
| Швидко показати текстування чи прототип екрана | [`SCREENS_CANVAS.md`](./SCREENS_CANVAS.md) · `OPS-38` — полотно й жести | [`SCREEN_TEMPLATE.md`](./SCREEN_TEMPLATE.md) — коли екран іде в платформу |
| Екран платформи (TWA) | [`SCREEN_TEMPLATE.md`](./SCREEN_TEMPLATE.md) · `UI-21` — архетип і секції, [`RECIPES.md`](./RECIPES.md) · `OPS-01` §5, [`PLATFORM.md`](./PLATFORM.md) · `UI-45` — карта | [`PLATFORM_CHROME.md`](./PLATFORM_CHROME.md) · `UI-25` — екран і хром, [`STYLE_BASELINE.md`](./STYLE_BASELINE.md) · `UI-41` — розмітка |
| Екран або кнопка бота | [`RECIPES.md`](./RECIPES.md) · `OPS-01` §6, [`../bot-dev/README.md`](../bot-dev/README.md) | [`GLOSSARY.md`](./GLOSSARY.md) · `RULE-11` — терміни екрана |
| Розмітка, класи, токени | [`STYLE_BASELINE.md`](./STYLE_BASELINE.md) · `UI-41`, [`TOKENS.md`](./TOKENS.md) · `UI-13` | [`SURFACES.md`](./SURFACES.md) · `UI-31` або [`MESSAGES.md`](./MESSAGES.md) · `DATA-25` — якщо це поверхня |
| Колір, тема, позначення вибору | [`STYLE_COLOR.md`](./STYLE_COLOR.md) · `UI-23`, [`THEMES.md`](./THEMES.md) · `UI-32` | [`TOKENS.md`](./TOKENS.md) · `UI-13` — значення |
| Діалог, вибір, кнопка, сайдбар | [`STYLE_CONTROLS.md`](./STYLE_CONTROLS.md) · `UI-42` | [`SURFACES.md`](./SURFACES.md) · `UI-31`, [`COLLECTIONS.md`](./COLLECTIONS.md) · `DATA-12` |
| Таблиця, список у `DataTable` | [`STYLE_TABLE.md`](./STYLE_TABLE.md) · `UI-20` | [`COLLECTIONS.md`](./COLLECTIONS.md) · `DATA-12` — рядок і фільтри |
| Підпис, акаунт, знак рядка контенту | [`STYLE_CONTENT.md`](./STYLE_CONTENT.md) · `UI-34` | [`ICONS.md`](./ICONS.md) · `UI-44`, [`COLLECTIONS.md`](./COLLECTIONS.md) · `DATA-12` |
| Тема: схема, шрифт, застосування | [`THEMES.md`](./THEMES.md) · `UI-32` | [`VISIBILITY.md`](./VISIBILITY.md) · `DATA-31` — публічність |
| Магазин: замовлення, статуси, оповіщення | [`SHOPS.md`](./SHOPS.md) · `SHOP-06` | [`PRODUCTS.md`](./PRODUCTS.md) · `SHOP-01`, [`SHOP_UI.md`](./SHOP_UI.md) · `SHOP-08` |
| Сторінка з шаблону | [`PAGES.md`](./PAGES.md) · `DATA-09` | [`CONTENT_MODEL.md`](./CONTENT_MODEL.md) · `DATA-23` — адреса й контент |
| Видимість, профіль | [`VISIBILITY.md`](./VISIBILITY.md) · `DATA-31` | [`ADS.md`](./ADS.md) · `SHOP-10`, [`GAMES.md`](./GAMES.md) · `DATA-43` |
| Самооцінка «Розвиток» | [`ASSESSMENTS.md`](./ASSESSMENTS.md) · `DATA-06` | [`ASSESSMENT_PEERS.md`](./ASSESSMENT_PEERS.md) · `DATA-27` |
| Заголовки безпеки, CORS, CSP | [`SECURITY.md`](./SECURITY.md) · `API-06`, код — `packages/shared/src/security/headers.ts`, стережить `npm test` |
| Повторна доставка вебхука, дубль замовлення чи повідомлення | [`IDEMPOTENCY.md`](./IDEMPOTENCY.md) · `API-02` | [`MESSAGES.md`](./MESSAGES.md) · `DATA-25`, [`SHOP_ORDERS.md`](./SHOP_ORDERS.md) · `SHOP-04` |
| Відповідь третьої сторони, Hyrum's Law, контракт API | [`EXTERNAL.md`](./EXTERNAL.md) · `API-08` | [`API.md`](./API.md) · `API-01`, [`SECURITY.md`](./SECURITY.md) · `API-06` |
| Доступ, адмін-гейт, ідентичність | [`API.md`](./API.md) · `API-01` (групи доступу), [`PLATFORM_SCREENS.md`](./PLATFORM_SCREENS.md) · `UI-43` | — |
| Вступ у продукт і в проєкт, запрошення | [`ENTRY_MODES.md`](./ENTRY_MODES.md) · `RULE-07` | [`API.md`](./API.md) · `API-01` — групи доступу |
| Модель спільноти: видимість, доступ, життєвий цикл | [`COMMUNITY_MODEL.md`](./COMMUNITY_MODEL.md) · `RULE-17` | [`COMMUNITIES.md`](./COMMUNITIES.md) · `RULE-03` — історія й кроки, [`ENTRY_MODES.md`](./ENTRY_MODES.md) · `RULE-07` — вступ |
| Меню, ряди навігації, адреси екранів | [`NAVIGATION.md`](./NAVIGATION.md) · `UI-29` | [`PLATFORM_CHROME.md`](./PLATFORM_CHROME.md) · `UI-25` — хром, [`SCREEN_TEXTS.md`](./SCREEN_TEXTS.md) · `UI-27` — рядок реєстру |
| Шари продукту: спільнота, простір, фічі, акаунт | [`COMMUNITIES.md`](./COMMUNITIES.md) · `RULE-03` | [`FEATURES.md`](./FEATURES.md) · `RULE-27` — фічі, [`BACKLOG.md`](./BACKLOG.md) · `OPS-10` — черга |
| Що заборонено в інтерфейсі (емодзі, діалоги, стилі) | [`UI_RULES.md`](./UI_RULES.md) · `UI-01` | [`STYLE_COLOR.md`](./STYLE_COLOR.md) · `UI-23` — токени, [`QUALITY_GATE.md`](./QUALITY_GATE.md) · `GATE-01` — гейти |
| Як відпрацьовується один запит власника | [`AGENT_LOOP.md`](./AGENT_LOOP.md) · `RULE-33` | [`BACKLOG.md`](./BACKLOG.md) · `OPS-10`, [`STATE.md`](./STATE.md) · `OPS-26` — звідки береться борг |
| Дані Є-data: договори, платежі, звіти | [`SPENDING.md`](./SPENDING.md) · `SPEND-01` — контракт джерела | [`SPENDING_COLLECTOR.md`](./SPENDING_COLLECTOR.md) · `SPEND-04` — збір і сховище, [`SPENDING_SET.md`](./SPENDING_SET.md) · `SPEND-07` — набір і повнота, [`SPENDING_UI.md`](./SPENDING_UI.md) · `SPEND-09` — екрани, [`DATA_MODEL.md`](./DATA_MODEL.md) · `DATA-01` — таблиці |
| Де зберігати нові дані (пристрій / KV / D1 / R2) | [`STORAGE.md`](./STORAGE.md) · `OPS-28` | [`DATA_MODEL.md`](./DATA_MODEL.md) · `DATA-01` — таблиця й власник |
| Що здешевлювати далі з витрат | [`RESOURCE_PLAN.md`](./RESOURCE_PLAN.md) · `OPS-14` | [`D1_QUERY_COST.md`](./D1_QUERY_COST.md) · `OPS-30`, [`CLOUDFLARE_AUDIT.md`](./CLOUDFLARE_AUDIT.md) · `OPS-05` |
| Мониторинг, падіння, зрізи | [`MONITORING.md`](./MONITORING.md) · `OPS-17` | [`QUALITY_GATE.md`](./QUALITY_GATE.md) · `GATE-01` |
| Журнал дій: що пишеться і як читається | [`EVENTS.md`](./EVENTS.md) · `DATA-51` — карта | [`EVENTS_WRITE.md`](./EVENTS_WRITE.md) · `DATA-17`, [`EVENTS_READ.md`](./EVENTS_READ.md) · `DATA-44`, [`EVENTS_CHECKPOINTS.md`](./EVENTS_CHECKPOINTS.md) · `DATA-39`, [`EVENTS_ADMIN.md`](./EVENTS_ADMIN.md) · `DATA-33` |
| Довести, що коміт на проді | [`DEPLOY_PROOF.md`](./DEPLOY_PROOF.md) · `OPS-03` | [`CI_TRIAGE.md`](./CI_TRIAGE.md) · `OPS-04` — коли деплой упав, [`CI_PIPELINE.md`](./CI_PIPELINE.md) · `OPS-20` — час прогону |
| Чому прогін CI довгий або де розподілити роботу | [`CI_PIPELINE.md`](./CI_PIPELINE.md) · `OPS-20` | [`DEPLOY_PROOF.md`](./DEPLOY_PROOF.md) · `OPS-03` — що саме перевіряє деплой |
| Тест під дотиком або перевірка в браузері | [`TEST_LAYERS.md`](./TEST_LAYERS.md) · `GATE-02` | [`QUALITY_GATE.md`](./QUALITY_GATE.md) · `GATE-01` — пороги й реєстр |
| Написати або винести правило | [`DOC_GROWTH.md`](./DOC_GROWTH.md) · `RULE-23` | [`PROJECT_RULES.md`](./PROJECT_RULES.md) — адреса, не копія |
| Написати коментар у коді | [`COMMENTS.md`](./COMMENTS.md) · `OPS-02` | — |
| Зрозуміти, чому так | [`DECISIONS.md`](./DECISIONS.md) · `RULE-34` | — |

## Куди писати нове

| Що з'явилось | Куди |
|---|---|
| Нове правило, заборона, конвенція | `PROJECT_RULES.md` (відповідний §) |
| Нова тема, яка заслуговує документа | новий маленький `.md` у `docs/` + рядок у таблиці вище |
| Правило про повторний вхід або мутацію з ключем | [`IDEMPOTENCY.md`](./IDEMPOTENCY.md) |
| Правило про зовнішній контракт або недовірені дані | [`EXTERNAL.md`](./EXTERNAL.md) |
| Правило про скелет екрана або архетип | [`SCREEN_TEMPLATE.md`](./SCREEN_TEMPLATE.md) |
| Новий рецепт | [`RECIPES.md`](./RECIPES.md) |
| Нове пояснення, яке проситься в код | стандарт — [`COMMENTS.md`](./COMMENTS.md), потім рядок у документі теми |
| Ухвалене рішення, до якого треба повертатися | рядок у доменному файлі реєстру (карта — [`DECISIONS.md`](./DECISIONS.md)) |
| Тема, довша за три рядки, або секція `PROJECT_RULES.md`, що переросла | алгоритм винесення — [`DOC_GROWTH.md`](./DOC_GROWTH.md), потім тема і рядок у покажчику вище |
| Новий гейт або поріг | [`QUALITY_GATE.md`](./QUALITY_GATE.md); якщо гейт про одну тему — документ цієї теми (напр. `check:db` — у [`DATA_MODEL.md`](./DATA_MODEL.md)) |
| Новий шар перевірки або браузерний доказ | [`TEST_LAYERS.md`](./TEST_LAYERS.md) |
| Зміна в розподілі роботи CI | [`CI_PIPELINE.md`](./CI_PIPELINE.md) |
| Зміна в доказі деплою або замку пушу | [`DEPLOY_PROOF.md`](./DEPLOY_PROOF.md) |
| Новий токен або наскрізне правило вигляду | тематичний файл правила ([`STYLE_BASELINE.md`](./STYLE_BASELINE.md), [`STYLE_COLOR.md`](./STYLE_COLOR.md), [`STYLE_CONTROLS.md`](./STYLE_CONTROLS.md), [`STYLE_TABLE.md`](./STYLE_TABLE.md), [`STYLE_CONTENT.md`](./STYLE_CONTENT.md)); номер правила не змінювати — на нього посилається код, а карту тримає [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) |
| Правило про товар магазину | [`PRODUCTS.md`](./PRODUCTS.md); §3 і §4 у [`SHOPS.md`](./SHOPS.md) — покажчики (номери не змінювати: на них посилається код) |
| Новий блок сторінки | рецепт у [`RECIPES.md`](./RECIPES.md) §10; реєстр блоків — [`GLOSSARY.md`](./GLOSSARY.md) |
| Правило про екран магазину | [`SHOP_UI.md`](./SHOP_UI.md); §9 у [`SHOPS.md`](./SHOPS.md) — покажчик |
| Правило про самооцінку й інструмент | [`ASSESSMENTS.md`](./ASSESSMENTS.md); ліцензії та зміст інструментів — у `AssessmentTest.sources` (код) |
| Правило про розподіл результатів між людьми | [`ASSESSMENT_PEERS.md`](./ASSESSMENT_PEERS.md) |
| Правило про поверхню або колекцію | [`SURFACES.md`](./SURFACES.md), [`MESSAGES.md`](./MESSAGES.md) / [`COLLECTIONS.md`](./COLLECTIONS.md); номер правила — у [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) |
| Новий клас | спочатку правило в `packages/shared/src/styles/`, тоді вжиток; перелік — `PROJECT_RULES.md` §3 |
| Нова іконка | спершу правило 26 — [`ICONS.md`](./ICONS.md), тоді `packages/shared/src/components/icons.tsx` (перелік імен — у коді) |
| Правило про джерело Є-data або його межі | [`SPENDING.md`](./SPENDING.md); збір і сховище — [`SPENDING_COLLECTOR.md`](./SPENDING_COLLECTOR.md); набір і повнота — [`SPENDING_SET.md`](./SPENDING_SET.md); екрани — [`SPENDING_UI.md`](./SPENDING_UI.md) |
| Новий ендпоїнт | нікуди вручну: `npm run doc:api` перегенеровує [`API.md`](./API.md) |
| Нова таблиця або колонка D1 | реєстр `packages/shared/src/database/tables.ts` + рядок у [`DATA_MODEL.md`](./DATA_MODEL.md) |
| Видалений домен, що лишив сліди в базі | рядок у [`DB_LEGACY.md`](./DB_LEGACY.md) |
| Правило адреси, діплінка чи параметрів URL | [`CONTENT_MODEL.md`](./CONTENT_MODEL.md) + код `packages/shared/src/content/resolve.ts` |
| Виміряне число | **нікуди**: його друкують самі гейти (`npm run check:css` / `check:docs` / `check:quality` / `npm test`) |
