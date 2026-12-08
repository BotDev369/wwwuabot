#!/usr/bin/env node
/**
 * Deploy the `kb` worker and tell the scripts where it lives.
 *
 * No `wrangler`: the script uploads the ES module over the Cloudflare REST API
 * (multipart `metadata` + `index.mjs`), sets the `KB_TOKEN` secret, enables the
 * `workers.dev` route and writes `KB_URL`/`KB_TOKEN` into `.local/kb.env`.
 *
 * Run: `node scripts/kb-deploy.mjs` (needs `CLOUDFLARE_API_TOKEN`).
 */

import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BUCKET, ROOT, WORKER, cf, d1DatabaseId, readKbEnv } from "./lib/kb.mjs";

const SRC = join(ROOT, "kb", "worker", "src");
const ENV_FILE = join(ROOT, ".local", "kb.env");

/** Token lives only in `.local/` (git-ignored) and in the worker secret. */
function ensureToken() {
  const existing = readKbEnv().token;
  if (existing) return existing;
  const token = randomBytes(24).toString("hex");
  mkdirSync(join(ROOT, ".local"), { recursive: true });
  const url = readKbEnv().url;
  writeFileSync(ENV_FILE, `KB_URL=${url}\nKB_TOKEN=${token}\n`);
  return token;
}

async function main() {
  const token = ensureToken();
  const modules = readdirSync(SRC).filter((file) => file.endsWith(".mjs"));
  if (!modules.includes("index.mjs")) throw new Error(`${SRC}: немає index.mjs`);

  const metadata = {
    main_module: "index.mjs",
    compatibility_date: "2026-12-01",
    bindings: [
      { type: "d1", name: "DB", id: await d1DatabaseId() },
      { type: "r2_bucket", name: "KB", bucket_name: BUCKET },
    ],
  };

  const form = new FormData();
  form.set(
    "metadata",
    new Blob([JSON.stringify(metadata)], { type: "application/json" }),
    "metadata",
  );
  for (const name of modules) {
    form.set(
      name,
      new Blob([readFileSync(join(SRC, name))], { type: "application/javascript+module" }),
      name,
    );
  }

  await cf(`/workers/scripts/${WORKER}`, { method: "PUT", body: form });
  console.log(`✓ воркер ${WORKER}: ${modules.length} модулів завантажено`);

  await cf(`/workers/scripts/${WORKER}/secrets`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "KB_TOKEN", text: token, type: "secret_text" }),
  });
  console.log("✓ секрет KB_TOKEN встановлено");

  await cf(`/workers/scripts/${WORKER}/subdomain`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ enabled: true }),
  });

  const { subdomain } = await cf("/workers/subdomain");
  const url = `https://${WORKER}.${subdomain}.workers.dev`;
  writeFileSync(ENV_FILE, `KB_URL=${url}\nKB_TOKEN=${token}\n`);
  console.log(`✓ ${url} (KB_URL у .local/kb.env)`);

  const health = await fetch(`${url}/health`, { headers: { authorization: `Bearer ${token}` } });
  const body = await health.json().catch(() => ({}));
  console.log(
    `✓ /health → ${health.status} ${JSON.stringify(body)}` +
      (existsSync(join(ROOT, ".local", "kb.env")) ? "" : " (конфіг не записано)"),
  );
}

await main();
