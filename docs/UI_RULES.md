# Що заборонено в UI

**Власник факту:** чотири наскрізні заборони інтерфейсу — і причина кожної. Токени й вигляд
живуть у [`STYLE_BASELINE.md`](./STYLE_BASELINE.md) (карта номерів — [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md)), знаки — в [`ICONS.md`](./ICONS.md), гейти —
у [`QUALITY_GATE.md`](./QUALITY_GATE.md). Правило в [`../AGENTS.md`](../AGENTS.md) §4 — адреса сюди.

## Емодзі в UI

**ЗАБОРОНЕНІ. Використовувати `<Icon />` з shared.** Виняток — тексти бота
(`bot-dev/src/shared/config/texts.ts`): їх малює Telegram, `<Icon />` там немає й бути не може; поза
`check:quality`.

## Стилі поза спільною папкою

**Стилі — рівно в `packages/shared/src/styles/`; в оболонках — лише `@import`.** Перелік єдиного UI
(усі кирпичики зі зразками й присудом ужитку) — сторінка **`/style`** в адмінці: каталог вигляду
оновлює `npm run doc:style`, його свіжість стереже `npm run check:style`. Вигляд сторінки беруть із
каталогу ролей — [`STYLE_CATALOG.md`](./STYLE_CATALOG.md).

## Меню

**Меню — модалка над скримом, а не дропдаун:** висоту їй дає вміст, і стоїть вона по центру екрана.
Виняток один — дропдаун дій картки («···»).

## Нативні діалоги

**`alert` / `confirm` / `prompt` ЗАБОРОНЕНІ. Використовувати `useDialog()`.**

Причина не стилістична: у Telegram Mini App на iOS WebView немає в'юхи для нативних діалогів —
`prompt` повертає `null`, `confirm` — `false`, `alert` не показується взагалі. Спільний діалог
малюється тими самими `.wb-modal-*`, тож вигляд однаковий в обох оболонках, і він єдиний для обох —
окремих діалогів у застосунках немає.

```tsx
import { useDialog } from "@wwwuabot/ui/dialog";

const dialog = useDialog();
await dialog.alert("Щось зламалось", { tone: "danger" });
if (!(await dialog.confirm("Видалити?", { tone: "danger", confirmText: "Видалити" }))) return;
const name = await dialog.prompt("Назва:", { validate: (v) => (v.trim() ? null : "Порожньо") });
```

`DialogProvider` стоїть біля кореня `main.tsx` в обох оболонках — там же, де `initTheme()`.

## Очі агента

Правки вигляду — не наосліп: `npm run shots` знімає дев-воркери справжнім Chromium у двох
ширинах. Сторінки платформи поза Telegram порожні (чекають `initData`). Інлайн у адмінці рахує
`npm run check:inline`.

## Знаки

Іконки — `<Icon name="home" size={16} />` з `@wwwuabot/shared`. Окремого списку іконок у
документації немає навмисно (він дрейфує): єдине джерело — `ICON_NAMES` / `IconName` у
`components/icon-names.ts`, гліфи — в `icons.tsx`. Знаки малюємо самі: один знак = одне значення
(правило 26 [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md)).
