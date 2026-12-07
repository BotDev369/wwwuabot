/**
 * Кегль, вага й кути — лише зі шкали токенів, а не власним числом екрана.
 *
 * Поки в CSS жили `font-size: 9px`, `10px`, `12.5px`, `15px` і `border-radius:
 * 6px`, той самий підпис і та сама картка на двох екранах були різними. Сторож:
 * `font-size`, `font-weight` і `border-radius` поза `tokens.css` беруть `var(--…)`.
 *
 * **Чому формула теж перевіряється.** Перша версія цього сторожа пропускала
 * будь-який `clamp(…)`/`max(…)` — і саме туди переїхали власні кеглі: 26–32px
 * на екрані, 36–76px на обкладинці. Тепер текуча формула проходить, лише якщо
 * **кожна довжина** в ній — токен; сирі `px`/`rem` у `clamp()` — падіння.
 * Виняток — три оголошення в `FLUID_ALLOWED`, кожне з причиною.
 *
 * @module packages/shared/src/styles/type-scale.test
 */

/// <reference types="node" />

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPO_ROOT = fileURLToPath(new URL("../../../../", import.meta.url));

const SHEETS = [
  ...readdirSync(new URL(".", import.meta.url))
    .filter((name) => name.endsWith(".css"))
    .map((name) => `packages/shared/src/styles/${name}`),
  ...readdirSync(new URL("./admin/", import.meta.url))
    .filter((name) => name.endsWith(".css"))
    .map((name) => `packages/shared/src/styles/admin/${name}`),
];

/** Власники значень: шкала оголошена там, і тільки там їй місце. */
const OWNERS = ["packages/shared/src/styles/tokens.css", "packages/shared/src/styles/themes.css"];

/** Дескриптор `@font-face` — не правило вигляду: там вага описує файл шрифту. */
const FONT_DESCRIPTORS = "packages/shared/src/styles/font-faces.css";

/**
 * Три оголошення, які токенами не виражаються, — з причиною.
 *
 * Шкала кеглів тут не працює: це або підлога поля (нижче 16px iOS масштабує
 * сторінку на фокусі), або декоративна графіка, де кегль росте від вікна.
 */
const FLUID_ALLOWED = new Map<string, string>([
  ["max(16px, 1em)", "поле вводу: не менше 16px, інакше iOS збільшує сторінку на фокусі"],
  ["max(16px, var(--text-md))", "те саме поле, але мірка тіла задана токеном"],
  ["clamp(180px, 26vw, 360px)", "декоративний гліф обкладинки (opacity 0.04) — не текст"],
  ["clamp(36px, 7vw, 76px)", "назва обкладинки-постера: кегль росте від екрана"],
]);

function read(file: string): string {
  return readFileSync(join(REPO_ROOT, file), "utf8");
}

/**
 * Усі токени, оголошені спільними стилями.
 *
 * `var(--text-lg)` із друкарською помилкою нічим не ламає збірку — він просто
 * нічого не робить. Тому токен шкали мусить бути **оголошений**, а не лише
 * названий у правилі.
 */
const DECLARED = new Set(
  SHEETS.flatMap((file) => [...read(file).matchAll(/(--[a-z0-9-]+)\s*:/gi)].map((m) => m[1])),
);

/** Кегль: токен, 0, inherit або формула, у якій усі довжини — токени. */
function allowedFontSize(value: string): boolean {
  const v = value.trim();
  const token = /^var\((--[a-z0-9-]+)\)$/i.exec(v);
  if (token) return DECLARED.has(token[1]);
  if (v === "0" || v === "inherit") return true;
  if (FLUID_ALLOWED.has(v)) return true;
  if (!/^(?:clamp|min|max)\(/i.test(v)) return false;
  // 7vw і 1.05 — не кеглі: їх залишаємо, а сирі px/rem/em — ні.
  const withoutTokens = v.replace(/var\(--[a-z0-9-]+\)/gi, "");
  return !/\d*\.?\d+\s*(?:px|rem|em)\b/i.test(withoutTokens);
}

/**
 * Вага: крок `--weight-*` або роль (`--heading-card-weight`, `--cap-weight`),
 * і токен мусить бути оголошений.
 */
function allowedFontWeight(value: string): boolean {
  const token = /^var\((--[a-z0-9-]+)\)$/i.exec(value.trim());
  if (!token) return false;
  const name = token[1];
  return DECLARED.has(name) && (name.startsWith("--weight-") || name.endsWith("-weight"));
}

/** Джерела, де розмір можна поставити інлайном — повз будь-який CSS. */
const SOURCE_DIRS = [
  "packages/shared/src",
  "packages/ui/src",
  "web-platform-dev/src",
  "web-admin-dev/src",
];

function walkSources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(REPO_ROOT, dir), { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...walkSources(path));
    else if (/\.(?:ts|tsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) out.push(path);
  }
  return out;
}

describe("шкала кеглів", () => {
  it("кожен `font-size` бере токен — сирих чисел у стилях немає", () => {
    const offenders: string[] = [];
    for (const file of SHEETS) {
      if (OWNERS.includes(file)) continue;
      for (const match of read(file).matchAll(/font-size:\s*([^;]+);/g)) {
        if (allowedFontSize(match[1])) continue;
        offenders.push(`${file}: font-size: ${match[1].trim()}`);
      }
    }
    expect(offenders, "кегль — зі шкали `--text-*`, а не власне число").toEqual([]);
  });

  it("кожна `font-weight` бере крок `--weight-*` або рольову вагу", () => {
    const offenders: string[] = [];
    for (const file of SHEETS) {
      if (OWNERS.includes(file) || file === FONT_DESCRIPTORS) continue;
      for (const match of read(file).matchAll(/font-weight:\s*([^;]+);/g)) {
        if (allowedFontWeight(match[1])) continue;
        offenders.push(`${file}: font-weight: ${match[1].trim()}`);
      }
    }
    expect(offenders, "вага — крок `--weight-*` (400/500/600/700/800/900)").toEqual([]);
  });

  it("інлайн `fontSize` теж не ставить сире число", () => {
    const offenders: string[] = [];
    for (const dir of SOURCE_DIRS) {
      for (const file of walkSources(dir)) {
        read(file)
          .split("\n")
          .forEach((line, index) => {
            if (/fontSize:\s*[0-9]/.test(line)) offenders.push(`${file}:${index + 1}`);
          });
      }
    }
    expect(offenders, 'інлайн-кегль — теж токен: `fontSize: "var(--text-sm)"`').toEqual([]);
  });

  it("шкала оголошена повністю й один раз", () => {
    const tokens = read(OWNERS[0]);
    for (const step of ["xs", "sm", "base", "md", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl"]) {
      expect(tokens.match(new RegExp(`--text-${step}:`, "g"))?.length, step).toBe(1);
    }
  });

  it("кути — теж кроки шкали, а не власне число", () => {
    const allowed = /border-radius:\s*(?:var\(--|0;|0\s|50%;|100%;|inherit)/;
    const offenders: string[] = [];
    for (const file of SHEETS) {
      if (OWNERS.includes(file)) continue;
      for (const match of read(file).matchAll(/border-radius:\s*[^;]+;/g)) {
        if (allowed.test(match[0])) continue;
        offenders.push(`${file}: ${match[0]}`);
      }
    }
    expect(offenders, "кут — зі шкали `--radius-*`").toEqual([]);
  });

  it("меню: підпис пункту — тіло екрана, а не окремий заголовковий кегль", () => {
    const platform = read("packages/shared/src/styles/platform.css");
    // 18px / 600 на дванадцяти рядках глушили сам екран; мірка одна — 16/500.
    expect(platform).toMatch(
      /\.wb-platform-sidebar \.wb-showcase-row-label \{[^}]*font-size: var\(--skool-body-size\);[^}]*font-weight: var\(--weight-medium\);/,
    );
  });

  it("вибір теми — не дрібніший за пункт, з-під якого випав", () => {
    const blocks = read("packages/shared/src/styles/blocks.css");
    expect(blocks).toMatch(
      /\.wb-theme-item \{[^}]*min-height: 44px;[^}]*font-size: var\(--text-md\);[^}]*font-weight: var\(--weight-medium\);/,
    );
  });

  it("фокус і рух — наскрізні, а не в окремому екрані", () => {
    const reset = read("packages/shared/src/styles/reset.css");
    expect(reset).toContain("button:focus-visible");
    expect(reset).toContain("outline: var(--focus-ring-width) solid var(--focus-ring-color)");
    expect(reset).toContain("@media (prefers-reduced-motion: reduce)");
    // Токени самого кільця — у `tokens.css`: інакше два екрани дали б два кольори.
    expect(read(OWNERS[0])).toContain("--focus-ring-color: var(--accent)");
  });
});
