# Документація проєкту: покажчик

**Код — це адреса.** Повний текст кожного документа лежить у приватній базі за кодом
(`RULE-14`, `DATA-01`, …). Цей файл — реєстр адрес, а не копія тексту. Що документ тримає,
каже його власна шапка «Власник факту».

```bash
node scripts/kb.mjs get DATA-01            # один розділ цілком
node scripts/kb.mjs search "деплой доказ"  # пошук по базі
```

Інструкція до самої бази — [`KB.md`](./KB.md). **Куди йти з задачею** — [`DOC_MAP.md`](./DOC_MAP.md).

**Один документ = одна тема = один власник факту.** Якщо число чи правило потрібне в двох
місцях, його тримає один документ, а інші на нього посилаються.

## Де що лежить

Кожен `.md` із `docs/` мусить мати тут рядок — стежить `npm run check:docs`. Стовпчик
«База» — домен і коди розділів цього документа; розділи йдуть у порядку файла.

| Документ | База |
|---|---|
| [`./PROJECT_RULES.md`](./PROJECT_RULES.md) | RULE · RULE-01, RULE-36, RULE-37, RULE-38, RULE-39, RULE-40, RULE-41 |
| [`DOC_MAP.md`](./DOC_MAP.md) | RULE · RULE-02, RULE-42, RULE-43 |
| [`KB.md`](./KB.md) | — |
| [`STATE.md`](./STATE.md) | OPS · OPS-26, OPS-27 |
| [`SECURITY.md`](./SECURITY.md) | API · API-06, API-07 |
| [`EXTERNAL.md`](./EXTERNAL.md) | API · API-08 |
| [`IDEMPOTENCY.md`](./IDEMPOTENCY.md) | API · API-02, API-03 |
| [`TEST_ACCOUNTS.md`](./TEST_ACCOUNTS.md) | OPS · OPS-33 |
| [`COMMENTS.md`](./COMMENTS.md) | OPS · OPS-02 |
| [`DECISIONS.md`](./DECISIONS.md) | RULE · RULE-34 |
| [`DECISIONS_DATA.md`](./DECISIONS_DATA.md) | RULE · RULE-35 |
| [`DECISIONS_CONTENT.md`](./DECISIONS_CONTENT.md) | RULE · RULE-30 |
| [`DECISIONS_UI.md`](./DECISIONS_UI.md) | RULE · RULE-31 |
| [`DECISIONS_TENANCY.md`](./DECISIONS_TENANCY.md) | RULE · RULE-25, RULE-26 |
| [`DECISIONS_ADMIN.md`](./DECISIONS_ADMIN.md) | RULE · RULE-21, RULE-22 |
| [`DECISIONS_QUALITY.md`](./DECISIONS_QUALITY.md) | RULE · RULE-32 |
| [`DOC_GROWTH.md`](./DOC_GROWTH.md) | RULE · RULE-23, RULE-24 |
| [`RECIPES.md`](./RECIPES.md) | OPS · OPS-01, OPS-35 |
| [`GLOSSARY.md`](./GLOSSARY.md) | RULE · RULE-11, RULE-12, RULE-13 |
| [`DESIGN_AGREED.md`](./DESIGN_AGREED.md) | UI-COLOR · UI-08, UI-09, UI-10, UI-11, UI-12 |
| [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) | UI-COLOR · UI-36 |
| [`SCREEN_TEMPLATE.md`](./SCREEN_TEMPLATE.md) | UI-COLOR · UI-21, UI-22 |
| [`SCREENS_CANVAS.md`](./SCREENS_CANVAS.md) | OPS · OPS-38, OPS-39, OPS-40 |
| [`STYLE_BASELINE.md`](./STYLE_BASELINE.md) | UI-COLOR · UI-41 |
| [`STYLE_COLOR.md`](./STYLE_COLOR.md) | UI-COLOR · UI-23, UI-24 |
| [`STYLE_CONTROLS.md`](./STYLE_CONTROLS.md) | UI-COLOR · UI-42 |
| [`STYLE_TABLE.md`](./STYLE_TABLE.md) | UI-COLOR · UI-20 |
| [`STYLE_CONTENT.md`](./STYLE_CONTENT.md) | UI-COLOR · UI-34 |
| [`STYLE.md`](./STYLE.md) | UI-COLOR · UI-38 |
| [`TOKENS.md`](./TOKENS.md) | UI-COLOR · UI-13, UI-14, UI-15, UI-16 |
| [`ICONS.md`](./ICONS.md) | UI-COLOR · UI-44 |
| [`SURFACES.md`](./SURFACES.md) | UI-COLOR · UI-31 |
| [`MESSAGES.md`](./MESSAGES.md) | DATA · DATA-25, DATA-26 |
| [`FAVORITES.md`](./FAVORITES.md) | DATA · DATA-47 |
| [`EVENTS.md`](./EVENTS.md) | DATA · DATA-51 |
| [`EVENTS_WRITE.md`](./EVENTS_WRITE.md) | DATA · DATA-17, DATA-18, DATA-19 |
| [`EVENTS_READ.md`](./EVENTS_READ.md) | DATA · DATA-44 |
| [`EVENTS_CHECKPOINTS.md`](./EVENTS_CHECKPOINTS.md) | DATA · DATA-39, DATA-40 |
| [`EVENTS_ADMIN.md`](./EVENTS_ADMIN.md) | DATA · DATA-33, DATA-34 |
| [`COLLECTIONS.md`](./COLLECTIONS.md) | DATA · DATA-12, DATA-13, DATA-14, DATA-52, DATA-53 |
| [`VISIBILITY.md`](./VISIBILITY.md) | DATA · DATA-31, DATA-32 |
| [`THEMES.md`](./THEMES.md) | UI-COLOR · UI-32, UI-33 |
| [`STYLE_CATALOG.md`](./STYLE_CATALOG.md) | UI-COLOR · UI-37 |
| [`API.md`](./API.md) | API · API-01, API-09 |
| [`DATA_MODEL.md`](./DATA_MODEL.md) | DATA · DATA-01 |
| [`DATA_MODEL_CORE.md`](./DATA_MODEL_CORE.md) | DATA · DATA-41 |
| [`DATA_MODEL_CONTENT.md`](./DATA_MODEL_CONTENT.md) | DATA · DATA-45 |
| [`DATA_MODEL_PEOPLE.md`](./DATA_MODEL_PEOPLE.md) | DATA · DATA-37, DATA-38 |
| [`DATA_MODEL_MESSAGES.md`](./DATA_MODEL_MESSAGES.md) | DATA · DATA-50 |
| [`DATA_MODEL_BOT.md`](./DATA_MODEL_BOT.md) | DATA · DATA-48 |
| [`DATA_MODEL_SHOP.md`](./DATA_MODEL_SHOP.md) | DATA · DATA-42 |
| [`DATA_MODEL_OPS.md`](./DATA_MODEL_OPS.md) | DATA · DATA-35, DATA-36 |
| [`DATA_MODEL_INDEXES.md`](./DATA_MODEL_INDEXES.md) | DATA · DATA-46 |
| [`STORAGE.md`](./STORAGE.md) | OPS · OPS-28, OPS-29 |
| [`RESOURCE_PLAN.md`](./RESOURCE_PLAN.md) | OPS · OPS-14, OPS-15, OPS-16 |
| [`CONTENT_MODEL.md`](./CONTENT_MODEL.md) | DATA · DATA-23, DATA-24 |
| [`WIDGETS.md`](./WIDGETS.md) | UI-COLOR · UI-17, UI-18, UI-19 |
| [`SEARCH.md`](./SEARCH.md) | API · API-04, API-05 |
| [`AGENT_REPORTS.md`](./AGENT_REPORTS.md) | OPS · OPS-32 |
| [`BACKLOG.md`](./BACKLOG.md) | OPS · OPS-10, OPS-11, OPS-12, OPS-13 |
| [`URL.md`](./URL.md) | DATA · DATA-29, DATA-30 |
| [`SCREEN_TEXTS.md`](./SCREEN_TEXTS.md) | UI-COLOR · UI-27, UI-28 |
| [`FEATURES.md`](./FEATURES.md) | RULE · RULE-27, RULE-28 |
| [`UI_RULES.md`](./UI_RULES.md) | UI-COLOR · UI-01 |
| [`AGENT_LOOP.md`](./AGENT_LOOP.md) | RULE · RULE-33 |
| [`ENTRY_MODES.md`](./ENTRY_MODES.md) | RULE · RULE-07, RULE-08, RULE-09, RULE-10 |
| [`COMMUNITY_MODEL.md`](./COMMUNITY_MODEL.md) | RULE · RULE-17, RULE-18 |
| [`NAVIGATION.md`](./NAVIGATION.md) | UI-COLOR · UI-29, UI-30 |
| [`COMMUNITIES.md`](./COMMUNITIES.md) | RULE · RULE-03, RULE-04, RULE-05, RULE-06 |
| [`HOME_STORIES.md`](./HOME_STORIES.md) | UI-COLOR · UI-02, UI-03, UI-04, UI-05, UI-06, UI-07 |
| [`TEXT_AUDIT.md`](./TEXT_AUDIT.md) | OPS · OPS-31 |
| [`CLOUDFLARE_AUDIT.md`](./CLOUDFLARE_AUDIT.md) | OPS · OPS-05, OPS-06, OPS-07, OPS-08, OPS-09 |
| [`D1_QUERY_COST.md`](./D1_QUERY_COST.md) | OPS · OPS-30 |
| [`PAGES.md`](./PAGES.md) | DATA · DATA-09, DATA-10, DATA-11 |
| [`RESEARCH.md`](./RESEARCH.md) | OPS · OPS-22, OPS-23 |
| [`PAGE_AUDIT.md`](./PAGE_AUDIT.md) | OPS · OPS-24, OPS-25 |
| [`SPENDING.md`](./SPENDING.md) | SPEND · SPEND-01, SPEND-02, SPEND-03 |
| [`SPENDING_COLLECTOR.md`](./SPENDING_COLLECTOR.md) | SPEND · SPEND-04, SPEND-05, SPEND-06 |
| [`SPENDING_SET.md`](./SPENDING_SET.md) | SPEND · SPEND-07, SPEND-08 |
| [`SPENDING_UI.md`](./SPENDING_UI.md) | SPEND · SPEND-09 |
| [`SHOPS.md`](./SHOPS.md) | SHOP · SHOP-06, SHOP-07 |
| [`SHOP_ORDERS.md`](./SHOP_ORDERS.md) | SHOP · SHOP-04, SHOP-05 |
| [`PRODUCTS.md`](./PRODUCTS.md) | SHOP · SHOP-01, SHOP-02, SHOP-03 |
| [`SHOP_UI.md`](./SHOP_UI.md) | SHOP · SHOP-08, SHOP-09 |
| [`ADS.md`](./ADS.md) | SHOP · SHOP-10, SHOP-11 |
| [`TRACKERS.md`](./TRACKERS.md) | DATA · DATA-02, DATA-03, DATA-04, DATA-05, DATA-54 |
| [`ASSESSMENTS.md`](./ASSESSMENTS.md) | DATA · DATA-06, DATA-07, DATA-08 |
| [`ANALYSIS.md`](./ANALYSIS.md) | DATA · DATA-20, DATA-21, DATA-22 |
| [`ANALYSIS_DECISIONS.md`](./ANALYSIS_DECISIONS.md) | RULE · RULE-29 |
| [`ASSESSMENT_PEERS.md`](./ASSESSMENT_PEERS.md) | DATA · DATA-27, DATA-28 |
| [`GAMES.md`](./GAMES.md) | DATA · DATA-43 |
| [`D1_OPS.md`](./D1_OPS.md) | DATA · DATA-15, DATA-16 |
| [`DB_LEGACY.md`](./DB_LEGACY.md) | DATA · DATA-49 |
| [`PLATFORM.md`](./PLATFORM.md) | UI-COLOR · UI-45 |
| [`PLATFORM_MOBILE.md`](./PLATFORM_MOBILE.md) | UI-COLOR · UI-39 |
| [`PLATFORM_CHROME.md`](./PLATFORM_CHROME.md) | UI-COLOR · UI-25, UI-26 |
| [`PLATFORM_SHELLS.md`](./PLATFORM_SHELLS.md) | UI-COLOR · UI-40 |
| [`PLATFORM_BRICKS.md`](./PLATFORM_BRICKS.md) | UI-COLOR · UI-35 |
| [`PLATFORM_SCREENS.md`](./PLATFORM_SCREENS.md) | UI-COLOR · UI-43 |
| [`SKILLS.md`](./SKILLS.md) | RULE · RULE-19, RULE-20 |
| [`QUALITY_GATE.md`](./QUALITY_GATE.md) | GATE · GATE-01, GATE-03, GATE-04 |
| [`CI_PIPELINE.md`](./CI_PIPELINE.md) | OPS · OPS-20, OPS-21, OPS-36 |
| [`DEPLOY_PROOF.md`](./DEPLOY_PROOF.md) | OPS · OPS-03 |
| [`TEST_LAYERS.md`](./TEST_LAYERS.md) | GATE · GATE-02 |
| [`CI_TRIAGE.md`](./CI_TRIAGE.md) | OPS · OPS-04, OPS-34 |
| [`MONITORING.md`](./MONITORING.md) | OPS · OPS-17, OPS-18, OPS-19 |
| [`../bot-dev/README.md`](../bot-dev/README.md) | — |

## Бюджет розміру

Межі, права на більше й межа редагування живуть в одному місці — [`QUALITY_GATE.md`](./QUALITY_GATE.md);
цей файл їх не повторює. Числа друкує сам `npm run check:docs` у кожному прогоні, тому
вписаного розміру тут немає: вписане число старіє першим.
