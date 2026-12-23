-- Схема бази знань D1 `wwwuabot-kb-db` (застосована міграцією 2026-12-22).
-- Один тип запису `knowledge` замість `kb_section` / `kb_node` / старої форми.
-- Місце живе у стовпці `place` (github / database), а «стосується» —
-- у мітках `knowledge_label` (множинний вибір, 5 значень).
-- Усі інструкції ідемпотентні: `node scripts/kb.mjs schema` можна повторювати.

-- ── Єдиний запис знань ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS knowledge (
  id TEXT PRIMARY KEY,              -- стабільний код (RULE-01) або n-… для створених у адмінці
  parent_id TEXT,                   -- батько в дереві (NULL = корінь)
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  body_bytes INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'fact', -- fact / plan / process
  focus INTEGER NOT NULL DEFAULT 0,  -- 1 = у фокусі
  place TEXT NOT NULL DEFAULT 'database', -- github / database
  position INTEGER NOT NULL DEFAULT 0,    -- порядок серед братів у дереві
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_knowledge_parent ON knowledge (parent_id, position);
CREATE INDEX IF NOT EXISTS idx_knowledge_place ON knowledge (place, updated_at);
CREATE INDEX IF NOT EXISTS idx_knowledge_kind ON knowledge (kind, updated_at);
CREATE INDEX IF NOT EXISTS idx_knowledge_focus ON knowledge (focus, updated_at);

-- ── Мітки: поле + значення (множинний вибір) ──────────────────────────────
-- «стосується» має 5 значень: whole-project / bot / platform / admin / api.
CREATE TABLE IF NOT EXISTS knowledge_label (
  record_id TEXT NOT NULL,
  field TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (record_id, field, value)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_label_field
  ON knowledge_label (field, value, record_id);

-- ── Пошук: один FTS ─────────────────────────────────────────────────────────
CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_fts USING fts5(
  id UNINDEXED,
  title,
  body,
  labels,
  tokenize = 'unicode61 remove_diacritics 2'
);

-- ── Знімок усіх записів одним рядком (кеш) ─────────────────────────────────
CREATE TABLE IF NOT EXISTS knowledge_cache (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  records INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

-- ── Ревізії (історія змін) ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS knowledge_revision (
  code TEXT NOT NULL,
  rev INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (code, rev)
);

-- ── Зв'язки між записами (kb:CODE у тілі) ──────────────────────────────────
CREATE TABLE IF NOT EXISTS knowledge_link (
  from_code TEXT NOT NULL,
  to_code TEXT NOT NULL,
  PRIMARY KEY (from_code, to_code)
);

-- ── Аліаси кодів (перенаправлення) ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS knowledge_alias (
  alias TEXT PRIMARY KEY,
  code TEXT NOT NULL
);

-- ── Знімки бази (відновлення) ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS knowledge_snapshot (
  id TEXT PRIMARY KEY,
  sections INTEGER NOT NULL,
  bytes INTEGER NOT NULL,
  r2_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);
