# Per-book Reading Days (override of the global schedule) — Design

**Status:** proposed, awaiting approval
**Date:** 2026-12-08
**Related:** `BOOKTIME_ROADMAP.md` Tier 2 — Configurable Reading Days

## Intent and why

The global weekday schedule shipped in `feat/configurable-days` answers "which
days do I usually read?" It is one answer for the whole library. Readers,
however, keep several books in `reading` at once, and their rhythms differ: a
commute book read Monday to Friday and a doorstop read only on weekends.

With a single global schedule, one of those books always gets the wrong goal.
Picking weekdays makes the weekend book look like it has five slots a week it
never uses (goal too low, target date missed); picking "every day" makes the
commute book look like it reads on days it does not (goal too low again, but
for the other book). The workaround — flipping the global whenever the reader
opens the other book — is worse than the problem.

A per-book override makes the planner's core promise ("a realistic daily
goal") hold for the multi-book case the product already supports.

## Goals

- A book can carry its own weekday schedule; when it does, every goal for that
  book uses it, everywhere the plan is shown.
- A book without an override follows the global schedule, including later
  changes to it.
- Turning the override off restores the global behaviour without leaving stale
  days behind.
- Old backups keep importing; new backups keep the override.
- No new dependency, no Dexie schema version bump, no `BACKUP_VERSION` bump.

## Non-goals

- Per-book schedules for past sessions, stats or streaks — those stay
  calendar-based; only the plan is affected.
- Cloud sync or accounts.
- Any change to the settings card's behaviour or copy.

## Constraints

- `calculateDailyGoal` and `countActiveReadingDays` stay pure and take the
  weekday list as an argument; no domain module reads storage or IndexedDB.
- Weekdays are `0 = Sunday … 6 = Saturday`, matching `Date#getDay()`.
- An empty schedule must never reach the planner as a real schedule: it means
  "no override", and the planner still treats a fully empty input as every
  day, so a goal can never divide by zero.
- The planner, backup and repository layers require Vitest coverage written
  first. The repo has no jsdom/Testing Library, so UI behaviour is verified in
  the browser against the dev server.

## Approaches

### A. Per-book override in the book's plan editor (chosen)

Add `Book.readingDays?: number[]` (`undefined` = follow global). A single
`resolveReadingDays(bookDays, globalDays)` in `src/domain/readingDays.ts`
decides which list a book uses. The existing "Ajustar tiempo" panel in the
library becomes the plan editor and gains a "Días de lectura" row: **Usar
horario global** (default) or a seven-day picker seeded from the resolved days.
The add form stays as it is.

Cost: one domain module, one optional model field, parser and repository
support, one extracted picker component, two call sites (`TimerPage`,
`LibraryPage`) switched to the resolver. Roughly 350 lines including tests.

Trade-off: a book created with an unusual rhythm needs one extra click after
saving. In exchange the add form does not grow a control most books never need,
and the schedule lives next to the remaining time and target date it belongs
with.

### B. Per-book override in the add form too (adopted after the editor)

Same model, plus a Global / Personalizado row in the add form using the same
shared picker. Initially deferred to keep the add form short, then adopted
once the plan editor shipped: a new book can now be created on its own
schedule (and the live goal preview uses those days), while books on the
global schedule still store no field. `createBook` normalizes the list and
omits it when empty, exactly like `updateBookPlan`.

### C. Keep the global schedule only (rejected)

Zero cost, but it fails exactly the multi-book reader the product targets and
keeps the "flip the global back and forth" workaround. The roadmap already
named "per-book or global" as the feature's shape; this design closes that
gap rather than reopening it.

## Decision

Approach A, with B's add-form row added afterwards. Scope is a per-book
override edited where the plan is already edited — and now also chosen at
creation time — backed by a pure resolver and an optional model field that
survives backups.

## Data model

```ts
export interface Book {
  // ...
  /** Override of the global reading schedule; undefined follows it. */
  readingDays?: number[];
}
```

Dexie stores plain objects: `readingDays` is not indexed, so the schema stays
at version 1.

Backup: `readingDays` is optional and validated when present. A backup without
it produces a book without it (global schedule). New exports include it. An
older build reading a newer backup ignores the unknown field, because
`parseBook` builds an explicit object. `BACKUP_VERSION` stays at 1.

Invalid values (not a list, a day outside 0–6, a non-integer) are rejected with
`BackupError`, consistent with every other field in the parser. Duplicates are
normalized away, and an empty list is stored as "no override" rather than as an
error.

## Behaviour rules

- `resolveReadingDays(bookDays, globalDays)`:
  1. normalize `bookDays`; if it has at least one valid day, that is the answer;
  2. otherwise normalize `globalDays`; if it has at least one valid day, that
     is the answer;
  3. otherwise `undefined`, which the planner reads as every day.
- A book's override is independent of the global setting: changing the global
  moves every book without an override and no book with one.
- Turning off the last custom day is prevented in the picker (`requireOne`),
  mirroring the settings card, so a saved override always has at least one day.
- "Usar horario global" writes `readingDays: undefined`, which Dexie removes
  from the stored object.

## UI

Library, edit panel ("Ajustar plan", previously "Ajustar tiempo"):

```
Horas   Min   Día X
[ 5 ]   [ 30 ] [ 2026-12-17 ]

Días de lectura        [ Usar horario global ]
                       L M X J V S D
                       [Cancelar] [Guardar ajuste]
```

- The row shows the global days read-only with "Usando el horario global"
  when the book has no override; switching to custom seeds the picker from the
  resolved days.
- The card's goal line gains "· días del libro" when the book overrides, so a
  different goal is explainable at a glance.
- A shared `WeekdayPicker` renders the seven buttons for both the settings card
  and the book panel (same `aria-pressed`, `aria-label`, disabled-last-day
  behaviour).

## Testing

- `src/domain/readingDays.test.ts`: normalization (filter, dedupe, sort), and
  the resolver's three branches including invalid overrides and the fully empty
  case.
- `src/infrastructure/readingRepository.test.ts` also covers `createBook`:
  normalized schedule, no field by default and invalid days dropped.
- `src/domain/backup.test.ts`: override read, empty treated as absent, non-list
  and out-of-range rejected, round-trip preserved.
- `src/infrastructure/readingRepository.test.ts`: `updateBookPlan` stores a
  normalized schedule and clears it when no days are passed.
- Browser: global Mon–Fri with two books, one set to weekends; goals differ,
  survive a reload, and the override clearing restores the global goal.
- `npm test` and `npm run typecheck` must be green before each commit.

## Open questions

None. The add form reuses `WeekdayPicker` and passes `readingDays` to
`createBook`; neither the model nor the resolver changed for it.
