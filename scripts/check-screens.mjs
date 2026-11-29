#!/usr/bin/env node
/**
 * Гейт карти проєкту: **один** список місць мусить бути несуперечливим і
 * покривати код.
 *
 * Перевіряє те, що інакше ламається мовчки: дубль ключа чи адреси, батька, якого
 * немає, цикл у крохах, меню з екрана без адреси, розбіжність згенерованої
 * міграції з `registry.json`, а головне — **дрейф**: маршрут адмінки, команда
 * бота чи вид віджета, яких у карті немає, і навпаки.
 *
 * Карта `key → компонент` живе в коді (React-компонент не буває даними), і її
 * повноту перевіряє тест `web-platform-dev/src/app/screen-routes.test.tsx`.
 *
 * @module scripts/check-screens
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderMigration, migrationFile } from "./build-screens.mjs";

const ROOT = process.cwd();
const REGISTRY = join(ROOT, "packages/shared/src/screens/registry.json");
const ADMIN_ROUTER = join(ROOT, "web-admin-dev/src/app/router.tsx");
const BOT_ROUTER = join(ROOT, "bot-dev/src/core/router/bot-router.ts");
const BOT_VIEWS = join(ROOT, "bot-dev/src/shared/config/app-views.ts");
const KEY = /^[a-z][a-z0-9]*(?:\.[a-z0-9]+)*$/;
const PATH = /^\/[A-Za-z0-9:/*-]*$/;
const SURFACES = new Set(["platform", "bot", "admin"]);

const screens = JSON.parse(readFileSync(REGISTRY, "utf8"));
const errors = [];

/** Коментарі — не код: `/start` у поясненні не робить команду існуючою. */
const withoutComments = (text) =>
  text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^[ \t]*\/\/.*$/gm, "");

/** Один прохід: форма, унікальність, батько, цикл. */
const byKey = new Map();
for (const screen of screens) {
  if (!KEY.test(screen.key)) errors.push(`ключ «${screen.key}» не за граматикою`);
  if (byKey.has(screen.key)) errors.push(`ключ «${screen.key}» повторюється`);
  byKey.set(screen.key, screen);
  if (!SURFACES.has(screen.surface)) errors.push(`«${screen.key}»: невідома поверхня`);
  if (typeof screen.title !== "string" || screen.title.trim() === "")
    errors.push(`«${screen.key}» без назви`);
  if (!Number.isInteger(screen.sort)) errors.push(`«${screen.key}»: sort не число`);
  if (typeof screen.inMenu !== "boolean") errors.push(`«${screen.key}»: inMenu не boolean`);
  if (screen.icon !== null && typeof screen.icon !== "string")
    errors.push(`«${screen.key}»: icon не рядок`);

  if (screen.surface === "platform") {
    if (screen.path !== null && !PATH.test(screen.path))
      errors.push(`«${screen.key}»: адреса «${screen.path}» не за граматикою`);
    if (screen.inMenu && screen.path === null)
      errors.push(`«${screen.key}»: пункт меню без адреси`);
    if (screen.inMenu && !screen.icon) errors.push(`«${screen.key}»: пункт меню без знака (icon)`);
  } else {
    if (screen.path !== null) errors.push(`«${screen.key}»: адреса лише для платформи`);
    if (screen.route !== null && screen.route !== undefined) {
      if (screen.surface !== "admin") errors.push(`«${screen.key}»: route лише для адмінки`);
      else if (!PATH.test(screen.route))
        errors.push(`«${screen.key}»: маршрут «${screen.route}» не за граматикою`);
    }
    if (screen.surface === "admin" && typeof screen.route !== "string")
      errors.push(`«${screen.key}»: екран адмінки без route`);
  }

  if (screen.parent !== null && !byKey.has(screen.parent))
    errors.push(`«${screen.key}»: батька «${screen.parent}» немає`);
  let cursor = screen;
  const seen = new Set();
  while (cursor.parent) {
    if (seen.has(cursor.key)) {
      errors.push(`цикл у крохах: «${screen.key}»`);
      break;
    }
    seen.add(cursor.key);
    cursor = byKey.get(cursor.parent);
    if (!cursor) break;
  }
}

const platform = screens.filter((screen) => screen.surface === "platform");
const paths = new Map();
for (const screen of platform) {
  if (screen.path === null) continue;
  const twin = paths.get(screen.path);
  if (twin) errors.push(`адреса «${screen.path}» у «${twin}» і «${screen.key}»`);
  paths.set(screen.path, screen.key);
}

// ── Адмінка: кожен маршрут router.tsx мусить бути місцем у карті ────────────

const adminScreens = screens.filter((screen) => screen.surface === "admin");
const adminRoutes = new Map();
for (const screen of adminScreens) {
  if (typeof screen.route !== "string") continue;
  const twin = adminRoutes.get(screen.route);
  if (twin) errors.push(`маршрут «${screen.route}» у «${twin}» і «${screen.key}»`);
  adminRoutes.set(screen.route, screen.key);
}

const routerText = withoutComments(readFileSync(ADMIN_ROUTER, "utf8"));
const codeRoutes = new Set();
for (const match of routerText.matchAll(/\{\s*(?:index:\s*true|path:\s*"([^"]+)")/g)) {
  codeRoutes.add(`/${(match[1] ?? "").replace(/\/+$/, "")}`);
}
for (const route of codeRoutes) {
  if (!adminRoutes.has(route)) errors.push(`маршрут адмінки «${route}» не оголошений у карті`);
}
for (const route of adminRoutes.keys()) {
  if (!codeRoutes.has(route))
    errors.push(`карта обіцяє маршрут «${route}», якого немає в router.tsx`);
}

// ── Бот: команди й види віджета мусять мати місце ──────────────────────────

const botScreens = screens.filter((screen) => screen.surface === "bot");
const botCommands = new Set();
const botCallbacks = new Set();
const botViews = new Set();

for (const screen of botScreens) {
  const matcher = screen.bot;
  const usable =
    matcher &&
    ((matcher.commands?.length ?? 0) > 0 ||
      (matcher.callbacks?.length ?? 0) > 0 ||
      (matcher.views?.length ?? 0) > 0 ||
      matcher.inline === true ||
      matcher.dynamic === "scenario");
  if (!usable) errors.push(`«${screen.key}»: місце бота без жодної ознаки`);

  for (const command of matcher?.commands ?? []) {
    if (!command.startsWith("/")) errors.push(`«${screen.key}»: команда «${command}» без «/»`);
    botCommands.add(command);
  }
  for (const prefix of matcher?.callbacks ?? []) botCallbacks.add(prefix);
  for (const view of matcher?.views ?? []) botViews.add(view);
}

const codeCommands = new Set(
  [
    ...withoutComments(readFileSync(BOT_ROUTER, "utf8")).matchAll(/"(\/[a-z][a-z0-9-]*)(?:[" ])/g),
  ].map((match) => match[1]),
);
for (const command of codeCommands) {
  if (!botCommands.has(command)) errors.push(`команда бота «${command}» не оголошена в карті`);
}
for (const command of botCommands) {
  if (!codeCommands.has(command))
    errors.push(`карта обіцяє команду «${command}», якої немає в боті`);
}

const viewsBlock = /APP_VIEWS\s*=\s*\[([^\]]+)\]/.exec(readFileSync(BOT_VIEWS, "utf8"))?.[1] ?? "";
const codeViews = new Set([...viewsBlock.matchAll(/"([a-z]+)"/g)].map((match) => match[1]));
for (const view of codeViews) {
  if (!botViews.has(view)) errors.push(`вид віджета «${view}» не оголошений у карті`);
}
for (const view of botViews) {
  if (!codeViews.has(view)) errors.push(`карта обіцяє вид «${view}», якого немає в боті`);
}

if (botCallbacks.size === 0) errors.push("у карті немає жодного callback-префікса бота");

const file = migrationFile();
if (!file) errors.push("немає scripts/migrations/*-screens-registry.sql");
else if (readFileSync(file, "utf8") !== renderMigration())
  errors.push(`${file} розійшовся з registry.json — запусти npm run doc:screens`);

if (errors.length) {
  console.error("✗ Карта проєкту:");
  for (const error of errors) console.error(`  • ${error}`);
  process.exit(1);
}

console.log(
  `✓ Карта: ${screens.length} місць (${platform.length} платформа, ${adminScreens.length} адмінка, ${botScreens.length} бот), ` +
    `${paths.size} адрес, ${adminRoutes.size} маршрутів, ${botCommands.size} команд — без розбіжностей`,
);
