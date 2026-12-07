/**
 * Головна вимога єдиного стилю: **шапка клієнта, наш хедер, системна смуга
 * Android і полотно кожного екрана — один колір теми.**
 *
 * Сторож стоїть тому, що порушення виглядає «покращенням»: додати екранові
 * власний тон, градієнт чи білу смугу — один рядок CSS. Після цього трекери,
 * спільноти й будь-яка інша сторінка читаються як інший продукт, і побачити це
 * можна лише на телефоні.
 *
 * @module packages/shared/src/styles/unified-chrome.test
 */

/// <reference types="node" />

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPO_ROOT = fileURLToPath(new URL("../../../../", import.meta.url));

function read(file: string): string {
  return readFileSync(join(REPO_ROOT, file), "utf8");
}

interface Rule {
  selector: string;
  body: string;
}

function rulesOf(file: string): Rule[] {
  const css = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.replace(/\s+/g, " ").trim(),
    body,
  }));
}

/** Усі CSS продукту: спільні стилі й обидві оболонки. */
const STYLE_FILES = [
  "packages/shared/src/styles/tokens.css",
  "packages/shared/src/styles/themes.css",
  "packages/shared/src/styles/reset.css",
  "packages/shared/src/styles/app-chrome.css",
  "packages/shared/src/styles/platform.css",
  "packages/shared/src/styles/showcase.css",
  "packages/shared/src/styles/contextbar.css",
];

const CSS = STYLE_FILES.map((file) => read(file)).join("\n");

/** Селектори, які малюють хром і полотно, а не вміст. */
const CHROME_SELECTORS = [
  ".wb-appbar",
  ".wb-app-header",
  ".wb-screen",
  ".wb-screen-head",
  ".wb-disc-top",
  ".wb-disc-bar",
];

describe("один колір хрома й полотна на весь продукт", () => {
  it("окремих тонів шапки чи героя немає — ні змінних, ні правил", () => {
    // `--chrome-section-bg` фарбував шапку тоном розділу, `--chrome-hero-*` —
    // смуги головної. Обидва повертають «кожен екран як попало».
    expect(CSS).not.toMatch(/--chrome-section-bg/);
    expect(CSS).not.toMatch(/--chrome-hero-/);
  });

  it("колір хедера й футера задають лише токени та теми", () => {
    for (const file of STYLE_FILES) {
      const css = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
      if (file.endsWith("tokens.css") || file.endsWith("themes.css")) continue;
      expect(css, file).not.toMatch(/--chrome-(?:header|bottom)-bg\s*:/);
    }
  });

  it("хедер платформи й адмінки — рівно колір шапки клієнта", () => {
    for (const selector of [".wb-appbar", ".wb-app-header"]) {
      const rules = STYLE_FILES.flatMap((file) => rulesOf(file)).filter((entry) =>
        entry.selector
          .split(",")
          .map((part) => part.trim())
          .includes(selector),
      );
      expect(rules.length, selector).toBeGreaterThan(0);
      const painted = rules.filter((entry) => /background(?:-color)?\s*:/.test(entry.body));
      expect(painted.length, `${selector}: тло мусить бути задане`).toBeGreaterThan(0);
      for (const entry of painted) {
        expect(entry.body, selector).toContain("background: var(--chrome-header-bg)");
      }
    }
  });

  it("хром не малює власних градієнтів, фото чи літералів", () => {
    for (const file of STYLE_FILES) {
      for (const entry of rulesOf(file)) {
        if (!CHROME_SELECTORS.includes(entry.selector)) continue;
        // Верхівка екрана прозора, полотно — токен теми; жодних градієнтів,
        // фото й hex-літералів у самому хромі.
        expect(entry.body, `${file} ${entry.selector}`).not.toMatch(
          /gradient|url\(|#[0-9a-f]{3,8}\b/i,
        );
      }
    }
  });

  it("полотно екрана не фарбується поверхнею розділу", () => {
    const platform = rulesOf("packages/shared/src/styles/platform.css");
    const screen = platform.filter((entry) => entry.selector === ".wb-screen").at(-1);
    expect(screen?.body ?? "").not.toMatch(/background(?:-image)?\s*:/);
    const head = platform.filter((entry) => entry.selector === ".wb-screen-head").at(-1);
    expect(head?.body ?? "").toContain("background: transparent");
  });

  it("каркас не ставить екранові власного кольору хрома", () => {
    const shell = read("web-platform-dev/src/layout/PlatformShell.tsx");
    expect(shell).not.toMatch(/--chrome-/);
    expect(shell).not.toMatch(/setProperty\(\s*["']--(?:head-hue|bg-page|surface)/);
  });
});

/**
 * Похідні токени (`--glass-fill`, `--row-bg`, `--row-title-color`,
 * `--focus-ring-color`) оголошені в `tokens.css` через `var(--surface)` /
 * `var(--field-bg)` / `var(--accent)`. `var()` підставляється на тому елементі,
 * де токен оголошено, тобто на `:root` зі світлою поверхнею, і в спадок іде вже
 * світле значення. Через це кнопки меню, гамбургер і рядки ставали білими
 * плашками на скоринці. Тема мусить переоголосити їх на своїй поверхні.
 */
describe("похідні токени беруть поверхню своєї теми", () => {
  const themes = [
    ...read("packages/shared/src/styles/themes.css").matchAll(
      /\[data-theme="([a-z]+)"\]\s*\{([\s\S]*?)\n\}/g,
    ),
  ].map(([, id, body]) => ({ id, body }));

  it("тема переоголошує скло, рядок і фокус — інакше вони світлі", () => {
    expect(themes.map((theme) => theme.id)).toEqual(["dark", "palianytsia"]);
    for (const theme of themes) {
      for (const token of [
        "glass-fill",
        "glass-fill-strong",
        "row-bg",
        "row-title-color",
        "focus-ring-color",
      ]) {
        expect(theme.body, `${theme.id}: --${token} мусить бути в темі`).toMatch(
          new RegExp(`--${token}:`),
        );
      }
    }
  });

  it("знаки дій — золото теми, а не ще один текст", () => {
    const withAccent = [
      ["packages/shared/src/styles/app-chrome.css", ".wb-menubtn"],
      ["packages/shared/src/styles/platform.css", ".wb-platform-sidebar .wb-showcase-row-icon"],
    ] as const;
    for (const [file, selector] of withAccent) {
      const rule = rulesOf(file)
        .filter((entry) => entry.selector === selector)
        .at(-1);
      expect(rule?.body ?? "", `${file} ${selector}`).toContain("color: var(--accent)");
    }
  });
});

/**
 * Хром — **рівно колір полотна**, і суцільний. Це вимога власника: всі хедери,
 * полотна й футери (включно з низом Android) одного кольору з фоном сторінки.
 *
 * Сторож стоїть тому, що порушення виглядає як «трохи глибша смуга»: 9%
 * прозорості або `color-mix` із текстом дають інший тон, щойно під смугою
 * проїжджає вміст. Побачити це можна лише на телефоні.
 */
describe("хром — суцільний колір полотна в кожній темі", () => {
  /** Плоский hex токена з блоку теми; `undefined`, якщо його там немає. */
  function hex(body: string, name: string): string | undefined {
    return body.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})\\s*;`, "i"))?.[1].toLowerCase();
  }

  const tokens = read("packages/shared/src/styles/tokens.css");
  const light = tokens.match(/:root,\s*\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
  const themes = [
    ...read("packages/shared/src/styles/themes.css").matchAll(
      /\[data-theme="([a-z]+)"\]\s*\{([\s\S]*?)\n\}/g,
    ),
  ].map(([, id, body]) => ({ id, body }));
  const all = [{ id: "light", body: light }, ...themes];

  it("шапка, низ Android і полотно — те саме значення в усіх темах", () => {
    expect(all.map((theme) => theme.id)).toEqual(["light", "dark", "palianytsia"]);
    for (const theme of all) {
      const page = hex(theme.body, "bg-page");
      expect(page, `${theme.id}: --bg-page мусить бути плоским hex`).toBeDefined();
      expect(hex(theme.body, "chrome-header-bg"), `${theme.id}: шапка`).toBe(page);
      expect(hex(theme.body, "chrome-bottom-bg"), `${theme.id}: низ`).toBe(page);
    }
  });

  it("смуги хрому не мають прозорості, розмиття й мішанини з текстом", () => {
    const bands = [
      "packages/shared/src/styles/app-chrome.css",
      "packages/shared/src/styles/subbar.css",
      "packages/shared/src/styles/contextbar.css",
      "packages/shared/src/styles/shop-storefront.css",
      "packages/shared/src/styles/platform.css",
    ];
    const selectors = [
      ".wb-app-header",
      ".wb-topbar",
      ".wb-tabbar",
      ".wb-subbar",
      ".wb-contextbar",
      ".shop-store-bar",
      ".wb-disc-top",
      ".wb-disc-bar",
    ];
    for (const selector of selectors) {
      const rules = bands.flatMap((file) =>
        rulesOf(file)
          .filter((entry) =>
            entry.selector
              .split(",")
              .map((part) => part.trim())
              .includes(selector),
          )
          .map((entry) => ({ file, ...entry })),
      );
      expect(rules.length, `${selector}: правило мусить існувати`).toBeGreaterThan(0);
      for (const entry of rules) {
        expect(entry.body, `${entry.file} ${selector}`).not.toMatch(/color-mix|transparent/);
        for (const declaration of entry.body.match(/(?:-webkit-)?backdrop-filter:[^;]+/g) ?? []) {
          expect(declaration.trim().replace("-webkit-", ""), `${entry.file} ${selector}`).toBe(
            "backdrop-filter: none",
          );
        }
      }
    }
  });
});
