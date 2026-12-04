# Тема: три — палянична, світла й темна

Тема — це **повний набір токенів**, а не три кольори людини. Тем рівно три, і людина
**обирає** тему зі списку: перемикачем три стани не показати чесно. Правила теми й
кольору — [`STYLE_COLOR.md`](./STYLE_COLOR.md), карта номерів —
[`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md), словник значень — [`TOKENS.md`](./TOKENS.md).

## Що є

| `data-theme` | Назва | Де живе |
|---|---|---|
| `palianytsia` | Палянична (типова) | `styles/themes.css` (`[data-theme="palianytsia"]`) |
| `light` | Світла | `styles/tokens.css` (`:root, [data-theme="light"]`) |
| `dark` | Темна | `styles/themes.css` (`[data-theme="dark"]`) |

**Палянична** — типовий вигляд продукту: тепле пшеничне полотно в шапці, футері, меню
й модалках, світліший папір карток. **Світла** — нейтральний білий день. **Темна** — не
інверсія світлої: своє тло (індиго → графіт → морська зелень) і світліші акценти.

Ролі в усіх темах ті самі, значення різні: `--text-primary` усюди текст, `--accent`
усюди дія. Тому тема не ламає жодного екрана.

**Тема фарбує все полотно, а не лише вміст.** `--chrome-header-bg` і `--bg-page`
(шапка й низ клієнта Telegram), `--sidebar-bg` (меню), `--surface-modal` (модалки),
`--card-bg` (картки) беруть значення з теми: обрав тему — і весь екран, включно з
нативним хромом клієнта, став її кольору.

**Шрифт не в темі.** Типографіку задає `tokens.css` одна на всі теми.

Чого більше немає: шести авторських наборів, галереї карток, редактора кольорів,
бібліотеки спільних тем, серверних `/api/user/themes` і `/api/public/themes`, таблиці
`theme_schemes` у коді.

## Вибір

**Список, а не перемикач.** `ThemeButton` (`@wwwuabot/shared`) малює `role="radiogroup"`
із трьох рядків — «Палянична», «Світла», «Темна»; поточний позначений рамкою
(`aria-checked`). Стоїть у меню платформи (під обліковим рядком) і в сайдбарі адмінки;
у згорнутому сайдбарі — ті самі три варіанти знаком.

`useStyleTheme().setScheme()` ставить `data-theme` і пише вибір у `localStorage`
(`wwwuabot-theme`) однією дією (`applyTheme()`). Без вибору продукт відкривається в
**паляничній**: це типовий вигляд продукту, а не стан пристрою, тож
`prefers-color-scheme` не читається.

## Контраст

Кожну тему читає `styles/contrast.test.ts` (WCAG AA на всіх поверхнях), повноту
набору — `styles/one-style.test.ts`. Тема, що не тримає AA, на екран не потрапляє.

## Файли

| Що | Де |
|---|---|
| Метадані тем і ключ вибору | `packages/shared/src/styles/registry.ts` |
| Застосування теми (DOM, памʼять) | `packages/shared/src/styles/theme-dom.ts` |
| Палітри | `packages/shared/src/styles/tokens.css`, `themes.css` |
| Список вибору | `packages/shared/src/components/StyleToggle.tsx` |
| Хук стану | `packages/shared/src/components/theme/useStyleTheme.ts` |
| Старт і хром Telegram | `packages/shared/src/app/initTheme.ts`, `telegram-chrome.ts` |
