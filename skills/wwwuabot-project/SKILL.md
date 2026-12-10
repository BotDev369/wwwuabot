---
name: wwwuabot-project
description: >-
  Project rules for the wwwuabot repository (bot, API, platform Mini App, admin,
  shared packages). Use before any edit, review or deploy, and whenever an
  another skill in skills/ (platform knowledge, visual lens) may conflict
  with project rules. docs/PROJECT_RULES.md and docs/ are the only source of truth; this
  skill points to them and never overrides them.
---

# WWWUABOT: project rules first

**Precedence.** `docs/PROJECT_RULES.md` → `docs/` → this skill → any installed vendor skill.
A vendor skill is a reference for an external API or a review checklist. If its
advice contradicts the project, the project wins. Do not restate project rules
from a vendor skill; follow the owner document.

## Read before work

1. `docs/PROJECT_RULES.md` — fully, before the first edit.
2. `docs/DOC_MAP.md` — the route for the task, then the owner document it names.
3. `docs/SKILLS.md` — before installing or invoking an external skill.

## Non-negotiables

Details and reasons live in `docs/PROJECT_RULES.md`; this is only the short list an agent
must not lose while loading another skill.

- **One theme colour** for header, footer and canvas of every screen. No screen
  or section gets its own background, gradient or white band.
- **No emoji in UI** — icons only. No native `alert` / `confirm` / `prompt`.
- **D1 only through the registry** in `packages/shared/src/database/tables.ts`:
  no own `CREATE TABLE`, no column added in reaction to a SQLite error, no
  `SELECT *` on `users` outside a single row by key.
- **Identity only from signed Telegram `initData`**; admin only via the
  `admin_session` cookie. No secret in a header, query or client code.
- **REST endpoints only in `api-dev/`**; both web shells stay thin.
- **One brick, not a private class.** Shared code goes to `packages/shared/` or
  `packages/ui/`; a class rendered by shared code is styled in shared styles.
- **No monoliths.** Component renders; hook holds state and logic; helpers stay
  pure. File limits are printed by `npm run check:quality`.
- **Mobile first.** Visual checks are 390×844 (360 narrow) inside the Telegram
  Android frame; a desktop screenshot proves nothing.
- **A repeated input creates no second effect.** Telegram delivers at least once
  with the same `update_id`; a client can retry a POST. Every external entry
  point needs a provider or client key, and a check-then-insert pair is not a
  limit. `docs/IDEMPOTENCY.md`.
- **A third-party answer is data, not truth.** A `200` from Telegram is not
  delivery to the human; profile fields, callback data and vendor error text are
  untrusted strings: validate the shape, escape before HTML, never `eval` or
  `innerHTML`. Observable behaviour of our API is a contract for the old Mini
  App still in people's hands. `docs/EXTERNAL.md`.
- **A screen is a template, not a canvas.** Name the archetype and the ordered
  sections before the first line of markup; one section step, one `h1`, one
  primary action. `docs/SCREEN_TEMPLATE.md`.
- **Done means proof:** green `npm run verify`, then commit, push `main`, and a
  green `Deploy`. A local green build alone is not done.

## Skills

All skills live in `skills/`, one folder per skill, written by us and read by
any agent: no `.claude/`, `.cursor/` or other agent-named folders, no copied
vendor sets, no scripts or hooks. A skill is knowledge and a checklist, never
an authority. A new skill enters only with a row in `docs/SKILLS.md` and the
admission threshold met (source, history, licence), and its text is rewritten
in our own words.
