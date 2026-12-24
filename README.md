# WWWUABOT

> Модульна Telegram-платформа: бот + Web Mini App + Page Builder.
>
> Контент розділений за призначенням, а не зібраний в одну таблицю: сторінка
> платформи — `platform_pages` (`slug` + `page_data`), екран платформи —
> `platform_screens` (ключ, місце в меню, слова), екран бота — `bot_scenarios`
> (`lookup`, `widget_html` / `rich_html`). Модель — `DATA-23`.

[![CI/CD](https://github.com/BotDev369/wwwuabot/actions/workflows/deploy.yml/badge.svg)](https://github.com/BotDev369/wwwuabot/actions/workflows/deploy.yml)
[![TypeScript](https://img.shields.io/badge/typescript-0%20any-blue.svg)](packages/shared/)
[![License](https://img.shields.io/badge/license-AGPL%20v3-blue.svg)](LICENSE)

---

## Архітектура

npm workspaces монорепо з 4 Cloudflare Workers:

| Сервіс | Стек | Роль |
|---|---|---|
| `bot-dev/` | grammY, D1, Queues | Telegram-бот, сценарії |
| `api-dev/` | D1, KV, власний router | REST API, бізнес-логіка |
| `web-platform-dev/` | React 19, Vite 8, Tailwind 4 | Telegram Mini App |
| `web-admin-dev/` | React 19, Vite 8, Page Builder | Адмін-панель |
| `packages/shared/` | TypeScript | Спільні типи, утиліти, дизайн-токени |
| `packages/ui/` | React 19 | Блоки Page Builder і спільні кирпичики |

`api-dev` не використовує веб-фреймворк: маршрутизація — це розбір `pathname` у
`api-dev/src/router.ts` плюс контролери в `src/controllers/`. Це свідомо: залежностей менше, а
кожен шлях видно в одному файлі. `web` і `web-admin` — тонкі оболонки: до D1 не ходить жоден із
них, усі дані йдуть через `api-dev`.

**Середовища:** задеплоєні лише дев-воркери. Прода немає, і прод вмикається **конфігом**, а не
правками логіки — рішення «це прод?» приймає рівно одна функція `isProduction()`
(`packages/shared/src/config/environment.ts`).

---

## Швидкий старт

```bash
git clone https://github.com/BotDev369/wwwuabot.git && cd wwwuabot
npm install
npm test                  # Vitest
npm run typecheck         # TypeScript strict, 0 any
npm run lint              # ESLint
npm run format:check      # Prettier (той самий гейт, що в CI)
npm run dev --workspace=bot-dev          # Запуск бота
npm run dev --workspace=api-dev          # Запуск API
npm run dev --workspace=web-platform-dev # Web Mini App
npm run dev --workspace=web-admin-dev    # Адмін-панель
```

---

## Документація

**Покажчик усіх знань — `RULE-14`**: один запис = одна тема = один власник факту. Короткі
правила — у [`docs/PROJECT_RULES.md`](docs/PROJECT_RULES.md), решта знань — у приватній базі D1
записами з кодами (`node scripts/kb.mjs get CODE`; інструкція — `KB-01`, реєстр кодів —
`kb/registry.json`). Найпотрібніше:

- [PROJECT_RULES.md](docs/PROJECT_RULES.md) — архітектура, доменні терміни, правила й заборони (для AI-агентів)
- `OPS-01` — покрокові рецепти типових задач
- `GATE-01` — пороги гейтів, леджер боргу
- [CONTRIBUTING.md](CONTRIBUTING.md) — гейти перед пушем і конвенція комітів

Виміряних чисел (файли, рядки, тести, класи) в документах немає — їх друкують самі гейти
(`npm run check:css` / `check:docs` / `check:quality` / `npm test`) і вони старіють швидше, ніж їх
перечитують.

---

## CI/CD

Деплой автоматичний при пуші в `main` через GitHub Actions — деплояться **всі** воркери, і кожен
деплой тегується комітом (`$GITHUB_SHA`). Фільтра шляхів немає навмисно: він відповідав би «чи
змінився воркер у цьому пуші», а не «чи відрізняється задеплоєне від `main`», і після одного
червоного прогону воркер міг тихо відстати.

Перед деплоєм обов'язкові гейти — будь-який збій блокує **весь** деплой.

**Що саме ловить кожен гейт і як його запускати — `GATE-01`.**

Ті самі гейти виконуються на кожен pull request. Деплої воркерів не перекриваються: `concurrency`
ставить їх у чергу, щоб старіший коміт не ліг поверх новішого.

---

## Ліцензія

[GNU AGPL v3](LICENSE) — похідні проекти зобов'язані залишатись open source.
