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
