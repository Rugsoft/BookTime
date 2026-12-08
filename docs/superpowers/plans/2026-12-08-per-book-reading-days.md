# Per-book Reading Days Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a single book carry its own reading-weekday schedule that overrides the global one in every daily-goal calculation.

**Architecture:** `Book.readingDays?: number[]` holds the override (`undefined` = follow the global preference). A pure `resolveReadingDays(bookDays, globalDays)` in `src/domain/readingDays.ts` picks the list, and the three goal sites pass the resolved days into the unchanged `calculateDailyGoal`. The book's plan editor in the library is the only place that writes the override; the add form keeps using the global schedule.

**Tech Stack:** Vite + React 19 + TypeScript, Dexie 4, Zustand, Tailwind, Vitest (node environment, no jsdom).

**Spec:** `docs/superpowers/specs/2026-12-08-per-book-reading-days-design.md`

## Global Constraints

- Weekdays are `0 = Sunday … 6 = Saturday`, matching `Date#getDay()`.
- `calculateDailyGoal` and `countActiveReadingDays` stay pure; they receive the weekday list, they never read storage.
- A book schedule with no valid day means "no override", never an empty schedule.
- `BACKUP_VERSION` stays `1`; no Dexie schema version bump.
- Tests come first for `src/domain/*` and `src/infrastructure/*`; the UI has no unit tests in this repo and is verified in the browser.
- `npm test` and `npm run typecheck` must pass before every commit.
- Commit messages follow Conventional Commits with the Codebuff footer used in this repo.

## Review Focus

- A book whose override excludes the target date must still produce a finite goal (the planner's minimum of one day), not zero or `Infinity`.
- A backup from before this change must import with no override and keep following the global schedule.
- A backup with a malformed `readingDays` must fail validation instead of silently changing goals.
- Changing the global schedule must move every book without an override and no book with one.
- Clearing the override must remove the stored field, not leave an empty array that later reads as "custom with no days".

---

### Task 1: Domain reading-day helpers

**Files:**
- Create: `src/domain/readingDays.ts`
- Create: `src/domain/readingDays.test.ts`
- Modify: `src/infrastructure/readingSchedule.ts`
- Modify: `src/infrastructure/readingSchedule.test.ts:1-6`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `ALL_READING_DAYS: readonly [0, 1, 2, 3, 4, 5, 6]`
  - `normalizeReadingDays(days: readonly unknown[]): number[]`
  - `resolveReadingDays(bookDays: readonly number[] | undefined, globalDays: readonly number[]): number[] | undefined`

- [ ] **Step 1: Write the failing test**

```ts
// src/domain/readingDays.test.ts
import { describe, expect, it } from 'vitest';
import {
  ALL_READING_DAYS,
  normalizeReadingDays,
  resolveReadingDays,
} from './readingDays';

describe('normalizeReadingDays', () => {
  it('keeps real weekdays, sorted and deduplicated', () => {
    expect(normalizeReadingDays([5, 1, 1, 9, 2, '3', 2.5])).toEqual([1, 2, 5]);
  });

  it('returns an empty list when nothing valid remains', () => {
    expect(normalizeReadingDays([7, -1, 'mon'])).toEqual([]);
  });
});

describe('resolveReadingDays', () => {
  it('uses the book schedule when it has days', () => {
    expect(resolveReadingDays([0, 6], [1, 2, 3])).toEqual([0, 6]);
  });

  it('falls back to the global schedule without an override', () => {
    expect(resolveReadingDays(undefined, [1, 2, 3])).toEqual([1, 2, 3]);
  });

  it('falls back to the global schedule when the override is empty or invalid', () => {
    expect(resolveReadingDays([], [1, 2])).toEqual([1, 2]);
    expect(resolveReadingDays([9], [1, 2])).toEqual([1, 2]);
  });

  it('returns undefined when neither schedule has a valid day', () => {
    expect(resolveReadingDays(undefined, [])).toBeUndefined();
  });

  it('keeps the week in Date#getDay() order', () => {
    expect(ALL_READING_DAYS).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `npx vitest run src/domain/readingDays.test.ts`
Expected: FAIL — `Failed to resolve import "./readingDays"`.

- [ ] **Step 3: Implement `src/domain/readingDays.ts`**

```ts
/** 0 = Sunday … 6 = Saturday, matching `Date#getDay()`. */
export const ALL_READING_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export function normalizeReadingDays(days: readonly unknown[]): number[] {
  const unique = new Set<number>();
  for (const day of days) {
    if (typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6) {
      unique.add(day);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

export function resolveReadingDays(
  bookDays: readonly number[] | undefined,
  globalDays: readonly number[],
): number[] | undefined {
  const book = normalizeReadingDays(bookDays ?? []);
  if (book.length > 0) return book;

  const global = normalizeReadingDays(globalDays);
  return global.length > 0 ? global : undefined;
}
```

- [ ] **Step 4: Run the test and watch it pass**

Run: `npx vitest run src/domain/readingDays.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Point the infrastructure module at the domain helpers**

In `src/infrastructure/readingSchedule.ts`, delete the local `ALL_READING_DAYS` and `normalizeReadingDays` and import them:

```ts
import {
  ALL_READING_DAYS,
  normalizeReadingDays,
} from '@/domain/readingDays';
```

In `src/infrastructure/readingSchedule.test.ts`, import `ALL_READING_DAYS` from `@/domain/readingDays` and keep the other two imports from `./readingSchedule`.

- [ ] **Step 6: Run the full suite**

Run: `npm test`
Expected: all files pass (previous 113 tests plus 7).

- [ ] **Step 7: Commit**

```bash
git add src/domain/readingDays.ts src/domain/readingDays.test.ts src/infrastructure/readingSchedule.ts src/infrastructure/readingSchedule.test.ts
git commit -m "refactor(planner): move reading-day helpers into the domain"
```

---

### Task 2: Book field and backup validation

**Files:**
- Modify: `src/domain/models.ts:16-27`
- Modify: `src/domain/backup.ts:46-90`
- Test: `src/domain/backup.test.ts`

**Interfaces:**
- Consumes: `normalizeReadingDays` from Task 1.
- Produces: `Book.readingDays?: number[]`; `parseBackup` preserves and validates it.

- [ ] **Step 1: Write the failing tests**

Append to `src/domain/backup.test.ts` (inside a new `describe`):

```ts
describe('per-book reading days', () => {
  it('keeps a book schedule override through a round-trip', () => {
    const withSchedule: Book = { ...book, readingDays: [0, 6] };
    const parsed = parseBackup(JSON.stringify({ ...validBackup, books: [withSchedule] }));

    expect(parsed.books[0].readingDays).toEqual([0, 6]);
  });

  it('treats an empty schedule as no override', () => {
    const withEmpty: Book = { ...book, readingDays: [] };
    const parsed = parseBackup(JSON.stringify({ ...validBackup, books: [withEmpty] }));

    expect(parsed.books[0]).not.toHaveProperty('readingDays');
  });

  it('rejects a schedule that is not a list', () => {
    const bad = { ...book, readingDays: 'weekends' };

    expect(() =>
      parseBackup(JSON.stringify({ ...validBackup, books: [bad] })),
    ).toThrow(BackupError);
  });

  it('rejects a day outside Sunday to Saturday', () => {
    const bad = { ...book, readingDays: [0, 7] };

    expect(() =>
      parseBackup(JSON.stringify({ ...validBackup, books: [bad] })),
    ).toThrow(BackupError);
  });
});
```

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npx vitest run src/domain/backup.test.ts`
Expected: FAIL — the round-trip loses `readingDays` (and the rejection cases do not throw).

- [ ] **Step 3: Add the optional field to `Book`**

```ts
export interface Book {
  // ...
  /** Override of the global reading schedule; undefined follows it. */
  readingDays?: number[];
}
```

- [ ] **Step 4: Parse and validate it in `src/domain/backup.ts`**

Add a helper next to `optionalMinNumber`:

```ts
function optionalReadingDays(
  record: UnknownRecord,
  key: string,
): number[] | undefined {
  const value = record[key];
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) {
    throw new BackupError(`El campo "${key}" debe ser una lista de días.`);
  }
  for (const day of value) {
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 0 || day > 6) {
      throw new BackupError(`El campo "${key}" tiene un día no válido.`);
    }
  }
  const normalized = normalizeReadingDays(value);
  return normalized.length > 0 ? normalized : undefined;
}
```

In `parseBook`, read it and spread it like the other optional fields:

```ts
const readingDays = optionalReadingDays(value, 'readingDays');
// ...
...(readingDays !== undefined ? { readingDays } : {}),
```

Import `normalizeReadingDays` from `./readingDays`.

- [ ] **Step 5: Run the tests and watch them pass**

Run: `npx vitest run src/domain/backup.test.ts && npm test`
Expected: PASS, and the whole suite still green.

- [ ] **Step 6: Commit**

```bash
git add src/domain/models.ts src/domain/backup.ts src/domain/backup.test.ts
git commit -m "feat(backup): persist per-book reading days"
```

---

### Task 3: Repository writes the override

**Files:**
- Modify: `src/infrastructure/readingRepository.ts:39-55`
- Test: `src/infrastructure/readingRepository.test.ts`

**Interfaces:**
- Consumes: `Book.readingDays` and `normalizeReadingDays`.
- Produces: `updateBookPlan(bookId: string, remainingMinutes: number | undefined, targetDate: string | undefined, readingDays?: number[]): Promise<void>` — an omitted `readingDays` clears the override.

- [ ] **Step 1: Write the failing tests**

Add to `src/infrastructure/readingRepository.test.ts`:

```ts
import { updateBookPlan } from './readingRepository';

describe('updateBookPlan reading days', () => {
  it('stores a normalized schedule on the book', async () => {
    await updateBookPlan('book-1', 120, '2026-12-31', [6, 0, 6]);

    expect(books.update).toHaveBeenCalledWith(
      'book-1',
      expect.objectContaining({ readingDays: [0, 6] }),
    );
  });

  it('clears the override when no days are given', async () => {
    await updateBookPlan('book-1', 120, '2026-12-31');

    expect(books.update).toHaveBeenCalledWith(
      'book-1',
      expect.objectContaining({ readingDays: undefined }),
    );
  });
});
```

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npx vitest run src/infrastructure/readingRepository.test.ts`
Expected: FAIL — `readingDays` is not in the update payload.

- [ ] **Step 3: Extend `updateBookPlan`**

Add the fourth parameter and put the fields (including the override) in one `update` call:

```ts
export async function updateBookPlan(
  bookId: string,
  remainingMinutes: number | undefined,
  targetDate: string | undefined,
  readingDays?: number[],
): Promise<void> {
  const cleanMinutes = /* unchanged */;
  const cleanDays = normalizeReadingDays(readingDays ?? []);

  await db.books.update(bookId, {
    remainingMinutes: cleanMinutes,
    targetDate: targetDate?.trim() || undefined,
    readingDays: cleanDays.length > 0 ? cleanDays : undefined,
    ...(cleanMinutes === 0
      ? { status: 'completed' as BookStatus, completedAt: new Date().toISOString() }
      : {}),
  });
}
```

Dexie removes a key when its value is `undefined`, so "follow the global schedule" is stored as an absent field.

- [ ] **Step 4: Run the tests and watch them pass**

Run: `npx vitest run src/infrastructure/readingRepository.test.ts && npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/infrastructure/readingRepository.ts src/infrastructure/readingRepository.test.ts
git commit -m "feat(library): persist a book reading-day override"
```

---

### Task 4: Shared weekday picker

**Files:**
- Create: `src/ui/components/WeekdayPicker.tsx`
- Modify: `src/ui/pages/SettingsPage.tsx:16-25`, `:299-360` (the day buttons block)

**Interfaces:**
- Consumes: nothing.
- Produces: `WeekdayPicker({ days, onToggle, requireOne?, compact? })` — `days: readonly number[]`, `onToggle: (day: number) => void`, `requireOne?: boolean` disables the last pressed day, `compact?: boolean` uses 32px buttons instead of 40px.

- [ ] **Step 1: Implement the component**

Move the `WEEKDAYS` constant out of `SettingsPage.tsx` into this file and render the same seven buttons:

```tsx
const WEEKDAYS = [
  { day: 1, label: 'L', name: 'Lunes' },
  { day: 2, label: 'M', name: 'Martes' },
  { day: 3, label: 'X', name: 'Miércoles' },
  { day: 4, label: 'J', name: 'Jueves' },
  { day: 5, label: 'V', name: 'Viernes' },
  { day: 6, label: 'S', name: 'Sábado' },
  { day: 0, label: 'D', name: 'Domingo' },
] as const;
```

Each button keeps `aria-pressed`, `aria-label`, the `title` explaining the last-day lock, and `disabled` when `requireOne && active && days.length === 1`. Size: `compact ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm'`.

- [ ] **Step 2: Use it in the settings card**

Replace the inline `WEEKDAYS.map` block with:

```tsx
<WeekdayPicker days={activeWeekdays} onToggle={toggleWeekday} requireOne />
```

Delete the local `WEEKDAYS` and the now-unused `isLastActive` code. Keep the "Todos los días / N días por semana" summary line.

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck`
Expected: clean.

- [ ] **Step 4: Confirm the settings card still behaves in the browser**

Open `http://127.0.0.1:5173/#/settings`, turn one day off and on: `localStorage['booktime:readingDays']` follows, the summary updates, and the last remaining day is disabled.

- [ ] **Step 5: Commit**

```bash
git add src/ui/components/WeekdayPicker.tsx src/ui/pages/SettingsPage.tsx
git commit -m "refactor(settings): extract the weekday picker"
```

---

### Task 5: Book override in the plan editor and goal sites

**Files:**
- Modify: `src/ui/pages/LibraryPage.tsx:22-60`, `:196-260`, `:265-340` (card plan line, edit panel)
- Modify: `src/ui/pages/TimerPage.tsx` (the `dailyPlan` memo)

**Interfaces:**
- Consumes: `resolveReadingDays`, `WeekdayPicker`, `updateBookPlan(..., readingDays)`.
- Produces: no new exported API; the library card and the timer now use each book's resolved schedule.

- [ ] **Step 1: Library — resolve per book**

Replace `activeWeekdays` in the card's `calculateDailyGoal` call:

```tsx
const resolvedDays = resolveReadingDays(book.readingDays, activeWeekdays);
const plan =
  book.remainingMinutes !== undefined && book.targetDate
    ? calculateDailyGoal(book.remainingMinutes, book.targetDate, new Date(), resolvedDays)
    : null;
```

When `book.readingDays` is set, append "· días del libro" to the goal label.

- [ ] **Step 2: Library — edit the override**

Add `const [editReadingDays, setEditReadingDays] = useState<number[] | null>(null);` (`null` = use global). In `startEditing`:

```tsx
setEditReadingDays(book.readingDays ? [...book.readingDays] : null);
```

In `saveEdit`, pass it through:

```tsx
await updateBookPlan(bookId, h * 60 + m, editTargetDate || undefined, editReadingDays ?? undefined);
```

In the edit panel, under the three inputs, add a segmented pair plus the picker. `pill(active)` is the same pill styling used by the genre chips (`bg-tertiary text-on-tertiary` when active, outline otherwise):

```tsx
<div className="flex flex-wrap items-center gap-2">
  <span className="text-xs text-on-surface-variant">Días de lectura</span>
  <button
    type="button"
    aria-pressed={editReadingDays === null}
    onClick={() => setEditReadingDays(null)}
    className={pill(editReadingDays === null)}
  >
    Global
  </button>
  <button
    type="button"
    aria-pressed={editReadingDays !== null}
    onClick={() =>
      setEditReadingDays(
        (current) =>
          current ?? resolveReadingDays(undefined, activeWeekdays) ?? [...ALL_READING_DAYS],
      )
    }
    className={pill(editReadingDays !== null)}
  >
    Personalizado
  </button>
  {editReadingDays !== null && (
    <WeekdayPicker
      days={editReadingDays}
      onToggle={(day) =>
        setEditReadingDays((current) => {
          const days = current ?? activeWeekdays;
          const next = days.includes(day)
            ? days.filter((value) => value !== day)
            : [...days, day].sort((a, b) => a - b);
          return next.length > 0 ? next : current;
        })
      }
      requireOne
      compact
    />
  )}
</div>
```

When the book follows the global schedule, the row reads `Global` pressed plus the global day count (`Todos los días` or `N días por semana`). Choosing `Personalizado` seeds the picker from the resolved days. Rename the card action from "Ajustar tiempo" to "Ajustar plan".

Import `ALL_READING_DAYS` and `resolveReadingDays` from `@/domain/readingDays`, and `WeekdayPicker` from `@/ui/components/WeekdayPicker`.

- [ ] **Step 3: Timer — resolve the active book's schedule**

```tsx
const dailyPlan = useMemo(() => {
  if (!activeBook || activeBook.remainingMinutes === undefined || !activeBook.targetDate) {
    return null;
  }
  return calculateDailyGoal(
    activeBook.remainingMinutes,
    activeBook.targetDate,
    new Date(),
    resolveReadingDays(activeBook.readingDays, activeWeekdays),
  );
}, [activeBook, activeWeekdays]);
```

- [ ] **Step 4: Typecheck and run the suite**

Run: `npm run typecheck && npm test`
Expected: both clean/green.

- [ ] **Step 5: Commit**

```bash
git add src/ui/pages/LibraryPage.tsx src/ui/pages/TimerPage.tsx
git commit -m "feat(library): let a book override the reading schedule"
```

---

### Task 6: Browser verification and roadmap note

**Files:**
- Modify: `BOOKTIME_ROADMAP.md` (Tier 2 checklist)

**Interfaces:**
- Consumes: everything above; no code changes.
- Produces: verified behaviour and an updated checklist.

- [ ] **Step 1: Verify in the running app**

With the dev server on `http://127.0.0.1:5173/#/settings`:

1. Set the global schedule to Monday–Friday.
2. Book A (5h 30m, target in 11 days) shows the weekday goal.
3. In Book B's "Ajustar plan", choose **Personalizado** and enable only Saturday and Sunday; save.
4. Book B's goal uses the two weekend days; Book A's is unchanged; both survive a reload.
5. Clear Book B's override via **Usar horario global**: its goal returns to the weekday figure.
6. Confirm the last remaining custom day cannot be turned off.
7. Delete the test books and restore the global schedule to every day.

- [ ] **Step 2: Add the checklist line**

Under the Tier 2 table, next to the reading-days item:

```markdown
- [ ] Per-book schedule override for readers with different rhythms
```

Mark it `[x]` once Step 1 passes.

- [ ] **Step 3: Commit**

```bash
git add BOOKTIME_ROADMAP.md
git commit -m "docs(roadmap): note per-book reading-day overrides"
```

---

## Self-review

- Spec coverage: model (Task 2), resolver (Task 1), repository (Task 3), shared picker plus settings regression (Task 4), library editor and goal sites (Task 5), browser proof and roadmap (Task 6). Backup version decision is enforced by leaving `BACKUP_VERSION` untouched and tested in Task 2.
- The add form is deliberately untouched; the spec's non-goal is respected.
- Names are consistent across tasks: `normalizeReadingDays`, `resolveReadingDays`, `Book.readingDays`, `updateBookPlan(..., readingDays?)`, `WeekdayPicker({ days, onToggle, requireOne, compact })`.
- Review Focus items map to Task 1 (no valid day → `undefined`, planner's one-day minimum), Task 2 (old backup, malformed schedule), Task 5 (global change isolation, clearing the override).
