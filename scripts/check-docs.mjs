#!/usr/bin/env node
/**
 * Гейт знань — те саме, що `check:css` для класів, але для документації.
 *
 * У GitHub лишаються три файли: `README.md`, `CONTRIBUTING.md` і
 * `docs/PROJECT_RULES.md`. `AGENTS.md` — локальний, не в GitHub; його текст живе
 * в базі (`AGENT-01`, `AGENT-02`). Усе інше знання живе в приватній базі D1 записами
 * з кодами (`DOMAIN-NN`); реєстр кодів — `kb/registry.json` (його пише
 * `node scripts/kb.mjs registry` і перевіряє `npm run kb:stale`). Без токена
 * D1 гейт бачить реєстр і перевіряє п'ять речей:
 *
 *   1. **Бюджет розміру** (рядки **і** вага) файлів, що лишились у git:
 *      типова межа для `.md`, своя — для `docs/PROJECT_RULES.md`. `content/` —
 *      дані, не документація, тож бюджету не має.
 *   2. **Мертві відносні посилання й шляхи в тексте** наявних `.md`.
 *   3. **Дисципліна місця**: немає `docs/*.md` (крім `docs/PROJECT_RULES.md`)
 *      і README воркспейсів; згадка `docs/…md` у коді, конфігу, SQL чи `.md`
 *      мусить вести в наявний файл (тобто лише в `docs/PROJECT_RULES.md`).
 *   4. **Реєстр кодів**: кожен код у коді, конфігу, SQL чи `.md` є в
 *      `kb/registry.json`; три GitHub-файли мають мета-записи `place=github`,
 *      решта записів — `place=database`; усі коди унікальні.
 *   5. **Структура API-записів** (`renderApiSections()`): рівно дві секції
 *      (`API-01`, `API-09`), кожна ≤ 8 KB, заголовки й записи в реєстрі збігаються.
 *
 * Ще перевіряються: § `docs/PROJECT_RULES.md` з документа чи коду мусить вести
 * в наявний §; секційний бюджет `docs/PROJECT_RULES.md`; межа редагування
 * (~34 KiB) — файл, довший за неї, ділиться на теми.
 *
 * Запуск: `npm run check:docs` (той самий крок у CI).
 *
 * @module scripts/check-docs
 */

import { statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import {
  projectFiles,
  ROOT,
  read,
  readLines,
  repoPathExists,
  walk,
  WORKSPACES,
} from "./lib/files.mjs";
import { readRegistry } from "./lib/kb.mjs";
import { renderApiSections } from "./lib/api-routes.mjs";

/**
 * Типовий бюджет документа: червоний прапорець на 200 рядках, критично на 400
 * (правило кристалевості з `docs/PROJECT_RULES.md` §3 діє й на документи).
 */
const BUDGET = { warnLines: 200, errorLines: 400, warnKb: 24, errorKb: 64 };

/**
 * **Права на більше.** Документ, який не можна поділити, отримує тут зсунуту
 * м'яку межу **разом із причиною**: без причини право через місяць «оптимізують»
 * у типову межу, а з ним — зникає й користь.
 *
 * Критична межа (400) не зсувається нікому: файл, який її перейшов, не читають,
 * а гортають.
 */
const BUDGET_RIGHTS = {
  "docs/PROJECT_RULES.md": {
    warnLines: 260,
    warnKb: 34,
    reason:
      "єдина інструкція для агентів — читається повністю одним файлом, тому не має власного поділу, але тримається за межею редагування",
  },
};

/** Три файли, які лишаються в GitHub; кожен мусить мати мета-запис у базі. */
const GITHUB_FILES = ["README.md", "CONTRIBUTING.md", "docs/PROJECT_RULES.md"];

/** Документ, який більше не живе файлом: уся тема — в базі за кодом. */
const MOVED_OUT = [
  { re: /^docs\/[^/]+\.md$/, skip: "docs/PROJECT_RULES.md" },
  { re: /^(?:bot-dev|api-dev|web-platform-dev|web-admin-dev)\/README\.md$/ },
];

/** Секції API, які пише `npm run doc:api`; межа кожної — 8 KB. */
const API_EXPECTED = [
  { id: "API-01", title: "Ендпоїнти API: публічне й користувач" },
  { id: "API-09", title: "Ендпоїнти API: адмін і сесія адміна" },
];
const API_SECTION_LIMIT = 8 * 1024;

const errors = [];
const warnings = [];

/** Тільки те, що бачить Git: `artifacts/` — локальні знімки, яких у CI немає. */
const visible = new Set(projectFiles());
const docs = walk(".", (p) => p.endsWith(".md") && visible.has(p));

/**
 * **`content/` — контент, а не документація.** Це імпортований пакет (markdown
 * дослідження), який читають як дані: ділити його на теми означало б змінити
 * джерело, з якого збираються сторінки. Бюджет лишається для документів
 * проєкту, де його сенс — «файл мусить редагуватись».
 */
const CONTENT_DIR = "content/";

// ── 1. Бюджет розміру ─────────────────────────────────────────────────────

const sizes = docs
  .filter((file) => !file.startsWith(CONTENT_DIR))
  .map((file) => ({ file, lines: readLines(file).length, kb: statSize(file) / 1024 }))
  .sort((a, b) => b.lines - a.lines);

for (const { file, lines, kb } of sizes) {
  const right = BUDGET_RIGHTS[file];
  const warnLines = right?.warnLines ?? BUDGET.warnLines;
  const warnKb = right?.warnKb ?? BUDGET.warnKb;

  if (lines > BUDGET.errorLines) {
    errors.push(
      `${file} — ${lines} рядків (> ${BUDGET.errorLines}). Поділи на теми й додай рядок у покажчик.`,
    );
  } else if (lines > warnLines || kb > warnKb) {
    warnings.push(
      `${file} — ${lines} рядків / ${kb.toFixed(1)} KB ` +
        `(межа ${warnLines} / ${warnKb} KB; ${right ? `право: ${right.reason}` : "права немає"}).`,
    );
  }
}

// ── 1b. Межа редагування (не смак, а стеля інструмента) ────────────────────
// Vly/Daytona-редактор бере лише перші ~35 KB файлу: довший документ **читається**,
// але правка в хвості «не знаходить» текст — і не скаржиться. Тому стеля тут нижча
// за реальну межу: файл, який її переріс, ділиться на теми, а не росте.

const EDIT_LIMIT = 34 * 1024;

/**
 * Борг за межею редагування: файл уже переріс, і поділ попереду. Запис мусить бути
 * **живий** — щойно файл вписується в межу, гейт вимагає прибрати рядок (той самий
 * принцип, що в `scripts/quality-baseline.mjs`).
 */
const EDIT_LIMIT_DEBT = {};

for (const { file } of sizes) {
  const bytes = statSize(file);
  const debt = EDIT_LIMIT_DEBT[file];
  if (bytes > EDIT_LIMIT) {
    if (!debt) {
      errors.push(
        `${file} — ${bytes} байтів (> ${EDIT_LIMIT}): такий файл уже не редагується інструментом. Поділи на теми.`,
      );
    }
  } else if (debt) {
    errors.push(
      `${file} — ${bytes} байтів: вписався в межу редагування, прибери з EDIT_LIMIT_DEBT.`,
    );
  }
}

// ── 2. Мертві відносні посилання ──────────────────────────────────────────

const LINK_RE = /\[[^\]]*\]\(([^)\s]+)\)/g;

for (const file of docs) {
  read(file)
    .split("\n")
    .forEach((line, i) => {
      for (const m of line.matchAll(LINK_RE)) {
        const href = m[1];
        if (/^(https?:|mailto:|#)/.test(href)) continue;
        const target = href.split("#")[0];
        if (!target) continue;
        if (!statSafeAbs(normalize(join(ROOT, dirname(file), target)))) {
          errors.push(`${file}:${i + 1} — посилання «${href}» не існує (мертве).`);
        }
      }
    });
}

// ── 3. Мертві шляхи в тексті документів ───────────────────────────────────
// Шлях у зворотних лапках — це обіцянка, що файл є. Шукаємо його як **хвіст**
// наявного шляху: документ може писати `src/api/router.ts` про воркспейс, і
// кореневий шлях йому не потрібен.

const TOOL_DIRS = /^(?:packages|docs|scripts|bot-dev|api-dev|web-platform-dev|web-admin-dev)\//;
const CODE_EXT = /\.(?:ts|tsx|mjs|js|css|md|sql|toml|json|html|yml|yaml)$/;
const PATH_TOKEN = /^[\w.-]+(?:\/[\w.-]+)*\/?$/;

for (const file of docs) {
  read(file)
    .split("\n")
    .forEach((line, i) => {
      for (const m of line.matchAll(/`([^`\n]+)`/g)) {
        const token = m[1];
        if (!token.includes("/")) continue;
        if (!PATH_TOKEN.test(token)) continue;
        if (token.startsWith("@") || token.startsWith(".")) continue;
        if (!TOOL_DIRS.test(token) && !CODE_EXT.test(token)) continue;
        if (!repoPathExists(token)) errors.push(`${file}:${i + 1} — шлях «${token}» не існує.`);
      }
    });
}

// ── 4. Дисципліна місця: файлів-документів більше немає ────────────────────
// Знання переїхало в базу: у git лишаються три GitHub-файли й окремі
// інструкції (`specs/`, `skills/`). Новий `docs/…md` чи README воркспейса
// означав би, що хтось знову поклав знання повз базу.

for (const file of docs) {
  for (const rule of MOVED_OUT) {
    if (!rule.re.test(file)) continue;
    if (rule.skip && file === rule.skip) continue;
    errors.push(
      `${file} — документація живе в базі D1, а не файлом. Візьми код запису (покажчик — RULE-14) або створи запис у базі.`,
    );
  }
}

// ── 5. Згадка документа з коду, конфігу, SQL і `.md` ──────────────────────
// Документ називають не лише інші документи: його згадують коментарі коду,
// `wrangler.toml` і міграції. Після перенесення єдиний наявний `docs/…md` —
// `docs/PROJECT_RULES.md`; решта згадок — мертва вказівка. Тести не рахуються:
// шлях у фікстурі — не обіцянка, що файл є.

const DOC_MENTION_RE = /docs\/[A-Za-z0-9_./-]+\.md/g;
const WS_README_RE = /(?:bot-dev|api-dev|web-platform-dev|web-admin-dev)\/README\.md/g;
const DOC_REF_LANG = /\.(?:[cm]?[jt]sx?|css|toml|sql|md)$/;
const isTestFile = (p) => /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(p);

for (const file of walk(".", (p) => DOC_REF_LANG.test(p) && visible.has(p))) {
  if (isTestFile(file)) continue;
  readLines(file).forEach((line, i) => {
    for (const m of line.matchAll(DOC_MENTION_RE)) {
      if (!statSafeAbs(join(ROOT, m[0]))) {
        errors.push(`${file}:${i + 1} — згадка «${m[0]}» веде в нікуди: такого документа немає.`);
      }
    }
    for (const m of line.matchAll(WS_README_RE)) {
      errors.push(
        `${file}:${i + 1} — згадка «${m[0]}» веде в нікуди: README воркспейса переїхав у базу.`,
      );
    }
  });
}

// ── 6. Реєстр кодів: жодного кода поза базою ───────────────────────────────

const registry = readRegistry();
const records = Array.isArray(registry?.records) ? registry.records : [];
if (!records.length) {
  errors.push("kb/registry.json — порожній або немає. Згенеруй: node scripts/kb.mjs registry.");
}

const registryIds = new Set();
const byId = new Map();
for (const rec of records) {
  if (!/^[A-Z]{2,6}-\d{2}$/.test(rec.id)) {
    errors.push(`kb/registry.json — id «${rec.id}» не має вигляду DOMAIN-NN.`);
  }
  if (registryIds.has(rec.id)) errors.push(`kb/registry.json — код «${rec.id}» повторюється.`);
  registryIds.add(rec.id);
  byId.set(rec.id, rec);
  if (rec.place !== "github" && rec.place !== "database") {
    errors.push(
      `kb/registry.json — ${rec.id}: невідоме місце «${rec.place}» (треба github або database).`,
    );
  }
  if (rec.place === "github" && !GITHUB_FILES.includes(rec.file)) {
    errors.push(
      `kb/registry.json — ${rec.id}: place=github мусить мати file з трьох GitHub-файлів.`,
    );
  }
  if (rec.place === "database" && rec.file) {
    errors.push(`kb/registry.json — ${rec.id}: place=database не тримає file (запис не в GitHub).`);
  }
}

for (const gh of GITHUB_FILES) {
  const rec = records.find((r) => r.file === gh);
  if (!rec) {
    errors.push(
      `${gh} — немає мета-запису в kb/registry.json (place=github, file=${gh}). Запусти node scripts/kb.mjs registry.`,
    );
  } else if (rec.place !== "github") {
    errors.push(`${gh} — мета-запис ${rec.id} мусить мати place=github.`);
  }
  if (!statSafeAbs(join(ROOT, gh))) errors.push(`${gh} — файлу немає в чекауті.`);
}

const CODE_RE = /\b[A-Z]{2,6}-\d{2}\b/g;
const SCAN_EXT = /\.(?:[cm]?[jt]sx?|css|html|sql|toml|json|md|yml|yaml)$/;

for (const file of walk(".", (p) => SCAN_EXT.test(p) && visible.has(p))) {
  if (file === "kb/registry.json" || file === "package-lock.json") continue;
  if (file.startsWith(CONTENT_DIR)) continue;
  readLines(file).forEach((line, i) => {
    for (const m of line.matchAll(CODE_RE)) {
      if (!registryIds.has(m[0])) {
        errors.push(
          `${file}:${i + 1} — код «${m[0]}» невідомий: такого запису немає в kb/registry.json.`,
        );
      }
    }
  });
}

// ── 7. Структура API-записів: дві секції, кожна в межах 8 KB ───────────────
// Генерованого файлу більше немає: `npm run doc:api` пише два записи в базу.
// Гейт без токена перевіряє те, що можна: розмір і заголовки секцій, які
// збирає сам код, і їхню присутність у реєстрі. Свіжість тіл у D1 — `kb:stale`.

const apiSections = renderApiSections();
if (apiSections.length !== API_EXPECTED.length) {
  errors.push(
    `renderApiSections(): секцій ${apiSections.length}, а треба ${API_EXPECTED.length} (API-01, API-09).`,
  );
}
for (const expected of API_EXPECTED) {
  const section = apiSections.find((s) => s.id === expected.id);
  if (!section) {
    errors.push(`renderApiSections(): немає секції ${expected.id}.`);
    continue;
  }
  if (section.title !== expected.title) {
    errors.push(
      `renderApiSections(): ${expected.id} має заголовок «${section.title}», а треба «${expected.title}».`,
    );
  }
  const bytes = Buffer.byteLength(section.body, "utf8");
  if (bytes > API_SECTION_LIMIT) {
    errors.push(
      `${expected.id} — ${bytes} Б (> ${API_SECTION_LIMIT}): запис завеликий, поділи його на секції в scripts/lib/api-routes.mjs.`,
    );
  }
  if (!section.body.includes("| Метод |")) {
    errors.push(`${expected.id} — у тілі немає таблиці маршрутів «| Метод |».`);
  }
  const rec = byId.get(expected.id);
  if (!rec || rec.place !== "database" || rec.doc !== "api" || rec.title !== expected.title) {
    errors.push(
      `${expected.id} — у kb/registry.json немає запису API з очікуваним заголовком. Перегенеруй: npm run doc:api.`,
    );
  }
}

// ── 8. § документа з нумерами — мусить існувати ──────────────────────────

const SECTIONS_DOC = "docs/PROJECT_RULES.md";
const addressed = new Set();
for (const line of readLines(SECTIONS_DOC)) {
  const m = /^#{1,3}\s+(\d+(?:\.\d+)*)\./.exec(line);
  if (m) addressed.add(m[1]);
}

const SECTION_REF_RE = /PROJECT_RULES\.md`?\s*§\s*(\d+(?:\.\d+)*)/g;
const codeFiles = [
  ...WORKSPACES.flatMap((w) => walk(join(w, "src"), (p) => /\.[cm]?[jt]sx?$/.test(p))),
  ...walk("scripts", (p) => p.endsWith(".mjs")),
  ...docs,
];

for (const file of codeFiles) {
  readLines(file).forEach((line, i) => {
    for (const m of line.matchAll(SECTION_REF_RE)) {
      if (!covered(m[1], addressed)) {
        errors.push(
          `${file}:${i + 1} — посилання на §${m[1]} веде в нікуди: у ${SECTIONS_DOC} немає ні цього §, ні його розділу.`,
        );
      }
    }
  });
}

// ── 1c. Секційний бюджет docs/PROJECT_RULES.md ────────────────────────────────────────
// Бюджет файла (§1) ловить момент, коли документ уже не редагується. Цей — раніше
// й корисніше: він каже, коли **секція правил** перестала правилом бути й стала
// документом. Сигнал, за яким тему виносять заздалегідь, а не коли вже нічого.
// Поріг м'який: рішення приймає людина, гейт лише показує, де вона потрібна.

const SECTION_BUDGET = { warnLines: 40 };

{
  const lines = readLines(SECTIONS_DOC);
  let title = null;
  let count = 0;
  const close = () => {
    if (title && count > SECTION_BUDGET.warnLines) {
      warnings.push(
        `${SECTIONS_DOC} ${title} — ${count} рядків (> ${SECTION_BUDGET.warnLines}): ` +
          `секція перестала бути правилом і стала документом. Алгоритм винесення — RULE-23.`,
      );
    }
  };
  for (const line of lines) {
    if (line.startsWith("## ")) {
      close();
      title = line.replace(/^##\s*/, "").replace(/\s*$/, "");
      count = 0;
    } else if (title) {
      count++;
    }
  }
  close();
}

// ── Звіт ──────────────────────────────────────────────────────────────────

const weight = docs.reduce((sum, file) => sum + statSize(file), 0);
const ghCount = records.filter((r) => r.place === "github").length;
const dbCount = records.filter((r) => r.place === "database").length;

if (errors.length) {
  console.error("✗ Документація не пройшла перевірку:\n");
  for (const e of errors) console.error(`  ${e}`);
  console.error(
    "\nВиправлення: завеликий документ — поділи на теми (або, якщо поділити справді ніяк,\n" +
      "додай йому право в BUDGET_RIGHTS із причиною); файл за межею редагування — поділи на теми\n" +
      "(поділ попереду — познач у EDIT_LIMIT_DEBT із причиною); невідомий код — додай запис у\n" +
      "базі й перегенеруй `node scripts/kb.mjs registry`; API — `npm run doc:api`; мертвий шлях,\n" +
      `§ чи згадка про видалений документ — прибери або заміни кодом (${SECTIONS_DOC} і RULE-14).\n`,
  );
  process.exitCode = 1;
} else {
  if (warnings.length) {
    console.log("⚠ Попередження (не блокує):");
    for (const w of warnings) console.log(`  ${w}`);
    console.log("");
  }
  console.log(
    `✓ Документація: файлів ${docs.length}, найбільший ${sizes[0].lines} рядків ` +
      `(${sizes[0].file}); разом ${(weight / 1024).toFixed(1)} KB; реєстр — ${records.length} ` +
      `записів (GitHub ${ghCount}, база ${dbCount}); мертвих посилань 0, мертвих шляхів 0, ` +
      `згадок про видалені docs 0, невідомих кодів 0, API-секцій ${apiSections.length} ` +
      `(≤ 8 KB), § без дому 0; за межею редагування — ${Object.keys(EDIT_LIMIT_DEBT).length} у боргу.`,
  );
}

// ── дрібні хелпери ────────────────────────────────────────────────────────

function statSize(rel) {
  try {
    return statSync(join(ROOT, rel)).size;
  } catch {
    return 0;
  }
}

function statSafeAbs(abs) {
  try {
    statSync(abs);
    return true;
  } catch {
    return false;
  }
}

/** § вважається адресованим, якщо є він сам або його розділ (батько/нащадок). */
function covered(ref, set) {
  if (set.has(ref)) return true;
  for (const known of set) {
    if (known.startsWith(ref + ".") || ref.startsWith(known + ".")) return true;
  }
  return false;
}
