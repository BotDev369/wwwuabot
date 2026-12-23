# Knowledge base

**Owner of fact:** how to read and publish the internal knowledge base. Product rules stay in
`PROJECT_RULES.md` and `docs/`; anything that is knowledge rather than a rule lives in the base.

The base is private: D1 `wwwuabot-kb-db` + worker `kb`. It is the source of truth.
`.local/kb/` is only a cache — one command rebuilds it.

## Records, not files

A **record** is one thing an agent reads at once. It has a stable id — a code `DOMAIN-NN`
(`GATE-01`, `API-01`, `RULE-22`) or `n-…` for records created in the admin panel. A record has
`title`, `body`, `body_bytes`, `kind` (`fact` / `plan` / `process`), `focus`, `place`
(`github` / `database`), `parent_id` and `position` for the tree.

Tables: `knowledge` (records), `knowledge_label` (field + value: `about`, `doc`, `file`, `group`),
`knowledge_fts` (FTS5), `knowledge_cache` (one row `id = 'all'` — the page reads it),
`knowledge_revision` (history), `knowledge_link` (`kb:CODE` mentions), `knowledge_alias`
(old code → current), `knowledge_snapshot` (export receipts).

`about` is what a record relates to: `whole-project`, `bot`, `platform`, `admin`, `api`.
One record can have several values; `whole-project` is never mixed with the others.

## Reading

```bash
node scripts/kb.mjs search "деплой доказ"   # prefix FTS over title, body, labels
node scripts/kb.mjs get OPS-03             # one record; `get A B C` — up to 12 at once
node scripts/kb.mjs codes                  # records from D1
node scripts/kb.mjs export                 # rebuild .local/kb/sections/ + INDEX.md + MAP.md
```

Search and read go through the worker HTTP API (`KB_URL`/`KB_TOKEN` in `.local/kb.env`, never in
the repo). A code is an address: `search GATE-01` returns it first, exact.

## Reading and editing in the admin panel

The admin panel reads and edits the base at `/#/docs`. The browser never holds `KB_TOKEN`: it calls
`api-dev`, and `api-dev` calls the worker `kb` over a **service binding**.

```
GET    /api/admin/kb/knowledge           # records with labels and filters
POST   /api/admin/kb/knowledge           # new record
GET    /api/admin/kb/knowledge/all       # the page cache row
GET    /api/admin/kb/knowledge/facets    # filter values and their counts
GET    /api/admin/kb/knowledge/<id>      # one record with its body
PUT    /api/admin/kb/knowledge/<id>      # change a record
DELETE /api/admin/kb/knowledge/<id>      # delete a record
```

The controller is `api-dev/src/controllers/kb-admin.controller.ts`, the routes are in
`api-dev/src/routes/kb.ts`. The reply of `kb` goes back unchanged, so the panel cannot show text the
base does not have. The worker rebuilds `knowledge_fts` and `knowledge_cache` after every change.

Two parts make the route work, and both are needed:

- **Binding `KB`** — `[[services]] binding = "KB"` with `service = "kb"` in `api-dev/wrangler.toml`.
  It is already in the file; there is nothing to set by hand.
- **Secret `KB_TOKEN`** — a Cloudflare Secret on the worker **`api-dev`**, with the same value as
  `KB_TOKEN` in `.local/kb.env` (the token that `kb-deploy.mjs` set on the worker `kb`).

Without either one the routes answer `503 {"error":"kb_unavailable"}`; a network failure to `kb`
answers `502 {"error":"kb_unreachable"}`. To change the token, set it on `kb` and on `api-dev`
together — one token, two workers.

## Checking the base

```bash
npm run kb:stale                 # or: node scripts/kb.mjs stale
```

One command answers whether the base is consistent: records against `knowledge_fts` rows, against
the `knowledge_cache` row and its ids, `place` and `kind` inside the dictionary, `about` labels
only from the five values with `whole-project` never mixed, no label for a missing record. Exit
code is 1 when anything differs; a clean run prints one line.

It is a build step, not a habit: the `checks-kb` job in `.github/workflows/deploy.yml` runs
`npm run kb:stale` with the Cloudflare secrets. Without the token the step is skipped, not failed —
in a fork PR and in a local `verify` alike.

## Restoring

```bash
node scripts/kb.mjs snapshot                 # records + labels + links + aliases + manifest
node scripts/kb.mjs restore [snapshot-id]    # replay latest (or named) into an empty database
```

`restore` creates the schema, then writes records, labels, links, aliases, the FTS index and the
cache row. It targets the database named in `KB_D1_NAME` (default `wwwuabot-kb-db`), so a restore is
rehearsed on an empty temporary database first — that is how the snapshot is proven to be a real
backup, not a hope:

```bash
KB_D1_NAME=kb-restore-probe node scripts/kb.mjs restore 20261222T201315-manual
```

A restore replaces the target completely. Because that wipes whatever else is there, a non-empty
target is refused unless you pass `--force`; the rehearsal below needs neither, since its database
is empty. Snapshots are stored twice: R2 `kb/export/<id>/` and `.local/kb/export/<id>/`; `restore`
reads the local copy first and falls back to R2. Revisions are not in a snapshot — they record past
changes, not current state.

### Proving the backup

```bash
npm run kb:verify                 # newest snapshot; or: npm run kb:verify <snapshot-id>
```

This is the repeatable rehearsal: it creates a throwaway D1, restores the snapshot into it and asks
both databases the same questions — record ids and places, labels, FTS hits for fixed queries,
revision/link/alias counts and the cache row. Any difference fails the command (exit 1), and the
temporary database is deleted even then. The live base is only read.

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
and must not depend on a network call. Record bodies are never committed: the repository is public.
