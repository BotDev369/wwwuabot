/**
 * Контраст авторських тем за WCAG AA: числа, а не «виглядає нормально».
 *
 * Тем дві, і кожна задає **весь** колірний набір. Тому перевірка читає
 * кожен блок `[data-theme="…"]` (світла тема живе в `tokens.css` під тим самим
 * селектором) і міряє текст на всіх поверхнях, підпис на акценті та видимість
 * підкладок статусів. Нову тему, яка не тримає AA, гейт не пропустить.
 *
 * @module packages/shared/src/styles/contrast.test
 */

/// <reference types="node" />

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrastRatio, hexToRgb, rgbToHex } from "./color";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));

function sheet(file: string): string {
  return readFileSync(join(ROOT, "packages/shared/src/styles", file), "utf8");
}

/** Блок теми з CSS: `[data-theme="id"] { … }` без вкладених правил. */
function themeBlocks(css: string): { id: string; body: string }[] {
  return [...css.matchAll(/\[data-theme="([a-z]+)"\]\s*\{([\s\S]*?)\n\}/g)].map((match) => ({
    id: match[1],
    body: match[2],
  }));
}

/** Значення токена з блоку. Немає — падаємо: ім'я могло змінитись. */
function token(body: string, name: string): string {
  const match = body.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{3,8})`));
  if (!match) throw new Error(`Токен --${name} не знайдено: перевір його ім'я в CSS.`);
  return match[1];
}

/** Значення як є: `#hex`, `rgba()` — усе, крім посилань на інші токени. */
function rawToken(body: string, name: string): string {
  const value = body.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();
  if (!value) throw new Error(`Токен --${name} не знайдено: перевір його ім'я в CSS.`);
  return value;
}

/** Підкладка очима екрана: напівпрозорий шар накладено на поверхню під ним. */
function plateOn(color: string, surface: string): string {
  const rgba = color.match(/rgba?\(([^)]+)\)/);
  const under = hexToRgb(surface);
  if (!rgba || !under) return color;
  const parts = rgba[1]
    .replace("/", " ")
    .split(/[\s,]+/)
    .filter(Boolean);
  const [r, g, b] = parts.slice(0, 3).map(Number);
  const raw = parts[3];
  const alpha =
    raw === undefined ? 1 : Number(raw.replace("%", "")) / (raw.endsWith("%") ? 100 : 1);
  return rgbToHex({
    r: r * alpha + under.r * (1 - alpha),
    g: g * alpha + under.g * (1 - alpha),
    b: b * alpha + under.b * (1 - alpha),
  });
}

/** Наскільки підкладка взагалі видно на поверхні: найбільший зсув каналу. */
function channelDelta(a: string, b: string): number {
  const first = hexToRgb(a);
  const second = hexToRgb(b);
  if (!first || !second) return 0;
  return Math.max(
    Math.abs(first.r - second.r),
    Math.abs(first.g - second.g),
    Math.abs(first.b - second.b),
  );
}

/** Пороги WCAG AA для звичайного тексту й мінімальна видимість підкладки. */
const AA_TEXT = 4.5;
const MIN_PLATE_DELTA = 4;

/** Поверхні, на яких справді стоїть текст (градієнт `--surface` не входить). */
const SURFACES = ["bg-0", "bg-2", "bg-3", "bg-4", "card-bg"] as const;

/** Рівні тексту й статуси: усе це — текст, а не заливка. */
const TEXT_LEVELS = ["text-primary", "text-secondary", "text-muted"] as const;
const STATUSES = ["green", "red", "yellow"] as const;

/** Пари «текст на власній підкладці»: бейдж, чип, вибраний рядок. */
const PLATES = [
  { text: "green", plate: "green-dim" },
  { text: "red", plate: "red-dim" },
  { text: "yellow", plate: "yellow-dim" },
] as const;

/**
 * Акцентна підкладка (hover кнопки закриття) — це іконка, а не абзац: WCAG
 * 1.4.11 для нетекстових елементів треб 3:1. Перевіряємо на картці: підкладка
 * бейджа стоїть на картці, не на хромі клієнта.
 */
const AA_ICON = 3;

function expectAa(color: string, surface: string, label: string): void {
  const ratio = contrastRatio(color, surface);
  expect(ratio, `${label} на ${surface}: ${ratio.toFixed(2)} < ${AA_TEXT}`).toBeGreaterThanOrEqual(
    AA_TEXT,
  );
}

function checkTheme(id: string, body: string): void {
  for (const level of TEXT_LEVELS) {
    for (const surface of SURFACES) {
      expectAa(token(body, level), token(body, surface), `${id}: --${level}`);
    }
  }
  for (const status of STATUSES) {
    for (const surface of SURFACES) {
      expectAa(token(body, status), token(body, surface), `${id}: --${status}`);
    }
  }

  // Кнопка: підпис на акцентній плашці — той самий текст, лише на заливці.
  const accent = token(body, "text-inverse");
  const ratio = contrastRatio(accent, token(body, "accent"));
  expect(ratio, `${id}: підпис на акценті ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(AA_TEXT);

  // Підкладка статусу мусить відрізнятись від картки, інакше бейджа не видно,
  // і тримати власний текст.
  const under = token(body, "card-bg");
  for (const { text, plate } of PLATES) {
    const painted = plateOn(rawToken(body, plate), under);
    expect(
      channelDelta(painted, under),
      `${id}: --${plate} не видно над --card-bg`,
    ).toBeGreaterThanOrEqual(MIN_PLATE_DELTA);
    expectAa(token(body, text), painted, `${id}: --${text} на --${plate}`);
  }

  const accentPlate = plateOn(rawToken(body, "accent-dim"), under);
  expect(
    channelDelta(accentPlate, under),
    `${id}: --accent-dim не видно над --card-bg`,
  ).toBeGreaterThanOrEqual(MIN_PLATE_DELTA);
  const iconRatio = contrastRatio(token(body, "accent"), accentPlate);
  expect(
    iconRatio,
    `${id}: --accent на --accent-dim ${iconRatio.toFixed(2)} < ${AA_ICON}`,
  ).toBeGreaterThanOrEqual(AA_ICON);
}

describe("кожна тема тримає AA", () => {
  const light = themeBlocks(sheet("tokens.css"));
  const other = themeBlocks(sheet("themes.css"));

  it("світла тема оголошена тим самим блоком, що й решта", () => {
    expect(light.map((theme) => theme.id)).toEqual(["light"]);
  });

  for (const theme of [...light, ...other]) {
    it(`${theme.id}: текст, статуси й підпис на кнопці`, () => {
      checkTheme(theme.id, theme.body);
    });
  }
});

/**
 * 60 / 30 / 10: полотно — 60 %, друга поверхня (картки, поля, рядки) — 30 %,
 * золото — 10 %. Тест міряє, що друга поверхня справді відрізняється від
 * полотна, а акцент — від обох: інакше «три кольори» перетворюються на одну
 * пляму, і тексти з іконками читаються одним тоном. Тут же міряються підписи,
 * які на цих поверхнях справді стоять.
 */
describe("60-30-10: три кольори й читабельні підписи", () => {
  const themes = [...themeBlocks(sheet("tokens.css")), ...themeBlocks(sheet("themes.css"))];
  const base = themes.find((theme) => theme.id === "light")!.body;
  /** Токен теми, а якщо вона його не перекриває — базовий: так він і діє в CSS. */
  const value = (body: string, name: string): string => {
    try {
      return token(body, name);
    } catch {
      return token(base, name);
    }
  };

  for (const theme of themes) {
    it(`${theme.id}: друга поверхня відрізняється від полотна`, () => {
      expect(
        channelDelta(token(theme.body, "skool-card-bg"), token(theme.body, "skool-page-bg")),
        `${theme.id}: картка зливається з полотном`,
      ).toBeGreaterThanOrEqual(8);
    });

    it(`${theme.id}: золото не зливається з полотном і поверхнею`, () => {
      for (const base of ["skool-page-bg", "skool-card-bg"] as const) {
        expect(
          channelDelta(token(theme.body, "accent"), token(theme.body, base)),
          `${theme.id}: --accent зливається з --${base}`,
        ).toBeGreaterThanOrEqual(24);
      }
    });

    it(`${theme.id}: підписи на картці, на дії та на полотні сторіз`, () => {
      expectAa(
        value(theme.body, "skool-ink"),
        token(theme.body, "skool-card-bg"),
        `${theme.id}: --skool-ink`,
      );
      expectAa(
        value(theme.body, "cta-ink"),
        token(theme.body, "skool-cta"),
        `${theme.id}: --cta-ink`,
      );
      for (const ink of ["showcase-ink", "story-pitch-ink"] as const) {
        expectAa(
          value(theme.body, ink),
          token(theme.body, "chrome-header-bg"),
          `${theme.id}: --${ink}`,
        );
      }
    });
  }
});

/**
 * Адмінка — ті самі ролі, що й платформа, лише інші поверхні: панель, сайдбар,
 * таблиця, модалка, поле й небезпечна дія. Доти їх ніхто не міряв: панель і
 * сайдбар могли зійтися з текстом в одному тоні, а шапка таблиці — потонути під
 * білим підписом, і побачити це можна було лише очима на телефоні.
 *
 * Числа беруться з тих самих правил, що й на екрані: шапка таблиці — це
 * `color-mix(--data-1 28%, --text-inverse)`, закріплений стовпець — 12%, поле —
 * `--field-bg`. Тому тест падає раніше, ніж людина побачить сіре на сірому.
 */
describe("поверхні адмінки тримають AA", () => {
  const themes = [...themeBlocks(sheet("tokens.css")), ...themeBlocks(sheet("themes.css"))];
  const base = themes.find((theme) => theme.id === "light")!.body;

  /** Значення токена з розкриттям `var(--…)` (і фолбека), як це робить браузер. */
  function resolve(body: string, name: string, depth = 0): string {
    const raw = (() => {
      try {
        return rawToken(body, name);
      } catch {
        return rawToken(base, name);
      }
    })();
    const ref = raw.match(/^var\(\s*--([a-z0-9-]+)\s*(?:,\s*(.+))?\)$/i);
    if (!ref || depth > 6) return raw;
    const next = resolve(body, ref[1], depth + 1);
    return hexToRgb(next) ? next : (ref[2]?.trim() ?? raw);
  }

  /** `color-mix(in srgb, top weight, under)` — та сама арифметика, що в CSS. */
  function mix(top: string, weight: number, under: string): string {
    const first = hexToRgb(top);
    const second = hexToRgb(under);
    if (!first || !second) return top;
    return rgbToHex({
      r: first.r * weight + second.r * (1 - weight),
      g: first.g * weight + second.g * (1 - weight),
      b: first.b * weight + second.b * (1 - weight),
    });
  }

  for (const theme of themes) {
    it(`${theme.id}: панель, сайдбар, модалка й поле`, () => {
      for (const surface of ["card-bg", "sidebar-bg", "surface-modal", "field-bg"] as const) {
        const hex = resolve(theme.body, surface);
        for (const level of TEXT_LEVELS) {
          expectAa(resolve(theme.body, level), hex, `${theme.id}: --${level} на --${surface}`);
        }
        expectAa(resolve(theme.body, "red"), hex, `${theme.id}: --red на --${surface}`);
      }
    });

    it(`${theme.id}: шапка таблиці й закріплений стовпець`, () => {
      const hue = resolve(theme.body, "data-1");
      const under = resolve(theme.body, "text-inverse");
      expectAa(
        resolve(theme.body, "text-primary"),
        mix(hue, 0.28, under),
        `${theme.id}: підпис шапки таблиці`,
      );
      expectAa(
        resolve(theme.body, "text-primary"),
        mix(hue, 0.12, under),
        `${theme.id}: підпис закріпленого стовпця`,
      );
    });

    it(`${theme.id}: небезпечна дія`, () => {
      expectAa(
        resolve(theme.body, "text-inverse"),
        resolve(theme.body, "red"),
        `${theme.id}: --red`,
      );
    });
  }
});

/**
 * Бренд — не тема. Скоринка й золото мусять бути **однаковими** в усіх трьох
 * темах: інакше «Паляниця» лишається лише назвою, а «День» і «Ніч» показують
 * чужий коричневий, і власник бачить «де скоринка, де золото». Гейт читає
 * `--brand-bread`, `--brand-gold` і `--brand-gold-ink` з кожного блоку теми й
 * міряє, що пара справді різна, а підпис на золоті читається.
 */
describe("бренд однаковий у трьох темах", () => {
  const themes = [...themeBlocks(sheet("tokens.css")), ...themeBlocks(sheet("themes.css"))];
  const BREAD = "#a06239";
  const GOLD = "#ffd9a3";

  for (const theme of themes) {
    it(`${theme.id}: скоринка й золото — брендові, не темині`, () => {
      expect(token(theme.body, "brand-bread"), `${theme.id}: --brand-bread`).toBe(BREAD);
      expect(token(theme.body, "brand-gold"), `${theme.id}: --brand-gold`).toBe(GOLD);
    });
  }

  it("скоринка й золото розрізняються, а підпис на золоті читається", () => {
    expect(channelDelta(BREAD, GOLD), "скоринка й золото зливаються").toBeGreaterThanOrEqual(60);
    expectAa(token(themes[0].body, "brand-gold-ink"), GOLD, "підпис на золоті");
  });
});

/**
 * Тема з кольоровим полотном не має нейтральних (чорних, сірих) поверхонь.
 *
 * Це той самий дефект, що власник бачив на скрінах: сторіз сонячні, а картки й
 * хедери — чорні. Сторож міряє **тон**: якщо полотно кольорове, кожна поверхня
 * мусить бути його ступенем (та сама родина тону, помітна насиченість), а не
 * чужою нейтраллю. Для «Дня» й «Ночі» полотно безбарвне — там перевірка не діє.
 */
describe("поверхні — та сама родина тону, що й полотно", () => {
  /** HSL-тон і насиченість: 0–360° і 0–1. */
  function hueAndSaturation(hex: string): { hue: number; saturation: number } {
    const rgb = hexToRgb(hex);
    if (!rgb) return { hue: 0, saturation: 0 };
    const [r, g, b] = [rgb.r / 255, rgb.g / 255, rgb.b / 255];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const light = (max + min) / 2;
    const delta = max - min;
    const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * light - 1));
    let hue = 0;
    if (delta !== 0) {
      if (max === r) hue = ((g - b) / delta) % 6;
      else if (max === g) hue = (b - r) / delta + 2;
      else hue = (r - g) / delta + 4;
      hue = (hue * 60 + 360) % 360;
    }
    return { hue, saturation };
  }

  const themes = [...themeBlocks(sheet("tokens.css")), ...themeBlocks(sheet("themes.css"))];

  for (const theme of themes) {
    const page = hueAndSaturation(token(theme.body, "bg-page"));
    if (page.saturation < 0.3) continue;

    it(`${theme.id}: поверхні не випадають у чорне чи сіре`, () => {
      for (const name of [
        "bg-1",
        "bg-2",
        "bg-3",
        "bg-4",
        "surface",
        "surface-modal",
        "card-bg",
        "sidebar-bg",
        "field-bg",
        "field-bg-raised",
        "skool-card-bg",
      ] as const) {
        const surface = hueAndSaturation(token(theme.body, name));
        expect(surface.saturation, `${theme.id}: --${name} — нейтральна пляма`).toBeGreaterThan(
          0.25,
        );
        const distance = Math.min(
          Math.abs(surface.hue - page.hue),
          360 - Math.abs(surface.hue - page.hue),
        );
        expect(distance, `${theme.id}: --${name} випадає з тону полотна`).toBeLessThanOrEqual(14);
      }
    });
  }
});
