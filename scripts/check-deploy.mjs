#!/usr/bin/env node
/**
 * Доказ деплою з двох незалежних джерел: run `Deploy` у GitHub і свіжість
 * деплоїв у Cloudflare.
 *
 * **Чому двох.** GitHub API давав 401 (токен у оточенні), і скрипт казав
 * «деплой не підтверджено» про живі воркери. 401/403/мережа — це «джерело
 * недоступне», а не «деплой червоний»: тоді слово дає Cloudflare. Червоний run
 * лишається червоним і на Cloudflare не перекладається.
 *
 * **Що не замінюється джерелом.** Після будь-якого підтвердження скрипт торкає
 * воркери, оболонки й D1/KV: зелений run і свіжий деплой не доводять, що
 * застосунок відкривається. Правила — `docs/DEPLOY_PROOF.md`.
 *
 * Аргументи: `--sha=…`, `--wait=<хвилини>`, `--no-health`. Код 0 — єдине
 * право сказати «готово».
 * @module scripts/check-deploy
 */

import { execFileSync } from "node:child_process";
import { DEPLOY_SCRIPTS, isFresh, readNewest } from "./lib/cloudflare-freshness.mjs";
import { BOT_HEALTH, smokeHealth, smokeHealthDeep, smokeShells } from "./lib/deploy-smoke.mjs";

const API = "https://api.github.com";
const WORKFLOW = "Deploy";
const REQUIRED_JOBS = ["checks", "deploy-bot", "deploy-api", "deploy-web-admin", "deploy-web"];
const HEALTH = "https://api-dev.diskomate.workers.dev/health";
const GATED = "https://api-dev.diskomate.workers.dev/api/admin/spending/overview";
/**
 * Конфіг меню тим самим шляхом, яким його питає Mini App: крізь веб-воркер.
 *
 * Без підпису це 401 — і саме тому перевіряємо лише **заборону кешу**:
 * закешована відповідь `screens` у WebView тримала б старий набір пунктів
 * після деплою, незалежно від того, що в базі.
 */
const SCREENS = "https://web-platform-dev.diskomate.workers.dev/api/screens";

const args = process.argv.slice(2);
const shaArg = args.find((a) => a.startsWith("--sha="))?.slice(6);
const waitMin = Number(args.find((a) => a.startsWith("--wait="))?.slice(7) ?? 15);
const skipHealth = args.includes("--no-health");

/** Джерело не відповіло (токен, права, мережа) — це привід спробувати інше. */
class SourceUnavailable extends Error {}

/** Джерело відповіло й сказало «ні» — це остаточна відмова, не привід шукати інше. */
class DeployFailure extends Error {}

/** Один вихід для будь-якої відмови: причина, заборона «готово» і код 1. */
function fail(message) {
  console.error(`✗ ${message}`);
  console.error("✗ Деплой не підтверджено — завдання не виконане.");
  process.exit(1);
}

function git(...rest) {
  return execFileSync("git", rest, { encoding: "utf8" }).trim();
}

const repo =
  process.env.GITHUB_REPOSITORY ??
  git("remote", "get-url", "origin")
    .replace(/^.*github\.com[/:]/, "")
    .replace(/\.git$/, "");
const sha = shaArg ?? git("rev-parse", "HEAD");
const commitMs = Date.parse(git("show", "-s", "--format=%cI", sha));
if (!Number.isFinite(commitMs)) {
  fail(`Не вдалось прочитати час коміта ${sha.slice(0, 7)} — свіжість не з чим порівняти.`);
}
const githubToken = process.env.GITHUB_TOKEN;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const deadline = Date.now() + waitMin * 60_000;

async function getJson(url) {
  let res;
  try {
    res = await fetch(url, {
      headers: {
        authorization: `Bearer ${githubToken}`,
        accept: "application/vnd.github+json",
        "user-agent": "wwwuabot-check-deploy",
      },
    });
  } catch (error) {
    throw new SourceUnavailable(`мережа: ${error.message}`);
  }
  if (!res.ok) {
    const message = `${res.status} на ${url}`;
    if ([401, 403, 404, 429].includes(res.status) || res.status >= 500) {
      throw new SourceUnavailable(message);
    }
    throw new DeployFailure(message);
  }
  return res.json();
}

async function findRun() {
  const data = await getJson(`${API}/repos/${repo}/actions/runs?per_page=30`);
  return data.workflow_runs.find(
    (run) => run.name === WORKFLOW && run.head_sha.toLowerCase().startsWith(sha.toLowerCase()),
  );
}

/** GitHub: run `Deploy` саме для цього SHA, усі потрібні jobs зелені. */
async function confirmViaGitHub() {
  let run = await findRun();
  while ((!run || run.status !== "completed") && Date.now() < deadline) {
    await sleep(20_000);
    run = (await findRun()) ?? run;
    if (run && run.status !== "completed") console.log(`  … ${run.status}`);
  }

  if (!run) {
    throw new DeployFailure(
      `Немає run «${WORKFLOW}» для ${sha.slice(0, 7)} — пуш не дійшов або SHA інший.`,
    );
  }
  if (run.status !== "completed") {
    throw new DeployFailure(
      `Run ${run.id} досі ${run.status} після ${waitMin} хв: ${run.html_url}`,
    );
  }

  const { jobs } = await getJson(`${API}/repos/${repo}/actions/runs/${run.id}/jobs`);
  const byName = new Map(jobs.map((job) => [job.name, job]));
  const problems = [];

  for (const name of REQUIRED_JOBS) {
    const job = byName.get(name);
    if (!job) {
      problems.push(`${name}: job відсутній`);
      continue;
    }
    if (job.conclusion !== "success") problems.push(`${name}: ${job.conclusion ?? job.status}`);
  }

  console.log(`Run ${run.id}: ${run.conclusion} (${run.html_url})`);
  for (const job of jobs) console.log(`  ${job.conclusion === "success" ? "✓" : "✗"} ${job.name}`);

  if (run.conclusion !== "success" || problems.length > 0) {
    throw new DeployFailure(
      `Деплой червоний: ${problems.join("; ") || `run ${run.conclusion}`} — ${run.html_url}`,
    );
  }

  return { via: "github", label: `GitHub Actions, run ${run.id} «${run.conclusion}»` };
}

/**
 * Cloudflare: усі чотири воркери мають деплой, створений після коміта.
 * Це свіжість, а не привʼязка до SHA — так і пишемо у підсумку.
 */
async function confirmViaCloudflare() {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !account) {
    throw new DeployFailure(
      "Немає ні GitHub-токена, ні CLOUDFLARE_API_TOKEN із CLOUDFLARE_ACCOUNT_ID — " +
        "деплой нічим підтвердити (значення скрипт не друкує).",
    );
  }

  const confirmed = new Map();
  for (;;) {
    for (const script of DEPLOY_SCRIPTS) {
      if (confirmed.has(script)) continue;
      const newest = await readNewest(script, { token, account });
      if (!isFresh(newest.createdOn, commitMs)) continue;
      confirmed.set(script, newest);
      console.log(`  ✓ ${script}: деплой ${newest.id.slice(0, 8)} створено ${newest.createdOn}`);
    }
    if (confirmed.size === DEPLOY_SCRIPTS.length || Date.now() >= deadline) break;
    console.log(`  … свіжих деплоїв ${confirmed.size}/${DEPLOY_SCRIPTS.length} — чекаю`);
    await sleep(20_000);
  }

  const stale = DEPLOY_SCRIPTS.filter((script) => !confirmed.has(script));
  if (stale.length > 0) {
    throw new DeployFailure(
      `Cloudflare: без свіжого деплою лишились ${stale.join(", ")} — ` +
        `коміт від ${new Date(commitMs).toISOString()}, чекали до ${waitMin} хв.`,
    );
  }

  const oldest = [...confirmed.values()]
    .map((newest) => newest.createdOn)
    .sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  return {
    via: "cloudflare",
    label: `Cloudflare, свіжість деплоїв: ${confirmed.size} воркери оновлені після коміта (найраніший ${oldest})`,
  };
}

/** Живі поверхні: `/health`, гейт, D1/KV, бот і обидві оболонки. */
async function confirmLive() {
  for (const [url, expected] of [
    [HEALTH, 200],
    [GATED, 401],
  ]) {
    const res = await fetch(url, { redirect: "manual" });
    const ok = res.status === expected;
    console.log(`  ${ok ? "✓" : "✗"} ${url} → ${res.status} (очікували ${expected})`);
    if (!ok) throw new DeployFailure("Воркер відповідає не так, як має після деплою.");
  }

  const screens = await fetch(SCREENS, {
    redirect: "manual",
    headers: { Accept: "application/json" },
  });
  const screensCache = screens.headers.get("cache-control") ?? "";
  const scoped = screens.status === 401 && screensCache.includes("no-store");
  console.log(
    `  ${scoped ? "✓" : "✗"} /api/screens → ${screens.status}, cache «${screensCache || "немає"}» ` +
      "(очікували 401 і no-store)",
  );
  if (!scoped)
    throw new DeployFailure(
      "Конфіг меню віддається з кешем — Mini App міг показувати старий набір пунктів.",
    );

  // Деградація D1/KV: `/health` її не бачить — воркер живий, а база ні.
  const deep = await smokeHealthDeep();
  if (deep.problems.length > 0) {
    for (const problem of deep.problems) console.error(`  ✗ ${deep.name}: ${problem}`);
    throw new DeployFailure("Залежності воркера деградовані — деплой не підтверджуємо.");
  }
  console.log(`  ✓ ${deep.name}: D1 і KV живі`);

  // Бот: єдиний воркер, якого не видно з браузера — його зеленого run мало.
  const bot = await smokeHealth(BOT_HEALTH, "бот");
  if (bot.problems.length > 0) {
    for (const problem of bot.problems) console.error(`  ✗ ${bot.name}: ${problem}`);
    throw new DeployFailure("Бот не відповідає — деплой не підтверджуємо.");
  }
  console.log(`  ✓ ${bot.name}: liveness відповідає`);

  // Оболонки: `/health` доводить, що `api` живий, і нічого — про те, що
  // платформа й адмінка віддають застосунок (`scripts/lib/deploy-smoke.mjs`).
  const broken = [];
  for (const shell of await smokeShells()) {
    if (shell.problems.length === 0) {
      console.log(
        `  ✓ ${shell.name}: документ, CSP, ${shell.assets} асет(ів) зі своїми заголовками`,
      );
      continue;
    }
    for (const problem of shell.problems) console.error(`  ✗ ${shell.name}: ${problem}`);
    broken.push(shell.name);
  }
  if (broken.length > 0)
    throw new DeployFailure(`Після деплою не відкривається: ${broken.join(", ")}.`);
}

console.log(
  `Деплой ${repo}@${sha.slice(0, 7)} — джерела: GitHub Actions і Cloudflare (до ${waitMin} хв)`,
);

let source;
try {
  if (!githubToken) throw new SourceUnavailable("немає GITHUB_TOKEN в оточенні");
  source = await confirmViaGitHub();
} catch (error) {
  if (!(error instanceof SourceUnavailable)) fail(error.message);
  console.warn(`… GitHub Actions недоступний: ${error.message}`);
  console.warn("… підтверджую свіжість воркерів через Cloudflare");
  try {
    source = await confirmViaCloudflare();
  } catch (cloudflareError) {
    fail(`Cloudflare теж не підтвердив: ${cloudflareError.message}`);
  }
}

if (!skipHealth) {
  try {
    await confirmLive();
  } catch (error) {
    fail(error.message);
  }
}

const notes = [
  `джерело — ${source.label}`,
  skipHealth
    ? "живі перевірки пропущено (--no-health)"
    : "воркер, бот і обидві оболонки відповідають",
];
if (source.via === "cloudflare") notes.push("Cloudflare не знає git SHA — це свіжість деплою");
console.log(`✓ Деплой підтверджено: ${sha.slice(0, 7)} живе; ${notes.join("; ")}.`);
