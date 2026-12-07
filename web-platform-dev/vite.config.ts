import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import path from "path";

import { localApiBridge } from "./dev/local-api.ts";
import { telegramPreviewSession } from "./dev/telegram-session.ts";
import { entryGatePlugin } from "@wwwuabot/shared/security/entry-gate-vite";

import { execSync } from "child_process";

/**
 * Мітка збірки: короткий git-хеш плюс час. Хеш дає відповідь «це той самий
 * білд?» (його видно і в HTML, і в `data-build` на `<html>`), час — щоб
 * `reloadOnNewBuild` бачив нову збірку навіть при тому самому коміті (дев-деплой).
 */
function buildStamp(): string {
  const sha = process.env.GITHUB_SHA ?? "";
  let head = sha.slice(0, 7);
  if (!head) {
    try {
      head = execSync("git rev-parse --short=7 HEAD", { encoding: "utf8" }).trim();
    } catch {
      head = "local";
    }
  }
  return `${head}-${Date.now().toString(36).slice(-4)}`;
}

/** Post-process HTML to remove crossorigin and add build hash for cache busting. */
function fixHtml() {
  const buildHash = buildStamp();
  return {
    name: "fix-html",
    enforce: "post",
    transformIndexHtml(html: string) {
      return html
        .replace(/\s+crossorigin/g, "")
        .replace(/<html lang="uk">/, `<html lang="uk" data-build="${buildHash}">`)
        .replace(
          /<title>([^<]*)<\/title>/,
          `<title>$1</title><meta name="x-build" content="${buildHash}">`,
        );
    },
  };
}

/**
 * Тільки для **візуальної перевірки**: `WEB_PREVIEW_NO_WORKER=1` лишає Vite без
 * плагіна Cloudflare. Інакше `run_worker_first` у `wrangler.toml` віддає кожен
 * шлях воркеру, і модулі `/src/*` приходять як `index.html` — сторінка не
 * монтується. У збірку й деплой цей ключ не входить.
 */
const NO_WORKER = process.env.WEB_PREVIEW_NO_WORKER === "1";

/** Корінь репозиторію: там лежить `.env.local` — єдине місце для ключів. */
const REPO_ROOT = path.resolve(__dirname, "..");

/**
 * Локальний запуск — **без прапорців у командному рядку**. Токен дев-бота й
 * telegram-id прев'ю беруться з кореневого `.env.local` (`.gitignore`), тому
 * в терміналі немає ні секретів, ні id. Явна змінна оточення сильніша за файл:
 * так можна підмінити акаунт на один прогін, не редагуючи нічого.
 */
export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, REPO_ROOT, "");
  const previewEnv: NodeJS.ProcessEnv = {
    ...process.env,
    BOT_TOKEN_DEV: process.env.BOT_TOKEN_DEV ?? rootEnv.BOT_TOKEN,
    PREVIEW_TELEGRAM_ID: process.env.PREVIEW_TELEGRAM_ID ?? rootEnv.PREVIEW_TELEGRAM_ID,
  };
  // Локально API піднімається окремим `wrangler dev` на 8788. Кероване прев'ю не
  // має права піднімати другий процес, тож там ціль перекривається `API_DEV_URL`
  // (у кореневому `.env.local` — задеплоєний дев-воркер).
  const apiTarget = process.env.API_DEV_URL ?? rootEnv.API_DEV_URL ?? "http://localhost:8788";

  return {
    // `telegramPreviewSession()` стоїть перед плагіном Cloudflare: він реєструє
    // свою адресу сесії (`dev/telegram-session.ts`) раніше, ніж той віддав би
    // цей шлях воркеру.
    plugins: [
      // Гейт стоїть першим: його стилі мають потрапити в голову до першого кадру.
      entryGatePlugin({ preview: true }),
      telegramPreviewSession(previewEnv),
      localApiBridge(apiTarget),
      ...(NO_WORKER ? [] : [cloudflare()]),
      react(),
      tailwindcss(),
      fixHtml(),
    ],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      // Хости панелі прев'ю сюди не вписуємо: вони змінюються щосесії. Змінна
      // `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=<хост>` додає поточний хост
      // на один запуск, і рядок при цьому не їде в репозиторій.
      allowedHosts: [".monkeycode-ai.live"],
      // Артефакти Playwright (трейси, знімки) лягають у корінь воркспейсу, і без
      // цього рядка Vite перезавантажує сторінку посеред прогону e2e.
      watch: { ignored: ["**/e2e-artifacts/**"] },
      proxy: {
        "/api": {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
    // У прев'ю панелі браузер питає `/bridge/*`: хост прев'ю блокує `/api/*`
    // своїм 403. Міст — `dev/local-api.ts`, відповідь із `Content-Length`,
    // як статичний файл.
    define: NO_WORKER ? { "import.meta.env.VITE_API_BASE": JSON.stringify("/bridge") } : undefined,
    build: {
      outDir: "dist",
      // Мапи не потрібні: браузерного Sentry немає, а шар асетів віддає все, що
      // лежить у `dist`, тож `.map` став би публічним файлом на 4 МБ (C1 в
      // `docs/CLOUDFLARE_AUDIT.md`). Джерела й так у репозиторії.
      sourcemap: false,
    },
  };
});
