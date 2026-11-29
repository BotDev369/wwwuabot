#!/usr/bin/env node
/**
 * Гейт реєстру фіч: одна фіча на розділ платформи, без дрейфу й суперечок.
 *
 * Перевіряє: ключі фіч — рівно корені `registry.json` (крім `entry`); префікси
 * API унікальні, з `/api/` і без вкладеності один в один; місця бота існують
 * у карті й належать одній фічі. Правила — `docs/FEATURES.md`.
 * @module scripts/check-features
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const SCREENS = join(ROOT, "packages/shared/src/screens/registry.json");
const FEATURES = join(ROOT, "packages/shared/src/features/features.json");
const KEY = /^[a-z][a-z0-9]*(?:\.[a-z0-9]+)*$/;

const screens = JSON.parse(readFileSync(SCREENS, "utf8"));
const features = JSON.parse(readFileSync(FEATURES, "utf8"));
const errors = [];

const platformRoots = screens
  .filter((screen) => screen.surface === "platform" && screen.parent === null)
  .map((screen) => screen.key)
  .filter((key) => key !== "entry");
const botScreens = new Set(
  screens.filter((screen) => screen.surface === "bot").map((screen) => screen.key),
);

const keys = new Set();
const prefixes = new Map();
const botOwners = new Map();

for (const feature of features) {
  const key = feature.key;
  if (!KEY.test(key)) errors.push(`ключ фічі «${key}» не за граматикою`);
  if (keys.has(key)) errors.push(`фіча «${key}» повторюється`);
  keys.add(key);

  for (const prefix of feature.api ?? []) {
    if (!prefix.startsWith("/api/") || prefix.endsWith("/")) {
      errors.push(`«${key}»: префікс «${prefix}» мусить бути /api/… без слеша в кінці`);
    }
    const twin = prefixes.get(prefix);
    if (twin) errors.push(`префікс «${prefix}» у «${twin}» і «${key}»`);
    prefixes.set(prefix, key);
  }

  for (const place of feature.bot ?? []) {
    if (!botScreens.has(place)) errors.push(`«${key}»: місця бота «${place}» немає в карті`);
    const twin = botOwners.get(place);
    if (twin) errors.push(`місце бота «${place}» у «${twin}» і «${key}»`);
    botOwners.set(place, key);
  }
}

for (const root of platformRoots) {
  if (!keys.has(root)) errors.push(`розділ «${root}» не має фічі — його неможливо вимкнути`);
}
for (const key of keys) {
  if (!platformRoots.includes(key)) errors.push(`фіча «${key}» не є розділом платформи`);
}

for (const [prefix, owner] of prefixes) {
  for (const [other, otherOwner] of prefixes) {
    if (owner === otherOwner || prefix === other) continue;
    if (other.startsWith(`${prefix}/`)) {
      errors.push(`префікс «${other}» («${otherOwner}») вкладений у «${prefix}» («${owner}»)`);
    }
  }
}

if (errors.length) {
  console.error("✗ Реєстр фіч:");
  for (const error of errors) console.error(`  • ${error}`);
  process.exit(1);
}

console.log(
  `✓ Фічі: ${features.length} розділів, ${prefixes.size} префіксів API, ` +
    `${botOwners.size} місць бота — кожен екран має власника`,
);
