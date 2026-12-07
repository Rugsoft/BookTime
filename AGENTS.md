# BookTime — Agent Instructions

BookTime is a local-first reading timer app (Vite + React + TypeScript,
Tailwind, Dexie, Vitest). The MVP is mostly built; work done here is
usually small, scoped changes on top of a green test baseline.

## Before touching code

Treat this repo as a Superpowers project. When the request is
non-trivial, follow the skill-driven workflow before writing anything:

- New feature, change of behavior, or unclear intent → invoke
  `superpowers:brainstorming` first.
- Bug or regression → invoke `superpowers:systematic-debugging` first.
- After a design or plan exists → implement with
  `superpowers:writing-plans` + `superpowers:test-driven-development`,
  and review with `superpowers:requesting-code-review` /
  `superpowers:verification-before-completion`.

Prefer the smallest skill that fits the task; if unsure, start with
`superpowers:using-superpowers`.

## Where the skills live

The Superpowers skills are **not in this repository**. They come from the
global install on this machine:

- `~/.agents/skills/` — where Freebuff actually reads them from, for every
  project on this computer.
- Install or refresh: `npx skills add obra/superpowers -g --skill '*' -y --copy`.
- `.agents/skills/` inside the project is listed in `.gitignore`: it is a
  disposable local copy, it does **not** travel with the repo, and it is
  never the source of truth. A fresh clone has no skills until the global
  install exists.

If `~/.agents/skills/` is missing (fresh machine, another user, CI), run
the install command first — this file only says *when* to use the skills,
it does not install them.

## What this repo already enforces

- Tests first on domain logic: `src/domain/*`, `src/infrastructure/*`.
  Run `npm test` before declaring a change done.
- Timers are computed from `Date.now()` deltas, not from `setInterval`
  alone, so they stay accurate when the tab is backgrounded or the screen
  locks.
- No auth, no cloud sync in MVP. Local-only, IndexedDB via Dexie.

## Scope notes

If a request would touch product scope beyond what is already defined in
`BOOKTIME_DEFINITION.md` or `BOOKTIME_ROADMAP.md`, treat it as a planning
conversation, not an implementation task.
