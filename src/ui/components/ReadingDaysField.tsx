import { ALL_READING_DAYS, resolveReadingDays } from '@/domain/readingDays';
import { schedulePillClass, WeekdayPicker } from './WeekdayPicker';

interface ReadingDaysFieldProps {
  /** Override for this book, or null to follow the device schedule. */
  value: number[] | null;
  onChange: (days: number[] | null) => void;
  /** Device schedule: seeds a new override and describes the Global choice. */
  globalDays: readonly number[];
}

/**
 * Picks between the device schedule and a per-book override. Switching to
 * Personalizado starts from the schedule the book already uses, and the last
 * active day cannot be turned off, so a saved override always has a day.
 */
export function ReadingDaysField({
  value,
  onChange,
  globalDays,
}: ReadingDaysFieldProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium text-on-surface">
        Días de lectura
      </span>
      <button
        type="button"
        aria-pressed={value === null}
        onClick={() => onChange(null)}
        className={schedulePillClass(value === null)}
      >
        Global
      </button>
      <button
        type="button"
        aria-pressed={value !== null}
        onClick={() =>
          onChange(
            value ??
              resolveReadingDays(undefined, globalDays) ??
              [...ALL_READING_DAYS],
          )
        }
        className={schedulePillClass(value !== null)}
      >
        Personalizado
      </button>
      {value === null ? (
        <span className="text-xs text-on-surface-variant">
          {globalDays.length === 7
            ? 'Todos los días'
            : `${globalDays.length} días por semana`}
        </span>
      ) : (
        <WeekdayPicker
          days={value}
          onToggle={(day) => {
            const next = value.includes(day)
              ? value.filter((current) => current !== day)
              : [...value, day].sort((a, b) => a - b);
            if (next.length > 0) onChange(next);
          }}
          requireOne
          compact
        />
      )}
    </div>
  );
}
