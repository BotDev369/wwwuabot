#!/usr/bin/env node
/**
 * Браузерний гейт «Аналітики»: справжній Chromium, справжній вхід в адмінку
 * (cookie `admin_session`), справжній `api-dev` на локальній D1 із двома
 * проєктами. Перевіряє те, чого не бачать юніт-тести: фільтр проєкту звужує
 * всі режими, «Проєкти» показують людей зі свіжістю, таблиця має чотири рівні
 * й рядки бота — на десктопі та на телефоні.
 * @module scripts/check-admin-analytics
 */

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import { homedir, tmpdir } from "node:os";
import { extname, join } from "node:path";
import { chromium } from "playwright";

const ROOT = new URL("..", import.meta.url).pathname;
const DIST = join(ROOT, "web-admin-dev", "dist", "client");
/**
 * Порти можна зсунути змінними оточення: гейт не має падати лише тому, що
 * поруч уже слухає чужий `wrangler dev`. У CI змінних немає — типові порти.
 */
const API_PORT = Number(process.env.E2E_API_PORT ?? 8788);
const ADMIN_PORT = Number(process.env.E2E_ADMIN_PORT ?? 8789);
const ORIGIN = `http://localhost:${ADMIN_PORT}`;
/** Секрет живе лише в пам'яті цього процесу: він підставляється воркеру як змінна. */
const PASSWORD = "e2e-admin-secret";
const PERSIST = mkdtempSync(join(tmpdir(), "admin-analytics-e2e-"));
const SEED = join(PERSIST, "seed.sql");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

const libs = `${homedir()}/.local/chrome-libs/usr/lib/x86_64-linux-gnu`;
if (existsSync(libs)) {
  process.env.LD_LIBRARY_PATH = [libs, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
}
// У голому контейнері немає `/etc/fonts`: власний конфіг дає браузеру хоч один
// шрифт. У CI файлу немає — там діє системний, і це не помилка.
const fontsConf = `${homedir()}/.local/fonts.conf`;
if (existsSync(fontsConf)) process.env.FONTCONFIG_FILE = fontsConf;

const problems = [];
/** Сторінка останнього прогону — для діагностики, як гейт упав. */
let lastPage;
const check = (ok, message) => {
  if (!ok) problems.push(message);
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Чекає, поки умова стане істинною; інакше — зрозуміла причина. */
async function until(label, fn, timeoutMs = 30_000) {
  const started = Date.now();
  let last;
  while (Date.now() - started < timeoutMs) {
    try {
      last = await fn();
      if (last) return last;
    } catch (error) {
      last = error;
    }
    await sleep(150);
  }
  throw new Error(`${label}: не дочекались (${timeoutMs} мс)`);
}

/**
 * Відкрити сторінку адмінки, переживши власний редирект застосунку: після
 * входу він ще доводить сесію й може перекинути `goto` на іншу адресу.
 * Перевірки після навігації ті самі — терпимо лише до гонки, не до помилки.
 */
async function open(page, path) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await page.goto(`${ORIGIN}${path}`, { waitUntil: "load" });
      return;
    } catch (error) {
      if (!/interrupted by another navigation/.test(String(error))) throw error;
      await page.waitForLoadState("load").catch(() => {});
    }
  }
  await page.goto(`${ORIGIN}${path}`, { waitUntil: "load" });
}

/**
 * Фікстура: два проєкти, чотири людини, вісім подій. `users` створюється лише
 * з колонок, які читає журнал — це вхідні дані тесту, не друга схема продукту.
 */
const SEED_SQL = `CREATE TABLE IF NOT EXISTS users (user_id INTEGER PRIMARY KEY, tenant_id INTEGER, first_name TEXT, last_name TEXT, username TEXT, created_at TEXT);
INSERT OR IGNORE INTO tenants (key, name) VALUES ('second', 'Другий проєкт');
INSERT OR IGNORE INTO tenants (key, name) VALUES ('empty', 'Порожній проєкт');
INSERT OR REPLACE INTO users (user_id, tenant_id, first_name, created_at) VALUES
  (501, 1, 'Сергій', datetime('now')),
  (502, (SELECT id FROM tenants WHERE key='second'), 'Оля', datetime('now')),
  (503, (SELECT id FROM tenants WHERE key='second'), 'Іван', datetime('now')),
  (504, (SELECT id FROM tenants WHERE key='second'), 'Марія', datetime('now')),
  (505, 1, 'Без подій', datetime('now'));
DELETE FROM user_events;
INSERT INTO user_events (user_id, tenant_id, surface, kind, action, details, created_at) VALUES
  (501, 1, 'platform', 'view', 'Трекери', NULL, datetime('now','-5 minutes')),
  (501, 1, 'platform', 'request', 'POST /api/user/trackers/entry', 'Трекери', datetime('now','-6 minutes')),
  (501, 1, 'bot', 'command', '/start', NULL, datetime('now','-7 minutes')),
  (501, 1, 'bot', 'callback', 'cart:add:1', NULL, datetime('now','-8 minutes')),
  (502, (SELECT id FROM tenants WHERE key='second'), 'platform', 'view', 'Трекери', NULL, datetime('now','-4 minutes')),
  (502, (SELECT id FROM tenants WHERE key='second'), 'platform', 'request', 'POST /api/user/trackers/entry', 'Трекери', datetime('now','-4 minutes')),
  (502, (SELECT id FROM tenants WHERE key='second'), 'platform', 'view', 'Трекери', NULL, datetime('now','-2 days')),
  (503, (SELECT id FROM tenants WHERE key='second'), 'bot', 'callback', 'about', NULL, datetime('now','-30 minutes')),
  (504, (SELECT id FROM tenants WHERE key='second'), 'bot', 'command', '/report', NULL, datetime('now','-3 hours'));
`;

/**
 * Людина й три події лише для перевірки видалення: після неї журнал мусить
 * повернутися до фікстури інших перевірок (8|4|4|4).
 */
const DELETE_SEED_SQL = `INSERT OR REPLACE INTO users (user_id, tenant_id, first_name, created_at) VALUES
  (506, 1, 'Ганна', datetime('now'));
INSERT INTO user_events (user_id, tenant_id, surface, kind, action, created_at) VALUES
  (506, 1, 'platform', 'view', 'Трекери', datetime('now','-9 minutes')),
  (506, 1, 'platform', 'request', 'POST /api/user/trackers/entry', datetime('now','-10 minutes')),
  (506, 1, 'bot', 'command', '/start', datetime('now','-11 minutes'));
`;

/** Людина для перевірки відмови: її події мусять лишитись на місці. */
const ERROR_SEED_SQL = `INSERT OR REPLACE INTO users (user_id, tenant_id, first_name, created_at) VALUES
  (507, 1, 'Петро', datetime('now'));
INSERT INTO user_events (user_id, tenant_id, surface, kind, action, created_at) VALUES
  (507, 1, 'platform', 'view', 'Звіти', datetime('now','-7 minutes')),
  (507, 1, 'bot', 'command', '/report', datetime('now','-8 minutes'));
`;

/** `api-dev` на локальній D1: той самий код, що на проді, без мережі й секретів. */
function startApi() {
  const child = spawn(
    "npx",
    [
      "wrangler",
      "dev",
      "--port",
      String(API_PORT),
      "--ip",
      "127.0.0.1",
      "--persist-to",
      PERSIST,
      "--var",
      `ADMIN_SECRET:${PASSWORD}`,
      "--var",
      "ENVIRONMENT:dev",
      "--var",
      "ADMIN_TELEGRAM_ID:1",
    ],
    {
      cwd: join(ROOT, "api-dev"),
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
    },
  );
  let log = "";
  const keep = (chunk) => {
    log = `${log}${chunk}`.slice(-4000);
  };
  child.stdout.on("data", keep);
  child.stderr.on("data", keep);
  return { child, log: () => log };
}

/** Реальний вхід: той самий `/auth/login`, що вводить пароль в адмінці. */
async function login() {
  const response = await fetch(`http://127.0.0.1:${API_PORT}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: PASSWORD }),
  });
  const cookie = response.headers.get("set-cookie") ?? "";
  check(response.status === 200, `логін: очікували 200, отримали ${response.status}`);
  check(/admin_session=/.test(cookie), "логін: cookie admin_session не видано");
  return cookie.split(";")[0];
}

/**
 * SQL у тимчасову D1 прогону: `PERSIST` — це `mkdtemp`, а не робоча база, тож
 * і сіяння, і видалення чіпають лише копію, яка зникне в `finally`.
 */
function applySql(sql) {
  writeFileSync(SEED, sql);
  const run = spawnSync(
    "npx",
    ["wrangler", "d1", "execute", "DB", "--local", "--persist-to", PERSIST, "--file", SEED],
    { cwd: join(ROOT, "api-dev"), encoding: "utf8" },
  );
  check(run.status === 0, `сіялка D1 впала: ${(run.stderr || run.stdout).slice(-300)}`);
}

/** Таблиці створює сам API, дані кладемо в ту саму локальну D1. */
async function seed(cookie) {
  // `tenants` і `user_events` створює сам API; `users` — мінімальна фікстура.
  for (const path of ["/api/admin/tenants", "/api/admin/events/matrix"]) {
    const response = await fetch(`http://127.0.0.1:${API_PORT}${path}`, { headers: { cookie } });
    check(response.status === 200, `сіялка: ${path} відповів ${response.status}`);
  }
  applySql(SEED_SQL);

  // `wrangler d1 execute` пише в ту саму локальну D1, яку тримає відкритою
  // workerd: перший запит після сіяння іноді ловить обрив з'єднання або стару
  // схему. Чекаємо саме на сіяні дані — далі це той самий гейт.
  const total = await until(
    "сіялка: зведення після сіяння",
    async () => {
      const response = await fetch(`http://127.0.0.1:${API_PORT}/api/admin/events/summary`, {
        headers: { cookie },
      });
      if (!response.ok) return false;
      const body = await response.json();
      return typeof body.total === "number" ? body.total : false;
    },
    20_000,
  );
  check(total === 8, `сіялка: у зведенні ${total} подій, а не 8`);
}

/** Зібрана адмінка + проксі `/api` й `/auth` до локального API (та сама origin). */
/** Скільки разів гейт стукав у прибирання — щоб підкласти збій рівно на DELETE. */
let cleanupPosts = 0;
let failCleanupAt = null;

/** Наступний dry-run пройде, а справжнє видалення впаде з 500, як при збої D1. */
function failNextCleanup() {
  failCleanupAt = cleanupPosts + 2;
}

/** Підкладений збій: той самий статус і тіло, що їх віддає сервер, коли D1 падає. */
function failCleanupRequest(req, url, res) {
  if (req.method !== "POST" || url.pathname !== "/api/admin/events/delete") return false;
  cleanupPosts += 1;
  if (cleanupPosts !== failCleanupAt) return false;
  res.writeHead(500, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Не вдалось прибрати журнал" }));
  return true;
}

function startProxy() {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", ORIGIN);
    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) {
      if (failCleanupRequest(req, url, res)) return;
      const upstream = httpRequest(
        {
          host: "127.0.0.1",
          port: API_PORT,
          path: req.url,
          method: req.method,
          headers: { ...req.headers, host: `127.0.0.1:${API_PORT}` },
        },
        (answer) => {
          res.writeHead(answer.statusCode ?? 502, answer.headers);
          answer.pipe(res);
        },
      );
      upstream.on("error", () => {
        res.writeHead(502, { "Content-Type": "text/plain" });
        res.end("api down");
      });
      req.pipe(upstream);
      return;
    }
    if (url.pathname === "/favicon.ico") {
      res.writeHead(204);
      res.end();
      return;
    }

    const path = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
    let file = join(DIST, path);
    if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) {
      file = join(DIST, "index.html");
    }
    res.writeHead(200, {
      "Content-Type": MIME[extname(file)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(ADMIN_PORT, "127.0.0.1", () => resolve(server)));
}

/** Числа зведення в тому порядку, у якому їх бачить людина. */
async function stats(page) {
  return (await page.locator(".ana-stat-value").allTextContents()).join("|");
}

async function waitStats(page, expected) {
  await until(`зведення ${expected}`, async () => (await stats(page)) === expected);
}

/** Перемикач режиму за доступною назвою (знак без тексту). */
async function mode(page, name) {
  await page.getByRole("tab", { name }).click();
}

/** Вхід у адмінку тим самим полем, що й людина: пароль і кнопка. */
async function signIn(page, label) {
  await open(page, "/");
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Увійти" }).click();
  await until(`${label}: вхід`, async () => (await page.locator("#password").count()) === 0);
}

/**
 * Три обіцянки екрана на одній ширині.
 *
 * Кожна перевірка — числа з екрана, а не наявність розмітки: фільтр, що не
 * звузив, і бот, що зник із таблиці, мусять валити гейт.
 */
async function audit(page, width) {
  const label = `${width}px`;
  await open(page, "/analytics");
  await page.locator(".ana-page").waitFor();
  await until(`${label}: зведення`, async () => (await stats(page)) === "8|4|4|4");

  // 0. Проєкт без подій є у списку й дає нулі, а не зникає як неіснуючий.
  const options = await page.locator("select.ana-tenant option").allTextContents();
  check(
    options.includes("Порожній проєкт — немає подій"),
    `${label}: у фільтрі немає проєкту без подій (${options.join(" / ")})`,
  );
  await page.locator("select.ana-tenant").selectOption("empty");
  await waitStats(page, "0|0|0|0");
  await until(`${label}: порожній проєкт`, async () =>
    ((await page.locator(".ana-users").textContent()) ?? "").includes("Подій за цей час немає"),
  );
  await page.locator("select.ana-tenant").selectOption("");
  await waitStats(page, "8|4|4|4");

  // 1. Фільтр проєкту звужує зведення, людей і таблицю; «усі» повертає все.
  await page.locator("select.ana-tenant").selectOption("second");
  await waitStats(page, "4|3|2|2");
  const secondUsers = await page.locator(".ana-user-name").allTextContents();
  check(secondUsers.includes("Оля"), `${label}: у проєкті немає Олі`);
  check(!secondUsers.includes("Сергій"), `${label}: фільтр не звузив людей (є Сергій)`);

  await mode(page, "За часом");
  await until(
    `${label}: список проєкту`,
    async () => (await page.locator(".ana-event").count()) === 4,
  );
  const secondEvents = (await page.locator(".ana-event-user").allTextContents()).join(" ");
  check(!secondEvents.includes("Сергій"), `${label}: у списку подій лишився інший проєкт`);

  await mode(page, "По користувачах");
  await page.locator("select.ana-tenant").selectOption("");
  await waitStats(page, "8|4|4|4");
  const allUsers = await page.locator(".ana-user-name").allTextContents();
  check(allUsers.includes("Сергій"), `${label}: «усі проєкти» не повернули повну картину`);

  // 1б. У змішаному списку рядок називає простір: без цього «хто що робив» не
  // відповідає на питання «де», а подія головного проєкту лишається безіменною.
  await mode(page, "За часом");
  // Головний проєкт назви не має (ім'я = ключ), тож його рядки підписані `main`.
  await until(`${label}: проєкт у рядку`, async () => {
    const names = await page.locator(".ana-event-project").allTextContents();
    return names.includes("Другий проєкт") && names.includes("main");
  });
  await mode(page, "По користувачах");

  // 2. «Проєкти»: активність кожного, люди й свіжість останнього місця.
  await mode(page, "Спільноти");
  await until(
    `${label}: список проєктів`,
    async () => (await page.locator(".ana-project").count()) === 3,
  );
  const projects = (await page.locator(".ana-project-name").allTextContents()).join(" ");
  check(/Другий проєкт/.test(projects), `${label}: у «Проєктах» немає другого проєкту`);
  check(/Порожній проєкт/.test(projects), `${label}: у «Проєктах» немає проєкту без подій`);
  const projectRows = (await page.locator(".ana-project").allTextContents()).join(" ");
  check(projectRows.includes("немає подій"), `${label}: порожній проєкт не підписаний`);

  await page.locator(".ana-project-head", { hasText: "Другий проєкт" }).click();
  await until(
    `${label}: люди проєкту`,
    async () => (await page.locator(".ana-place").count()) === 3,
  );
  const places = await page.locator(".ana-place-user").allTextContents();
  check(places.length === 3, `${label}: у проєкті показано ${places.length} людей, а не 3`);
  for (const [fresh, text] of [
    ["now", "Зараз"],
    ["recent", "Щойно"],
    ["stopped", "Зупинився тут"],
  ]) {
    const shown = await page.locator(`.ana-fresh--${fresh}`).allTextContents();
    check(shown.includes(text), `${label}: немає мітки «${text}» (${fresh})`);
  }

  // 3. Таблиця: чотири рівні й бот, який раніше мовчки зникав. Спершу «усі»:
  // повна картина — це обидва проєкти, а не той, що лишився від «Проєктів».
  await page.locator("select.ana-tenant").selectOption("");
  await waitStats(page, "8|4|4|4");
  await mode(page, "Таблиця");
  await page.locator(".ana-matrix-table").waitFor();
  await until("таблиця всіх проєктів", async () =>
    ((await page.locator(".ana-matrix-table").textContent()) ?? "").includes("Кошик"),
  );
  for (const kind of ["project", "surface", "screen", "action"]) {
    const rows = await page.locator(`.ana-matrix-row--${kind}`).count();
    check(rows > 0, `${label}: у таблиці немає рядків рівня «${kind}»`);
  }
  const matrixText = (await page.locator(".ana-matrix-table").textContent()) ?? "";
  for (const botRow of ["Старт", "Кошик", "Про платформу", "Звіти"]) {
    check(matrixText.includes(botRow), `${label}: у таблиці немає ботового місця «${botRow}»`);
  }

  await page.locator("select.ana-tenant").selectOption("second");
  await until(`${label}: таблиця проєкту`, async () => {
    const text = (await page.locator(".ana-matrix-table").textContent()) ?? "";
    return text.includes("Про платформу") && !text.includes("Кошик");
  });
  await page.locator("select.ana-tenant").selectOption("");
  await until(`${label}: таблиця всіх`, async () =>
    ((await page.locator(".ana-matrix-table").textContent()) ?? "").includes("Кошик"),
  );

  // 4. Вибір людей у прибиранні: список із журналу (людина без подій не
  // потрапляє), а пошук текстом звужує його до одного імені.
  await page.getByRole("button", { name: "Очистити журнал" }).click();
  await page.locator(".wb-modal").waitFor();
  await page.getByRole("button", { name: "Один користувач" }).click();
  await until(
    `${label}: люди в прибиранні`,
    async () => (await page.locator(".ana-picker-name").count()) === 4,
  );
  const journalPeople = await page.locator(".ana-picker-name").allTextContents();
  for (const name of ["Сергій", "Оля", "Іван", "Марія"]) {
    check(journalPeople.includes(name), `${label}: у прибиранні немає ${name}`);
  }
  check(
    !journalPeople.includes("Без подій"),
    `${label}: у виборі є людина без подій — список не з журналу (${journalPeople.join(" / ")})`,
  );

  await page.locator('input[aria-label="Пошук користувача"]').fill("Оля");
  await until(`${label}: пошук у прибиранні`, async () => {
    const found = await page.locator(".ana-picker-name").allTextContents();
    return found.length === 1 && found[0] === "Оля";
  });
  await page.locator('input[aria-label="Пошук користувача"]').fill("");
  await until(
    `${label}: пошук скинуто`,
    async () => (await page.locator(".ana-picker-name").count()) === 4,
  );

  // 5. Проєкт у модалці звужує список людей, а вибір людини стає активним і
  // показує її лічбу подій — не мовчазний рядок без стану.
  await page.locator(".wb-modal select.wb-select").first().selectOption("second");
  await until(
    `${label}: люди проєкту в прибиранні`,
    async () => (await page.locator(".ana-picker-name").count()) === 3,
  );
  const projectPeople = await page.locator(".ana-picker-name").allTextContents();
  check(
    projectPeople.includes("Оля") && !projectPeople.includes("Сергій"),
    `${label}: проєкт у прибиранні не звузив людей (${projectPeople.join(" / ")})`,
  );

  const person = page.locator(".ana-picker-row", { hasText: "Оля" });
  await person.click();
  await until(
    `${label}: людина вибрана`,
    async () => (await person.getAttribute("aria-pressed")) === "true",
  );
  const personMeta = ((await person.locator(".ana-picker-meta").textContent()) ?? "").trim();
  check(/·\s*2$/.test(personMeta), `${label}: у вибраній людині «${personMeta}», а не 2 події`);

  // 6. «Очистити» — спершу dry-run: кількість видно до підтвердження, а
  // скасування нічого не видаляє (перезавантаження читає журнал із бази).
  await page
    .locator(".wb-modal:not(.wb-dialog)")
    .getByRole("button", { name: "Очистити", exact: true })
    .click();
  const question = await until(`${label}: кількість перед видаленням`, async () => {
    const text = (
      (await page.locator(".wb-dialog .wb-dialog-message").allTextContents())[0] ?? ""
    ).trim();
    return /^Видалити 2 подій\?/.test(text) ? text : false;
  });
  check(question.includes("#502"), `${label}: у питанні немає вибраної людини (${question})`);
  check(question.includes("Другий проєкт"), `${label}: у питанні немає проєкту (${question})`);

  await page.locator(".wb-dialog-footer .wb-btn-secondary").click();
  await page.locator(".wb-dialog").waitFor({ state: "detached" });

  // 6б. Лічба людини — в межах вибраного періоду: у Олі є стара подія, тож
  // «за весь час» обіцяє 3, а доба — 2, те саме число, що й у dry-run.
  await page.getByRole("button", { name: "За весь час" }).click();
  await until(`${label}: лічба за весь час`, async () => {
    const meta = ((await person.locator(".ana-picker-meta").textContent()) ?? "").trim();
    return /·\s*3$/.test(meta);
  });
  await page
    .locator(".wb-modal:not(.wb-dialog)")
    .getByRole("button", { name: "Очистити", exact: true })
    .click();
  const allTime = await until(`${label}: питання за весь час`, async () => {
    const text = (
      (await page.locator(".wb-dialog .wb-dialog-message").allTextContents())[0] ?? ""
    ).trim();
    return /^Видалити 3 подій\?/.test(text) ? text : false;
  });
  check(allTime.includes("за весь час"), `${label}: у питанні немає «за весь час» (${allTime})`);
  await page.locator(".wb-dialog-footer .wb-btn-secondary").click();
  await page.locator(".wb-dialog").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "За період" }).click();
  await until(`${label}: лічба повернулась до доби`, async () => {
    const meta = ((await person.locator(".ana-picker-meta").textContent()) ?? "").trim();
    return /·\s*2$/.test(meta);
  });

  // 7. Нічого не підпадає: порожній проєкт дає попередження, а не питання про
  // видалення — і кнопки «Видалити» в діалозі немає. Спершу перевіряємо, що
  // порожній проєкт і людей показує порожніми, а зміна проєкту знімає вибір.
  await page.locator(".wb-modal select.wb-select").first().selectOption("empty");
  await until(`${label}: порожній вибір людей`, async () => {
    const text = (await page.locator(".wb-modal .ana-picker").textContent()) ?? "";
    return (
      text.includes("У журналі ще немає людей") &&
      (await page.locator(".ana-picker-row").count()) === 0
    );
  });
  check(
    (await page.locator(".ana-picker-row--active").count()) === 0,
    `${label}: після зміни проєкту лишився вибраний користувач`,
  );
  await page.getByRole("button", { name: "Усі користувачі" }).click();
  await page
    .locator(".wb-modal:not(.wb-dialog)")
    .getByRole("button", { name: "Очистити", exact: true })
    .click();
  const warning = await until(`${label}: немає чого чистити`, async () => {
    const text = (
      (await page.locator(".wb-dialog .wb-dialog-message").allTextContents())[0] ?? ""
    ).trim();
    return /не підпадає жодна подія/i.test(text) ? text : false;
  });
  const warningTitle = await page.locator(".wb-dialog").getAttribute("aria-label");
  check(warningTitle === "Нічого чистити", `${label}: заголовок попередження «${warningTitle}»`);
  check(
    (await page.locator(".wb-dialog .wb-btn-danger").count()) === 0,
    `${label}: при нулі показали кнопку видалення (${warning})`,
  );
  await page.locator(".wb-dialog-footer .wb-btn-primary").click();
  await page.locator(".wb-dialog").waitFor({ state: "detached" });

  await page.locator(".wb-modal:not(.wb-dialog) .wb-modal-close").click();
  await open(page, "/analytics");
  await page.locator(".ana-page").waitFor();
  await waitStats(page, "8|4|4|4");

  const overflow = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
  check(
    overflow.scroll <= overflow.width + 1,
    `${label}: сторінка ширша за екран (${overflow.scroll} > ${overflow.width})`,
  );
}

/**
 * Справжнє видалення — єдиний раз і на власній фікстурі.
 *
 * Іде останнім, щоб не зрадити `8|4|4|4`, на які спираються інші перевірки:
 * додає Ганну з трьома подіями, видаляє їх через модалку й вимагає, щоб журнал
 * зменшився рівно на 3 і в виборі її вже не було.
 */
async function deletionCase(browser) {
  applySql(DELETE_SEED_SQL);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  lastPage = page;
  try {
    await signIn(page, "видалення");
    await open(page, "/analytics");
    await page.locator(".ana-page").waitFor();
    await until("видалення: фікстура", async () => (await stats(page)).startsWith("11|"));

    await page.getByRole("button", { name: "Очистити журнал" }).click();
    await page.locator(".wb-modal").waitFor();
    await page.getByRole("button", { name: "Один користувач" }).click();
    const row = page.locator(".ana-picker-row", { hasText: "Ганна" });
    await row.waitFor();
    await row.click();
    await page
      .locator(".wb-modal:not(.wb-dialog)")
      .getByRole("button", { name: "Очистити", exact: true })
      .click();
    const question = await until("видалення: питання", async () => {
      const text = (
        (await page.locator(".wb-dialog .wb-dialog-message").allTextContents())[0] ?? ""
      ).trim();
      return /^Видалити 3 подій\?/.test(text) ? text : false;
    });
    check(question.includes("#506"), `видалення: у питанні немає Ганни (${question})`);

    await page.locator(".wb-dialog-footer .wb-btn-danger").click();
    const done = await until("видалення: підсумок", async () => {
      const text = (
        (await page.locator(".wb-dialog .wb-dialog-message").allTextContents())[0] ?? ""
      ).trim();
      return /^Видалено 3 подій$/.test(text) ? text : false;
    });
    const doneTitle = await page.locator(".wb-dialog").getAttribute("aria-label");
    check(doneTitle === "Журнал очищено", `видалення: заголовок «${doneTitle}» (${done})`);
    await page.locator(".wb-dialog-footer .wb-btn-primary").click();
    await page.locator(".wb-dialog").waitFor({ state: "detached" });
    // Екран оновився сам: прибирання не лишає старих чисел до перезавантаження.
    await waitStats(page, "8|4|4|4");

    await open(page, "/analytics");
    await page.locator(".ana-page").waitFor();
    await waitStats(page, "8|4|4|4");

    await page.getByRole("button", { name: "Очистити журнал" }).click();
    await page.getByRole("button", { name: "Один користувач" }).click();
    await until(
      "видалення: люди після",
      async () => (await page.locator(".ana-picker-name").count()) === 4,
    );
    const left = await page.locator(".ana-picker-name").allTextContents();
    check(!left.includes("Ганна"), `видалення: Ганна лишилась у виборі (${left.join(" / ")})`);
    await page.locator(".wb-modal:not(.wb-dialog) .wb-modal-close").click();
  } finally {
    await context.close();
  }
}

/**
 * Відмова DELETE: сервер віддає 500 — модалка каже причину, журнал цілий.
 *
 * 500 підкладає проксі тим самим статусом і тілом, що й справжній збій D1:
 * перевіряється те, що бачить людина, а не те, як сталась поломка.
 */
async function errorCase(browser) {
  applySql(ERROR_SEED_SQL);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  lastPage = page;
  try {
    await signIn(page, "відмова");
    await open(page, "/analytics");
    await page.locator(".ana-page").waitFor();
    await until("відмова: фікстура", async () => (await stats(page)).startsWith("10|"));

    await page.getByRole("button", { name: "Очистити журнал" }).click();
    await page.locator(".wb-modal").waitFor();
    await page.getByRole("button", { name: "Один користувач" }).click();
    const row = page.locator(".ana-picker-row", { hasText: "Петро" });
    await row.waitFor();
    await row.click();

    failNextCleanup();
    await page
      .locator(".wb-modal:not(.wb-dialog)")
      .getByRole("button", { name: "Очистити", exact: true })
      .click();
    await until("відмова: питання", async () => {
      const text = (
        (await page.locator(".wb-dialog .wb-dialog-message").allTextContents())[0] ?? ""
      ).trim();
      return /^Видалити 2 подій\?/.test(text);
    });
    await page.locator(".wb-dialog-footer .wb-btn-danger").click();

    const shown = await until("відмова: причина в модалці", async () => {
      const text = (
        (await page.locator(".wb-modal .wb-modal-error").allTextContents())[0] ?? ""
      ).trim();
      return text || false;
    });
    check(
      shown === "Не вдалось прибрати журнал",
      `відмова: у модалці «${shown}», а не причина відмови`,
    );
    check(
      (await page.locator('.wb-dialog[aria-label="Журнал очищено"]').count()) === 0,
      "відмова: модалка сказала «Журнал очищено», хоч DELETE упав",
    );

    // Журнал той самий: перезавантаження читає базу, а не стан екрана.
    await open(page, "/analytics");
    await page.locator(".ana-page").waitFor();
    await until("відмова: журнал цілий", async () => (await stats(page)).startsWith("10|"));
    await page.getByRole("button", { name: "Очистити журнал" }).click();
    await page.getByRole("button", { name: "Один користувач" }).click();
    await page.locator(".ana-picker-row", { hasText: "Петро" }).waitFor();
    await page.locator(".wb-modal:not(.wb-dialog) .wb-modal-close").click();
  } finally {
    await context.close();
  }
}

async function main() {
  if (!existsSync(join(DIST, "index.html"))) {
    throw new Error(
      "немає web-admin-dev/dist/client — спершу `npm run build --workspace web-admin-dev`",
    );
  }

  const api = startApi();
  let proxy;
  let browser;
  try {
    await until("api-dev /health", async () => {
      const response = await fetch(`http://127.0.0.1:${API_PORT}/health`);
      return response.status === 200;
    });
    await seed(await login());
    proxy = await startProxy();

    browser = await chromium.launch({ args: ["--no-sandbox", "--disable-gpu"] });
    for (const viewport of [
      { width: 1280, height: 900 },
      { width: 390, height: 844 },
    ]) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      lastPage = page;
      const errors = [];
      page.on("crash", () => errors.push("page crashed"));
      page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(`console: ${message.text()}`);
      });

      await signIn(page, `${viewport.width}px`);

      await audit(page, viewport.width);

      for (const error of errors) problems.push(`${viewport.width}px: ${error}`);
      await context.close();
    }

    await deletionCase(browser);
    await errorCase(browser);
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
    problems.push(`лог api-dev:\n${api.log().slice(-1200)}`);
    problems.push(`сторінка: ${lastPage?.url() ?? "не відкрилась"}`);
  } finally {
    await browser?.close();
    proxy?.close();
    try {
      process.kill(-api.child.pid, "SIGTERM");
    } catch {
      // Процес уже завершився — це нормально.
    }
    rmSync(PERSIST, { recursive: true, force: true });
  }

  if (problems.length > 0) {
    console.error("✗ Аналітика в браузері:");
    for (const problem of problems) console.error(`  • ${problem}`);
    process.exit(1);
  }
  console.log(
    "✓ Аналітика в браузері: фільтр, «Спільноти», проєкт у рядках, чотири рівні, бот, вибір людей із лічбою в межах періоду, кількість до підтвердження, попередження при нулі, справжнє видалення й відмова DELETE — 1280 і 390 px",
  );
}

await main();
