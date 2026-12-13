# Knowledge base

**Owner of fact:** how to read and publish the internal knowledge base. Product rules stay in
`PROJECT_RULES.md` and `docs/`; anything that is knowledge rather than a rule lives in the base.

The base is private: D1 `wwwuabot-kb-db` + R2 `wwwuabot-kb` + worker `kb`. It is the source of
truth. `.local/kb/` is only a cache — one command rebuilds it.

## Sections, not files

A **section** is one thing an agent reads at once. Each section has a stable code `DOMAIN-NN`
(`GATE-01`, `API-01`, `OPS-03`). Domains: `RULE`, `DATA`, `API`, `UI-COLOR`, `GATE`, `SHOP`,
`SPEND`, `OPS`. A section body is at most 8 KB inline; 8–12 KB moves to R2 (`kb/sec/<code>/<rev>.md`)
and the row keeps only a pointer. Above 12 KB the section is split.

Tables: `kb_doc`, `kb_section`, `kb_revision` (every publish, append-only), `kb_alias` (old code →
current), `kb_link` (`kb:DATA-07` mentions), `kb_snapshot` (export receipts), `kb_fts` (FTS5).

## Reading

```bash
node scripts/kb.mjs search "деплой доказ"   # prefix FTS over title, body, tags
node scripts/kb.mjs get OPS-03             # one section; `get A B C` — up to 12 at once
node scripts/kb.mjs codes                  # the code registry
node scripts/kb.mjs export                 # rebuild .local/kb/sections/ + INDEX.md + MAP.md
```

Search and read go through the worker HTTP API (`KB_URL`/`KB_TOKEN` in `.local/kb.env`, never in
the repo). A code is an address: `search GATE-01` returns it first, exact.

## Reading in the admin panel

The admin panel reads the base at `/#/docs`. The browser never holds `KB_TOKEN`: it calls `api-dev`,
and `api-dev` calls the worker `kb` over a **service binding**.

Three read-only routes under the admin gate:

```
GET /api/admin/kb/docs              # documents with section codes
GET /api/admin/kb/search?q=…        # FTS search, q shorter than 2 → 400
GET /api/admin/kb/section/<code>    # one section with its body
```

The controller is `api-dev/src/controllers/kb-admin.controller.ts`, the routes are in
`api-dev/src/routes/kb.ts`. The reply of `kb` goes back unchanged, so the panel cannot show text the
base does not have. The panel only reads: a document changes by import and `sync`, not in the panel.

Two parts make the route work, and both are needed:

- **Binding `KB`** — `[[services]] binding = "KB"` with `service = "kb"` in `api-dev/wrangler.toml`.
  It is already in the file; there is nothing to set by hand.
- **Secret `KB_TOKEN`** — a Cloudflare Secret on the worker **`api-dev`**, with the same value as
  `KB_TOKEN` in `.local/kb.env` (the token that `kb-deploy.mjs` set on the worker `kb`).

Without either one the routes answer `503 {"error":"kb_unavailable"}`; a network failure to `kb`
answers `502 {"error":"kb_unreachable"}`. To change the token, set it on `kb` and on `api-dev`
together — one token, two workers.

## Publishing

Author a file with front matter in `.local/kb/src/`, then publish:

```bash
node scripts/kb.mjs sync                   # pushes .local/kb/src/*.md, takes a snapshot
```

Importing an existing document keeps its text verbatim — sections are cut at `##`, merged while
under 7 KB, and a block over 10 KB is split at `###`, then at paragraphs:

```bash
node scripts/kb-import.mjs docs/TOKENS.md --doc tokens --domain UI-COLOR --tags "токени,колір"
```

Codes are `PREFIX-NN` where the prefix is the domain's first word (`UI-COLOR` → `UI-07`). Section N
of a document keeps the code it already has in D1, so re-importing never renumbers what agents cite.
The prefix counter is seeded from D1 **and** from `.local/kb/src/`, so importing document after
document in separate runs cannot hand out the same code twice.

Re-importing a **shorter** document removes the sections it no longer has: a tail left in the base
would answer searches with text the owner already deleted. Removed lines lose their row, FTS entry,
links and aliases; `kb_revision` keeps them as history, because history is evidence of change, not
current state. A whole document goes away the same way:

```bash
node scripts/kb-import.mjs --remove <doc-id>     # sections + doc row; revisions stay
```

Knowledge that has no file in git — an idea list, a plan — is published the same way and marked
`--local`: the section header says `status: local` and carries no `owner`.

```bash
node scripts/kb-import.mjs .local/PLAN.md --doc plan --domain OPS --local
```

`kb:stale` skips such a document and prints it as a count: the base knows it is local, not that
it lost its file. A document with a file and no `status` line stays `active` and is compared.

`sync` refuses a repeated code, a body over 12 KB and a missing `code`/`doc`/`domain`/`title`.
A batch of 10+ sections requires a snapshot younger than 7 days; `sync` takes one before the batch
when there is none. Every publish appends `kb_revision`, so no edit is ever lost. Snapshots are
stored twice: R2 `kb/export/<id>/sections.jsonl` and `.local/kb/export/<id>/`.

## Checking for drift

A document changes in git far more often than anyone re-imports it, and a stale base keeps
answering with text the owner already rewrote. One command answers whether the base still matches
the repo:

```bash
npm run kb:stale                 # or: node scripts/kb.mjs stale
```

It cuts every owned file with the same code the importer uses (`scripts/lib/kb-split.mjs`) and
compares each section's body hash and heading with D1, so it names *what* changed, not just that
something did. Four kinds of drift are told apart, because they need different answers:

```
Текст у файлі інший, ніж у базі:
  docs/ICONS.md: розділ 2 «Знаки: один знак = одне значення» — тіло в файлі інше (UI-44)

Текст той самий, межі розділів інші:
  docs/COLLECTIONS.md (collections, DATA): 5 розділів у файлі, 3 у базі — текст той самий

Текст у базі обривається — файл довший:
  docs/GAMES.md (games, DATA): у базі 1 розділів, у файлі 2 — початок збігається

Файл є, у базі його немає:
  docs/NEW.md: у базі немає — спершу node scripts/kb-import.mjs docs/NEW.md

Розійшлися 2 з 105 документів бази:
  текст змінено — 1, розкладка інша — 0, обірвано в базі — 1
```

**Text changed** is an edit to read. **Same text, other cuts** and **base stops early** are not
content problems: re-importing moves the document onto the current splitter and appends what never
made it in, keeping the codes of the sections that already exist. A **missing file** means a doc
row with nothing behind it — `node scripts/kb-import.mjs --remove <doc-id>`.

The command reads only: nothing is published until you re-import and `sync`.

It is a build step, not a habit: the `checks-kb` job in `.github/workflows/deploy.yml` runs
`npm run kb:stale` with the Cloudflare secrets, so a document edited without a re-import turns
`Deploy` red. Without the token the step is skipped, not failed — in a fork PR and in a local
`verify` alike. Exit code is 1 when
anything differs, so it can gate a check; a clean run prints one line. `docs/KB.md` itself is
deliberately not in the base — it is the instruction for the base, not knowledge inside it.

## Restoring

```bash
node scripts/kb.mjs snapshot                 # sections + docs + links + manifest, to R2 and .local
node scripts/kb.mjs restore [snapshot-id]    # replay latest (or named) into an empty database
```

`restore` creates the schema, then writes documents, sections, the FTS index and links. It targets
the database named in `KB_D1_NAME` (default `wwwuabot-kb-db`), so a restore is rehearsed on an empty
temporary database first — that is how the snapshot is proven to be a real backup, not a hope:

```bash
KB_D1_NAME=kb-restore-probe node scripts/kb.mjs restore 20261208T125851-manual
```

A restore replaces the target completely — sections, documents and links, not just the codes the
snapshot happens to contain. Because that wipes whatever else is there, a non-empty target is
refused unless you pass `--force`; the rehearsal below needs neither, since its database is empty.

It reads from `.local/kb/export/<id>/` and falls back to R2 `kb/export/<id>/`, so it works after the
local cache is gone. Snapshots taken before documents and links were split out still restore: doc
rows are rebuilt from sections and links from `kb:` mentions. Revisions are not in a snapshot — they
record past publishes, not current state.

### Proving the backup

```bash
npm run kb:verify                 # newest snapshot; or: npm run kb:verify <snapshot-id>
```

This is the repeatable rehearsal: it creates a throwaway D1, restores the snapshot into it and asks
both databases the same questions — section codes, per-domain counts, FTS hits for fixed queries,
link count and the byte size of bodies kept in R2. Any difference fails the command (exit 1), and
the temporary database is deleted even then. The live base is only read, so the check is safe to run
before trimming `docs/`.

## Infrastructure

```bash
node scripts/kb.mjs schema      # DDL from kb/schema.sql
node scripts/kb-deploy.mjs      # uploads kb/worker/src over the REST API, sets KB_TOKEN
```

`kb-deploy.mjs` needs `CLOUDFLARE_API_TOKEN` and reports the `workers.dev` URL; it writes `KB_URL`
and `KB_TOKEN` to `.local/kb.env`. Worker source: `kb/worker/src/index.mjs`. Schema: `kb/schema.sql`.

There are no public routes: every request needs `Authorization: Bearer <KB_TOKEN>`, and the
comparison is constant-time.

## What does not belong here

Rules, prohibitions and conventions stay in `PROJECT_RULES.md` and `docs/` — they are read on every task
and must not depend on a network call. Section bodies are never committed: the repository is public.
