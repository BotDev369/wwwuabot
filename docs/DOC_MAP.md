# Куди йти з задачею

**Власник факту:** маршрут «задача → документ» і «що з'явилось → куди писати». Реєстр самих
документів — [`README.md`](./README.md); як виносити тему — [`DOC_GROWTH.md`](./DOC_GROWTH.md).

## Який документ відкрити під задачу

Реєстр «що є» — [`README.md`](./README.md); ця таблиця — «що відкрити, коли я саме це роблю».
Великі сховища (`CONTENT_MODEL`, `DATA_MODEL`, `DESIGN_SYSTEM`) читати з
початку не потрібно: правило нижче каже, який саме розділ має сенс.

| Задача | Спершу відкрити | Потім |
|---|---|---|
| Новий REST-ендпоінт | [`RECIPES.md`](./RECIPES.md) §1, валідація тіла — §1a, [`API.md`](./API.md) (група доступу) | [`DATA_MODEL.md`](./DATA_MODEL.md) — таблиця й власник |
| Нова таблиця або колонка D1 | [`RECIPES.md`](./RECIPES.md) §2, [`D1_OPS.md`](./D1_OPS.md) | [`DATA_MODEL.md`](./DATA_MODEL.md) |
| Перейменування / перебудова таблиці | [`RECIPES.md`](./RECIPES.md) §3, [`D1_OPS.md`](./D1_OPS.md) «Перебудова» | — |
| Повідомлення: доступ, модель, чернетки й фото | [`MESSAGES.md`](./MESSAGES.md) | [`API.md`](./API.md), [`DATA_MODEL.md`](./DATA_MODEL.md) |
| Новий блок сторінки | [`RECIPES.md`](./RECIPES.md) §10, [`GLOSSARY.md`](./GLOSSARY.md) | [`STYLE_BASELINE.md`](./STYLE_BASELINE.md) — правило 14 |
| Новий клас `.wb-*` | [`RECIPES.md`](./RECIPES.md) §4 | [`PLATFORM_BRICKS.md`](./PLATFORM_BRICKS.md) — кирпичик чи стиль оболонки |
| Екран платформи (TWA) | [`SCREEN_TEMPLATE.md`](./SCREEN_TEMPLATE.md) — архетип і секції, [`RECIPES.md`](./RECIPES.md) §5, [`PLATFORM.md`](./PLATFORM.md) — карта | [`PLATFORM_CHROME.md`](./PLATFORM_CHROME.md) — екран і хром, [`STYLE_BASELINE.md`](./STYLE_BASELINE.md) — розмітка |
| Екран або кнопка бота | [`RECIPES.md`](./RECIPES.md) §6, [`../bot-dev/README.md`](../bot-dev/README.md) | [`GLOSSARY.md`](./GLOSSARY.md) — терміни екрана |
| Розмітка, класи, токени | [`STYLE_BASELINE.md`](./STYLE_BASELINE.md), [`TOKENS.md`](./TOKENS.md) | [`SURFACES.md`](./SURFACES.md) або [`MESSAGES.md`](./MESSAGES.md) — якщо це поверхня |
| Колір, тема, позначення вибору | [`STYLE_COLOR.md`](./STYLE_COLOR.md), [`THEMES.md`](./THEMES.md) | [`TOKENS.md`](./TOKENS.md) — значення |
| Діалог, вибір, кнопка, сайдбар | [`STYLE_CONTROLS.md`](./STYLE_CONTROLS.md) | [`SURFACES.md`](./SURFACES.md), [`COLLECTIONS.md`](./COLLECTIONS.md) |
| Таблиця, список у `DataTable` | [`STYLE_TABLE.md`](./STYLE_TABLE.md) | [`COLLECTIONS.md`](./COLLECTIONS.md) — рядок і фільтри |
| Підпис, акаунт, знак рядка контенту | [`STYLE_CONTENT.md`](./STYLE_CONTENT.md) | [`ICONS.md`](./ICONS.md), [`COLLECTIONS.md`](./COLLECTIONS.md) |
| Тема: схема, шрифт, застосування | [`THEMES.md`](./THEMES.md) | [`VISIBILITY.md`](./VISIBILITY.md) — публічність |
| Магазин: замовлення, статуси, оповіщення | [`SHOPS.md`](./SHOPS.md) | [`PRODUCTS.md`](./PRODUCTS.md), [`SHOP_UI.md`](./SHOP_UI.md) |
| Сторінка з шаблону | [`PAGES.md`](./PAGES.md) | [`CONTENT_MODEL.md`](./CONTENT_MODEL.md) — адреса й контент |
| Видимість, профіль | [`VISIBILITY.md`](./VISIBILITY.md) | [`ADS.md`](./ADS.md), [`GAMES.md`](./GAMES.md) |
| Самооцінка «Розвиток» | [`ASSESSMENTS.md`](./ASSESSMENTS.md) | [`ASSESSMENT_PEERS.md`](./ASSESSMENT_PEERS.md) |
| Заголовки безпеки, CORS, CSP | [`SECURITY.md`](./SECURITY.md), код — `packages/shared/src/security/headers.ts`, стережить `npm test` |
| Повторна доставка вебхука, дубль замовлення чи повідомлення | [`IDEMPOTENCY.md`](./IDEMPOTENCY.md) | [`MESSAGES.md`](./MESSAGES.md), [`SHOP_ORDERS.md`](./SHOP_ORDERS.md) |
| Відповідь третьої сторони, Hyrum's Law, контракт API | [`EXTERNAL.md`](./EXTERNAL.md) | [`API.md`](./API.md), [`SECURITY.md`](./SECURITY.md) |
| Доступ, адмін-гейт, ідентичність | [`API.md`](./API.md) (групи доступу), [`PLATFORM_SCREENS.md`](./PLATFORM_SCREENS.md) | — |
| Вступ у продукт і в проєкт, запрошення | [`ENTRY_MODES.md`](./ENTRY_MODES.md) | [`API.md`](./API.md) — групи доступу |
| Модель спільноти: видимість, доступ, життєвий цикл | [`COMMUNITY_MODEL.md`](./COMMUNITY_MODEL.md) | [`COMMUNITIES.md`](./COMMUNITIES.md) — історія й кроки, [`ENTRY_MODES.md`](./ENTRY_MODES.md) — вступ |
| Меню, ряди навігації, адреси екранів | [`NAVIGATION.md`](./NAVIGATION.md) | [`PLATFORM_CHROME.md`](./PLATFORM_CHROME.md) — хром, [`SCREEN_TEXTS.md`](./SCREEN_TEXTS.md) — рядок реєстру |
| Шари продукту: спільнота, простір, фічі, акаунт | [`COMMUNITIES.md`](./COMMUNITIES.md) | [`FEATURES.md`](./FEATURES.md) — фічі, [`BACKLOG.md`](./BACKLOG.md) — черга |
| Що заборонено в інтерфейсі (емодзі, діалоги, стилі) | [`UI_RULES.md`](./UI_RULES.md) | [`STYLE_COLOR.md`](./STYLE_COLOR.md) — токени, [`QUALITY_GATE.md`](./QUALITY_GATE.md) — гейти |
| Як відпрацьовується один запит власника | [`AGENT_LOOP.md`](./AGENT_LOOP.md) | [`BACKLOG.md`](./BACKLOG.md), [`STATE.md`](./STATE.md) — звідки береться борг |
| Дані Є-data: договори, платежі, звіти | [`SPENDING.md`](./SPENDING.md) — контракт джерела | [`SPENDING_COLLECTOR.md`](./SPENDING_COLLECTOR.md) — збір і сховище, [`SPENDING_SET.md`](./SPENDING_SET.md) — набір і повнота, [`SPENDING_UI.md`](./SPENDING_UI.md) — екрани, [`DATA_MODEL.md`](./DATA_MODEL.md) — таблиці |
| Де зберігати нові дані (пристрій / KV / D1 / R2) | [`STORAGE.md`](./STORAGE.md) | [`DATA_MODEL.md`](./DATA_MODEL.md) — таблиця й власник |
| Що здешевлювати далі з витрат | [`RESOURCE_PLAN.md`](./RESOURCE_PLAN.md) | [`D1_QUERY_COST.md`](./D1_QUERY_COST.md), [`CLOUDFLARE_AUDIT.md`](./CLOUDFLARE_AUDIT.md) |
| Мониторинг, падіння, зрізи | [`MONITORING.md`](./MONITORING.md) | [`QUALITY_GATE.md`](./QUALITY_GATE.md) |
| Журнал дій: що пишеться і як читається | [`EVENTS.md`](./EVENTS.md) — карта | [`EVENTS_WRITE.md`](./EVENTS_WRITE.md), [`EVENTS_READ.md`](./EVENTS_READ.md), [`EVENTS_CHECKPOINTS.md`](./EVENTS_CHECKPOINTS.md), [`EVENTS_ADMIN.md`](./EVENTS_ADMIN.md) |
| Довести, що коміт на проді | [`DEPLOY_PROOF.md`](./DEPLOY_PROOF.md) | [`CI_TRIAGE.md`](./CI_TRIAGE.md) — коли деплой упав, [`CI_PIPELINE.md`](./CI_PIPELINE.md) — час прогону |
| Чому прогін CI довгий або де розподілити роботу | [`CI_PIPELINE.md`](./CI_PIPELINE.md) | [`DEPLOY_PROOF.md`](./DEPLOY_PROOF.md) — що саме перевіряє деплой |
| Тест під дотиком або перевірка в браузері | [`TEST_LAYERS.md`](./TEST_LAYERS.md) | [`QUALITY_GATE.md`](./QUALITY_GATE.md) — пороги й реєстр |
| Написати або винести правило | [`DOC_GROWTH.md`](./DOC_GROWTH.md) | [`AGENTS.md`](../AGENTS.md) — адреса, не копія |
| Написати коментар у коді | [`COMMENTS.md`](./COMMENTS.md) | — |
| Зрозуміти, чому так | [`DECISIONS.md`](./DECISIONS.md) | — |

## Куди писати нове

| Що з'явилось | Куди |
|---|---|
| Нове правило, заборона, конвенція | `AGENTS.md` (відповідний §) |
| Нова тема, яка заслуговує документа | новий маленький `.md` у `docs/` + рядок у таблиці вище |
| Правило про повторний вхід або мутацію з ключем | [`IDEMPOTENCY.md`](./IDEMPOTENCY.md) |
| Правило про зовнішній контракт або недовірені дані | [`EXTERNAL.md`](./EXTERNAL.md) |
| Правило про скелет екрана або архетип | [`SCREEN_TEMPLATE.md`](./SCREEN_TEMPLATE.md) |
| Новий рецепт | [`RECIPES.md`](./RECIPES.md) |
| Нове пояснення, яке проситься в код | стандарт — [`COMMENTS.md`](./COMMENTS.md), потім рядок у документі теми |
| Ухвалене рішення, до якого треба повертатися | рядок у доменному файлі реєстру (карта — [`DECISIONS.md`](./DECISIONS.md)) |
| Тема, довша за три рядки, або секція `AGENTS.md`, що переросла | алгоритм винесення — [`DOC_GROWTH.md`](./DOC_GROWTH.md), потім тема і рядок у покажчику вище |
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
| Новий клас | спочатку правило в `packages/shared/src/styles/`, тоді вжиток; перелік — `AGENTS.md` §3 |
| Нова іконка | спершу правило 26 — [`ICONS.md`](./ICONS.md), тоді `packages/shared/src/components/icons.tsx` (перелік імен — у коді) |
| Правило про джерело Є-data або його межі | [`SPENDING.md`](./SPENDING.md); збір і сховище — [`SPENDING_COLLECTOR.md`](./SPENDING_COLLECTOR.md); набір і повнота — [`SPENDING_SET.md`](./SPENDING_SET.md); екрани — [`SPENDING_UI.md`](./SPENDING_UI.md) |
| Новий ендпоїнт | нікуди вручну: `npm run doc:api` перегенеровує [`API.md`](./API.md) |
| Нова таблиця або колонка D1 | реєстр `packages/shared/src/database/tables.ts` + рядок у [`DATA_MODEL.md`](./DATA_MODEL.md) |
| Видалений домен, що лишив сліди в базі | рядок у [`DB_LEGACY.md`](./DB_LEGACY.md) |
| Правило адреси, діплінка чи параметрів URL | [`CONTENT_MODEL.md`](./CONTENT_MODEL.md) + код `packages/shared/src/content/resolve.ts` |
| Виміряне число | **нікуди**: його друкують самі гейти (`npm run check:css` / `check:docs` / `check:quality` / `npm test`) |
