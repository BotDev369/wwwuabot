#!/usr/bin/env node
/**
 * Гейт теми: **жоден видимий елемент екрана не фарбується кольором поза темою.**
 *
 * Це не перевірка тексту CSS, а справжній рендер: скрипт піднімає прев'ю
 * платформи, відкриває кожен шлях реєстру екранів у трьох темах і збирає всі
 * обчислені кольори — текст, тла, межі, стопи градієнтів, знаки SVG.
 *
 * Колір проходить, якщо він є змінною теми (розв'язаною браузером) або сумішшю
 * двох таких кольорів — так виглядають `color-mix` і напівпрозоре скло.
 * Приватний hex чи випадковий `rgb()` валить прогін.
 *
 * Сесія Telegram для прев'ю не потребує секрета: `/api/*` перехоплює сам
 * аудит, а підпис `initData` перевіряє лише сервер, до якого ми не ходимо.
 * Тому `BOT_TOKEN_DEV` типово будь-який рядок, і крок працює в CI.
 *
 * Запуск:
 *   npm run check:theme                                        # підніме прев'ю
 *   THEME_AUDIT_URL=http://127.0.0.1:5192 npm run check:theme   # готове прев'ю
 *
 * @module scripts/check-theme
 */

import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { chromium } from "@playwright/test";

const ROOT = new URL("../", import.meta.url).pathname;
const PORT = 5197;
const ORIGIN = process.env.THEME_AUDIT_URL?.replace(/\/+$/, "") ?? `http://127.0.0.1:${PORT}`;
const THEMES = ["palianytsia", "light", "dark"];
/** Скільки екранів перевіряти за раз (швидке коло: `THEME_AUDIT_LIMIT=5`). */
const LIMIT = Number(process.env.THEME_AUDIT_LIMIT ?? 0);

// Chromium без root: бібліотеки розпаковані локально, як у `scripts/shots.mjs`.
const libs = `${homedir()}/.local/chrome-libs/usr/lib/x86_64-linux-gnu`;
if (existsSync(libs)) {
  process.env.LD_LIBRARY_PATH = [libs, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
}

const registry = JSON.parse(
  readFileSync(`${ROOT}packages/shared/src/screens/registry.json`, "utf8"),
);
const routes = [...new Set(registry.map((screen) => screen.path))].filter(
  (path) => path && !path.includes(":"),
);
if (LIMIT > 0) routes.length = Math.min(routes.length, LIMIT);

/** Тіло `/api/screens`: реєстр у тому вигляді, у якому його чекає оболонка. */
const screens = registry.map((screen) => ({
  key: screen.key,
  parentKey: screen.parent,
  title: screen.title,
  icon: screen.icon,
  sortOrder: screen.sort,
  inMenu: screen.inMenu,
  texts: {},
}));

/** Колір із `rgb()` / `color(srgb …)`: `{ rgb: [r, g, b], alpha }`. */
function parseColor(value) {
  const rgb = value.match(/^rgba?\(([^)]+)\)$/);
  const srgb = value.match(/^color\(srgb ([^)]+)\)$/);
  if (!rgb && !srgb) return null;

  const parts = (rgb ? rgb[1] : srgb[1])
    .split("/")[0]
    .split(/[,\s]+/)
    .filter(Boolean);
  const rgbChannels = parts
    .slice(0, 3)
    .map((channel) =>
      srgb && !channel.endsWith("%") ? Number(channel) * 255 : Number.parseFloat(channel),
    );
  if (rgbChannels.some(Number.isNaN)) return null;
  // `rgba(a, b, c, d)` тримає прозорість четвертим каналом, `rgb(a b c / d)` — після слеша.
  const slash = rgb ? rgb[1].split("/")[1] : srgb[1].split("/")[1];
  const alpha = rgb && parts.length === 4 ? Number(parts[3]) : Number.parseFloat(slash ?? "1");
  return { rgb: rgbChannels, alpha };
}

const near = (a, b, tolerance = 2) =>
  a.every((channel, index) => Math.abs(channel - b[index]) <= tolerance);

/** Колір — палітра або суміш двох її кольорів (скло, `color-mix`). */
function allowed({ rgb, alpha }, palette) {
  if (alpha === 0) return true;
  if (palette.some((entry) => near(rgb, entry))) return true;
  for (let i = 0; i < palette.length; i += 1) {
    for (let j = i; j < palette.length; j += 1) {
      const a = palette[i];
      const b = palette[j];
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const length = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
      const t =
        length === 0
          ? 0
          : ((rgb[0] - a[0]) * ab[0] + (rgb[1] - a[1]) * ab[1] + (rgb[2] - a[2]) * ab[2]) / length;
      if (t < -0.02 || t > 1.02) continue;
      if (near(rgb, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t], 3)) return true;
    }
  }
  return false;
}

/** Прев'ю: своє підняте (типово) або вже запущене за `THEME_AUDIT_URL`. */
async function preview() {
  if (process.env.THEME_AUDIT_URL) return null;
  const server = spawn("npx", ["vite", "--host", "127.0.0.1", "--port", String(PORT)], {
    cwd: `${ROOT}web-platform-dev`,
    env: {
      ...process.env,
      WEB_PREVIEW_NO_WORKER: "1",
      // Підпис перевіряє тільки справжній API, а він тут перехоплений.
      BOT_TOKEN_DEV: process.env.BOT_TOKEN_DEV ?? "theme-audit",
      PREVIEW_TELEGRAM_ID: process.env.PREVIEW_TELEGRAM_ID ?? "7331",
    },
    stdio: "ignore",
  });
  process.on("exit", () => server.kill());
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      if ((await fetch(`${ORIGIN}/`)).ok) return server;
    } catch {
      /* ще піднімається */
    }
    await sleep(500);
  }
  server.kill();
  throw new Error(`прев'ю не відповіло на ${ORIGIN}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Палітра теми: усі кольорові CSS-змінні, розв'язані браузером. */
const readPalette = () =>
  [...document.styleSheets]
    .flatMap((sheet) => {
      try {
        return [...sheet.cssRules];
      } catch {
        return [];
      }
    })
    .flatMap((rule) => (rule instanceof CSSStyleRule ? [...rule.style] : []))
    .filter((property) => property.startsWith("--"))
    .flatMap((property) => {
      const probe = Object.assign(document.createElement("div"), {
        style: `background: var(${property})`,
      });
      document.body.append(probe);
      const value = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return value === "rgba(0, 0, 0, 0)" ? [] : [value];
    });

/** Усі кольори, якими реально пофарбований видимий екран. */
const readColors = () => {
  const pathOf = (node) => {
    const parts = [];
    for (let current = node; current?.nodeType === 1 && parts.length < 4;) {
      const cls = [...current.classList].slice(0, 2).join(".");
      parts.unshift(`${current.tagName.toLowerCase()}${cls ? `.${cls}` : ""}`);
      current = current.parentElement;
    }
    return parts.join(" > ");
  };
  const svg = "http://www.w3.org/2000/svg";
  const colors = new Map();
  const add = (value, property, node) => {
    if (!colors.has(value)) colors.set(value, { property, selector: pathOf(node) });
  };

  for (const node of document.querySelectorAll("*")) {
    const rect = node.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    const style = getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
      continue;
    }
    const banks = [style.color, style.backgroundColor, style.backgroundImage];
    for (const side of ["Top", "Right", "Bottom", "Left"]) {
      if (Number.parseFloat(style[`border${side}Width`]) > 0)
        banks.push(style[`border${side}Color`]);
    }
    // `fill`/`stroke` мають сенс лише в SVG: у решти це чорне початкове значення.
    if (node.namespaceURI === svg) banks.push(style.fill, style.stroke);
    for (const bank of banks) {
      for (const color of bank.match(/rgba?\([^)]*\)|color\(srgb [^)]*\)/g) ?? []) {
        add(color.trim(), bank === style.backgroundImage ? "gradient" : "color", node);
      }
    }
  }
  return [...colors.entries()];
};

const server = await preview();
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const violations = [];
let audited = 0;

try {
  for (const theme of THEMES) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      locale: "uk-UA",
    });
    await context.addInitScript((name) => localStorage.setItem("wwwuabot-theme", name), theme);
    const page = await context.newPage();
    await page.route("**/*", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (!path.startsWith("/api/")) return route.continue();
      const body =
        path === "/api/screens" ? { ok: true, screens } : { ok: true, texts: {}, items: [] };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    });

    for (const route of routes) {
      await page.goto(`${ORIGIN}${route}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);

      const palette = (await page.evaluate(readPalette))
        .map(parseColor)
        .filter(Boolean)
        .map((color) => color.rgb);
      // Порожня сторінка = не спрацювала сесія прев'ю. Це помилка гейта, а не
      // «нема порушень»: інакше аудит зеленів би на білому екрані.
      if (
        palette.length < 8 ||
        (await page.evaluate(() => document.body.innerText.trim())) === ""
      ) {
        violations.push({
          theme,
          route,
          color: "порожній екран",
          property: "—",
          selector: "сесія прев'ю не піднялась",
        });
        continue;
      }

      audited += 1;
      for (const [color, where] of await page.evaluate(readColors)) {
        const parsed = parseColor(color);
        if (parsed && !allowed(parsed, palette)) {
          violations.push({ theme, route, color, ...where });
        }
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
  server?.kill();
}

if (violations.length > 0) {
  for (const item of violations.slice(0, 25)) {
    console.error(
      `✗ ${item.theme} ${item.route} — ${item.property}: ${item.color} (${item.selector})`,
    );
  }
  console.error(
    `\n✗ Поза темою: ${violations.length} кольорів на ${audited} екранах. ` +
      "Колір мусить бути з теми або сумішшю її кольорів.",
  );
  process.exit(1);
}

console.log(`✓ Кольори тільки з теми: ${audited} екранів × ${THEMES.length} теми.`);
