#!/usr/bin/env node
/**
 * Доказ `/api/screens` на проді: справжній 200 із `communities` у дереві.
 * Потрібен один секрет — `BOT_TOKEN` бота прода; `--user` не секрет, але й
 * не типове значення: telegram-id у репозиторії не тримаємо, його дає
 * `--user=` або `ADMIN_TELEGRAM_ID` (`docs/ENTRY_MODES.md`, `docs/TEST_ACCOUNTS.md`).
 * @module scripts/check-prod-screens
 */

import { createHmac } from "node:crypto";

const PLATFORM = "https://web-platform-dev.diskomate.workers.dev";
const USER_KEY = "main";

const args = process.argv.slice(2);
const urlArg = args.find((a) => a.startsWith("--url="))?.slice(6);
const userArg = args.find((a) => a.startsWith("--user="))?.slice(7);
const origin = (urlArg ?? PLATFORM).replace(/\/+$/, "");
const userId = Number(userArg ?? process.env.ADMIN_TELEGRAM_ID ?? NaN);

const token = process.env.BOT_TOKEN?.trim() ?? "";

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

if (!token) {
  fail(
    "немає BOT_TOKEN — це єдиний секрет, потрібен токен бота прода " +
      "(Cloudflare → api-dev → Settings → Variables and Secrets → BOT_TOKEN).\n" +
      "  Запуск: BOT_TOKEN=… npm run check:prod-screens",
  );
}
if (!Number.isInteger(userId) || userId <= 0) {
  fail(
    `немає telegram-id: дай --user=<id> або ADMIN_TELEGRAM_ID (у репозиторії його не тримаємо).`,
  );
}

/** `initData` так, як його підписує Telegram: HMAC(HMAC("WebAppData", token), check). */
function signInitData(botToken, id) {
  const params = {
    query_id: `AAA${id}`,
    user: JSON.stringify({ id, first_name: "ProdCheck", language_code: "uk" }),
    chat_type: "private",
    auth_date: String(Math.floor(Date.now() / 1000)),
  };
  const checkString = Object.entries(params)
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = createHmac("sha256", secret).update(checkString).digest("hex");
  return new URLSearchParams({ ...params, hash }).toString();
}

const endpoint = `${origin}/api/screens`;
const response = await fetch(endpoint, {
  headers: {
    "X-Telegram-Init-Data": signInitData(token, userId),
    "X-Tenant-Key": USER_KEY,
    Accept: "application/json",
  },
});

const cache = response.headers.get("cache-control") ?? "";
const body = await response.json().catch(() => null);
const community = body?.screens?.find?.((row) => row.key === "communities");
const problems = [];

if (response.status !== 200) {
  const hint =
    response.status === 401
      ? " — BOT_TOKEN не той, що в проді (підпис не пройшов), або токен іншого бота"
      : response.status === 403
        ? " — цей telegram-id не має допуску в продукт: передай --user=<id власника>"
        : "";
  problems.push(`GET ${endpoint} → ${response.status}${hint}`);
  const error = body?.error;
  if (typeof error === "string") problems.push(`відповідь: ${error}`);
}
if (!cache.includes("no-store"))
  problems.push(`Cache-Control «${cache || "немає"}», а має забороняти кеш`);
if (!Array.isArray(body?.screens)) problems.push("у відповіді немає списку screens");
else if (!community) problems.push("у дереві немає екрана communities");
else if (community.inMenu !== true) problems.push("communities є, але не в меню (inMenu)");

console.log(`GET ${endpoint}`);
console.log(`  → ${response.status} · Cache-Control: ${cache || "немає"}`);
if (community) console.log(`  communities: ${JSON.stringify(community)}`);

if (problems.length > 0) {
  for (const problem of problems) console.error(`✗ ${problem}`);
  fail("доказ не отримано — прод не показав «Спільноти» в дереві меню.");
}

console.log("✓ Прод віддає communities з inMenu: true у /api/screens (in_menu = 1 у базі).");
