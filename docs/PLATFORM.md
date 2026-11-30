# Платформа: мобільний пріоритет і дві оболонки

Власник правил **`web-platform-dev` і `web-admin-dev`** — двох оболонок одного продукту. Каркас і
мірки — `packages/shared/src/styles/app-chrome.css`; правила вигляду — `docs/DESIGN_SYSTEM.md`;
поверхні — `docs/SURFACES.md`, листування — `docs/MESSAGES.md`.

**Правило одне на всі частини:** оболонка складає
спільні кирпичики й додає лише свою логіку — вигляд не має другої копії ні в одній з них.

## Карта

| Питання | Де відповідь |
|---|---|
| Чому оболонки однакові, мобільний пріоритет, мірки рядка списку | [`PLATFORM_MOBILE.md`](./PLATFORM_MOBILE.md) |
| Екран і хром: шапка Telegram, хедер, верхівка, тема, меню, «Назад» | [`PLATFORM_CHROME.md`](./PLATFORM_CHROME.md) |
| Архітектура двох оболонок і межа «спільне / своє» | [`PLATFORM_SHELLS.md`](./PLATFORM_SHELLS.md) |
| Каркас із кирпичиків: футер, смуги, картка людини (правило 12) | [`PLATFORM_BRICKS.md`](./PLATFORM_BRICKS.md) |
| Екрани: «Сервіси», акаунт, замовлення | [`PLATFORM_SCREENS.md`](./PLATFORM_SCREENS.md) |
