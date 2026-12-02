# Платформа: дві оболонки й межа спільного

**Власник факту:** спільна архітектура `web-platform-dev` і `web-admin-dev`, що живе в `packages/*`, а що лишається в оболонці.

Частина теми «платформа»; карта й точка входу — [`PLATFORM.md`](./PLATFORM.md).
Сусіди: [`PLATFORM_BRICKS.md`](./PLATFORM_BRICKS.md) — кирпичики, [`PLATFORM_CHROME.md`](./PLATFORM_CHROME.md) — хром,
[`SCREEN_TEXTS.md`](./SCREEN_TEXTS.md) — хлібний шлях із реєстру.

## Дві оболонки: одна архітектура

```
src/
├── app/          AuthGate.tsx, router.tsx, routes.ts
├── layout/       хром оболонки: AppShell.tsx + Sidebar/ (адмінка) або
│                 PlatformShell.tsx + PlatformSidebar.tsx (платформа)
├── pages/
├── shared/       api/
└── features/     лише в адмінці
```

Каркас — **спільні кирпичики** (`app-chrome.css`), оболонка лише складає їх і додає своє: у адмінці —
`layout/AppShell.tsx` + `layout/Sidebar/*` (`adminNav.store` — склад і порядок меню), у платформи —
`layout/PlatformShell.tsx` + `layout/PlatformSidebar.tsx` (сайдбар на спільних `SideBar` + `SideBarMenu`;
склад пунктів приходить із реєстру екранів — `platform_screens` через `ScreensProvider`, а не з
коду; на телефоні меню виїжджає поверхнею зі скримом, кнопку дає `AppBar.onMenu`); auth у кожної
свій — `app/AuthGate.tsx`.

**Хлібний шлях — один рядок із реєстру.** Під «ПАЛЯНИЦЯ» стоїть
`Розділ › Підрозділ › Сторінка`: батьків дає `parent_key`, назву — рядок екрана, а клік по
батьківському рівню веде на нього. Екран передає лише назву з даних (трекер, товар, тест), тож
новий крок не забуває про старі. Реєстр — `packages/shared/src/screens/registry.json`, правило —
[`SCREEN_TEXTS.md`](./SCREEN_TEXTS.md).

`web-platform-dev` — auth через TWA SDK (підписаний `initData`), API через service binding;
**власного `src/stores/` немає**: стан живе в хуках сторінок і фіч, а спільний Zustand-стор — у
`@wwwuabot/shared` (`useAppStore`), якщо він колись знадобиться.

`web-admin-dev` — auth через cookie + HMAC; прикладні стори живуть у своїх фічах
(`features/scenarios/store`, `features/users/store`), а навігація — `layout/Sidebar/adminNav.store.ts`.

### Межа: що спільне, а що лишається в оболонці

Обидві — оболонки навколо спільного ядра. Ділити можна *логіку*, не *рішення*.

| Шар | Спільний? | Куди |
|---|---|---|
| Типи, утиліти, токени, **увесь CSS** (включно з файлами екранів) | ✅ | `packages/shared/src/styles/` |
| Рендеринг блоків і сторінок (`PageRenderer`) | ✅ | `packages/ui` |
| Транспорт API (`apiFetch`) | ✅ | `packages/shared` |
| Перевірка сесії (HMAC, cookie, `initData`) — **чиста функція** | ✅ | `packages/shared/src/security/` |
| `AuthGate` (що робити при провалі) | ❌ | окремо в кожному застосунку |
| Роутер, `worker.ts`, `wrangler.toml` | ❌ | окремо |

**Ключове:** перевірка — спільна, реакція на провал — своя (TWA показує «відкрийте в Telegram»,
адмінка — `LoginScreen`). Інакше злите рішення тягне в shared роутинг, `worker.ts` і `wrangler.toml`.
