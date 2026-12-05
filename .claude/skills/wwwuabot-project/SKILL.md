---
name: wwwuabot-project
description: >-
  Project rules for the wwwuabot repository (bot, API, platform Mini App, admin,
  shared packages). Use before any edit, review or deploy, and whenever an
  installed vendor skill (Cloudflare, Telegram, React, security) may conflict
  with project rules. AGENTS.md and docs/ are the only source of truth; this
  skill points to them and never overrides them.
---

# WWWUABOT: project rules first

**Precedence.** `AGENTS.md` → `docs/` → this skill → any installed vendor skill.
A vendor skill is a reference for an external API or a review checklist. If its
advice contradicts the project, the project wins. Do not restate project rules
from a vendor skill; follow the owner document.

## Read before work

1. `AGENTS.md` — fully, before the first edit.
2. `docs/DOC_MAP.md` — the route for the task, then the owner document it names.
3. `docs/SKILLS.md` — before installing or invoking an external skill.

## Non-negotiables

Details and reasons live in `AGENTS.md`; this is only the short list an agent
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
- **Done means proof:** green `npm run verify`, then commit, push `main`, and a
  green `Deploy`. A local green build alone is not done.

## External skills

Vendor skills are reference, not authority. Design-taste and process-framework
skills are not installed on purpose. A new skill enters only with a row, a
pinned commit and a licence check in `docs/SKILLS.md`.
