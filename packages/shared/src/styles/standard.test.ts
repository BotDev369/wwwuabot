/**
 * Стандарт стилю один, і його тримає гейт, а не око.
 *
 * Кожен екран платформи й адмінки фарбує тему **тільки токенами**: колір
 * приходить із `tokens.css`/`themes.css`, а не з правила екрана. Доти це було
 * побажання: адмінка місяцями малювала `var(--bg-secondary, #f1f5f9)` — змінної
 * не існує, тож фолбек лишався світло-сірою плитою в усіх трьох темах, а
 * `var(--on-accent)` робив підпис кнопки невидимим. Такі помилки не видно ні
 * в збірці, ні в типах: CSS мовчки бере фолбек.
 *
 * Два сторожа:
 *
 *  1. **Немає вигаданих токенів.** Кожен `var(--x)` у CSS платформи, адмінки й
 *     спільних стилів мусить десь оголошуватись — у CSS або інлайновим стилем
 *     компонента. Виняток один: `--tg-*` і `--client-inset-*` дає середовище
 *     (Telegram і нативна оболонка), а не наш файл.
 *  2. **Немає сирого кольору.** `color`, заливки, межі, обведення, `fill` і
 *     `stroke` беруть лише `var(…)`; літерали живуть у палітрі (`tokens.css`,
 *     `themes.css`, `games.css`). Дозволені винятки перелічені з причиною:
 *     тон розділу (палітра секцій у `platform.css`) і корпус телефона в прев'ю
 *     сценарію — це не поверхні продукту.
 *
 * @module packages/shared/src/styles/standard.test
 */

/// <reference types="node" />

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPO_ROOT = fileURLToPath(new URL("../../../../", import.meta.url));

/** Оболонки й спільні стилі: те, що справді їде на екран. */
const DIRS = ["packages/shared/src/styles", "web-platform-dev/src", "web-admin-dev/src"];

const SKIP = /^(?:node_modules|dist|coverage|\.wrangler)$/;

/** Файли-палітри: тут літерал і є значенням теми. */
const PALETTE = /(?:^|\/)(?:tokens|themes|games)\.css$/;

/**
 * Токени, які ставить не CSS, а код або середовище: `chrome-color.ts` кладе
 * фактичний колір шапки клієнта, Telegram — безпечні зони. Шукати їх у
 * `tokens.css` означало б валити законне використання.
 */
const RUNTIME_TOKENS = new Set([
  "--chrome-appbar-bg",
  "--tg-safe-area-inset-top",
  "--tg-safe-area-inset-bottom",
  "--tg-content-safe-area-inset-top",
  "--tg-content-safe-area-inset-bottom",
  "--client-inset-top",
  "--client-inset-bottom",
]);

/** Властивості, які фарбують екран: саме в них літерал — це власний колір. */
const PAINTED =
  /^(?:--[a-z0-9-]+|color|background|background-color|border|border-(?:top|right|bottom|left)|border-color|border-(?:top|right|bottom|left)-color|outline|outline-color|fill|stroke)$/;

const RAW = /#[0-9a-fA-F]{3,8}\b|\brgba?\([^)]*\)|\bhsla?\([^)]*\)/;

/**
 * Літерали, які лишаються навмисно. Кожен — із причиною; без причини правило
 * виглядає надлишковим, і його «оптимізують» назад.
 */
const LITERALS_ALLOWED: { file: string; property: RegExp; value?: RegExp; reason: string }[] = [
  {
    file: "packages/shared/src/styles/platform.css",
    property: /^--chrome-section-bg$/,
    reason: "тон розділу: дванадцять значень на тему, і це і є палітра секцій",
  },
  {
    file: "packages/shared/src/styles/platform.css",
    property: /^--surface$/,
    reason: "поверхня виводиться з тону розділу, а не з палітри теми",
  },
  {
    file: "packages/shared/src/styles/platform.css",
    property: /^--bg-page$/,
    reason: "полотно змішується з тоном розділу, інакше шапка розділу не збігається з екраном",
  },
  {
    file: "packages/shared/src/styles/platform.css",
    property: /^background$/,
    value: /var\(--chrome-section-bg\)/,
    reason: "смуга розділу змішує свій тон із полотном теми — це той самий тон розділу",
  },
  {
    file: "packages/shared/src/styles/admin/scenario-modal.css",
    property: /^border$/,
    value: /#1a1a2e/i,
    reason: "корпус телефона в прев'ю сценарію: це пристрій, а не поверхня продукту",
  },
  {
    file: "packages/shared/src/styles/admin/scenario-modal.css",
    property: /^background$/,
    value: /^#0f0f23$|^#333$/i,
    reason: "корпус телефона й смужка динаміка в прев'ю сценарію",
  },
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(REPO_ROOT, dir))) {
    if (SKIP.test(name)) continue;
    const rel = join(dir, name);
    if (statSync(join(REPO_ROOT, rel)).isDirectory()) {
      walk(rel, out);
      continue;
    }
    out.push(rel);
  }
  return out;
}

const FILES = DIRS.flatMap((dir) => walk(dir));

function read(file: string): string {
  return readFileSync(join(REPO_ROOT, file), "utf8");
}

/** Декларації `ім'я: значення;` з номером рядка; коментарі не рахуються. */
function declarations(file: string): { line: number; property: string; value: string }[] {
  const text = read(file).replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, " "));
  const found: { line: number; property: string; value: string }[] = [];
  for (const match of text.matchAll(/(-{0,2}[a-zA-Z][a-zA-Z0-9-]*)\s*:\s*([^;{}]+);/g)) {
    const line = text.slice(0, match.index).split("\n").length;
    found.push({ line, property: match[1], value: match[2].trim() });
  }
  return found;
}

describe("стандарт стилю: тільки токени теми", () => {
  const css = FILES.filter((file) => file.endsWith(".css"));
  const declared = new Set<string>();
  for (const file of css) {
    for (const { property } of declarations(file)) {
      if (property.startsWith("--")) declared.add(property);
    }
  }
  // Інлайновий стиль компонента теж оголошує токен — це законне джерело.
  for (const file of FILES.filter((file) => /\.(?:tsx?|jsx?)$/.test(file))) {
    for (const match of read(file).matchAll(/["'](--[a-z0-9-]+)["']\s*:/g)) {
      declared.add(match[1]);
    }
  }

  it("жоден var(--…) не веде в порожнечу", () => {
    const missing: string[] = [];
    for (const file of css) {
      const text = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
      for (const match of text.matchAll(/var\(\s*(--[a-z0-9-]+)/g)) {
        const token = match[1];
        if (declared.has(token) || RUNTIME_TOKENS.has(token)) continue;
        const line = text.slice(0, match.index).split("\n").length;
        missing.push(`${relative(REPO_ROOT, join(REPO_ROOT, file))}:${line} — ${token}`);
      }
    }
    expect(
      missing,
      `вигадані токени (фолбек мовчки стане кольором):\n${missing.join("\n")}`,
    ).toEqual([]);
  });

  it("шапка таблиці міряється тим самим тоном, що й намальована", () => {
    // `contrast.test.ts` міряє підпис шапки на `color-mix(--data-1 28%, --text-inverse)`.
    // Якщо рецепт у CSS зміниться, числа почнуть міряти іншу поверхню — валимо.
    const table = read("packages/shared/src/styles/components.css");
    expect(table).toContain(
      "background: color-mix(in srgb, var(--wb-table-hue, var(--data-1)) 28%, var(--text-inverse))",
    );
    expect(table).toContain(
      "--wb-table-lead-bg: color-mix(in srgb, var(--data-1) 12%, var(--text-inverse))",
    );
  });

  it("колір, заливка й межа — тільки var(…), окрім палітри", () => {
    const raw: string[] = [];
    for (const file of css) {
      if (PALETTE.test(file)) continue;
      const rel = relative(REPO_ROOT, join(REPO_ROOT, file));
      for (const { line, property, value } of declarations(file)) {
        if (!PAINTED.test(property) || !RAW.test(value)) continue;
        const allowed = LITERALS_ALLOWED.some(
          (entry) =>
            entry.file === rel &&
            entry.property.test(property) &&
            (!entry.value || entry.value.test(value)),
        );
        if (allowed) continue;
        raw.push(`${rel}:${line} — ${property}: ${value}`);
      }
    }
    expect(raw, `сирий колір поза палітрою:\n${raw.join("\n")}`).toEqual([]);
  });
});
