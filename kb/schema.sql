-- Knowledge base schema — D1 `wwwuabot-kb-db`. Applied by `node scripts/kb.mjs schema`.
-- The unit of storage is a section, not a file: one section is what an agent
-- reads in one go, so it is what gets a stable code (e.g. GATE-01) and a FTS row.

CREATE TABLE IF NOT EXISTS kb_doc (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  domain TEXT NOT NULL,
  owner_file TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kb_section (
  code TEXT PRIMARY KEY,
  doc_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  body_bytes INTEGER NOT NULL,
  hash TEXT NOT NULL DEFAULT '',
  r2_key TEXT,
  section_no INTEGER NOT NULL DEFAULT 1,
  tags TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_kb_section_doc ON kb_section (doc_id, section_no);

CREATE TABLE IF NOT EXISTS kb_revision (
  code TEXT NOT NULL,
  rev INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (code, rev)
);

CREATE TABLE IF NOT EXISTS kb_alias (
  alias TEXT PRIMARY KEY,
  code TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kb_link (
  from_code TEXT NOT NULL,
  to_code TEXT NOT NULL,
  PRIMARY KEY (from_code, to_code)
);

CREATE TABLE IF NOT EXISTS kb_snapshot (
  id TEXT PRIMARY KEY,
  sections INTEGER NOT NULL,
  bytes INTEGER NOT NULL,
  r2_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Standalone FTS5 table (its own copy, not external-content): D1 allows plain
-- INSERT/DELETE here, so `sync` owns the index and no triggers can drift.
CREATE VIRTUAL TABLE IF NOT EXISTS kb_fts USING fts5(
  code UNINDEXED,
  title,
  body,
  tags,
  tokenize = 'unicode61 remove_diacritics 2'
);
