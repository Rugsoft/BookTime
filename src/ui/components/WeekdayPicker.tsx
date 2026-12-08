const WEEKDAYS = [
  { day: 1, label: 'L', name: 'Lunes' },
  { day: 2, label: 'M', name: 'Martes' },
  { day: 3, label: 'X', name: 'Miércoles' },
  { day: 4, label: 'J', name: 'Jueves' },
  { day: 5, label: 'V', name: 'Viernes' },
  { day: 6, label: 'S', name: 'Sábado' },
  { day: 0, label: 'D', name: 'Domingo' },
] as const;

export function schedulePillClass(active: boolean): string {
  return `rounded-full px-3 py-1 text-xs font-medium transition-colors duration-150 ${
    active
      ? 'bg-tertiary text-on-tertiary'
      : 'border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container'
  }`;
}

interface WeekdayPickerProps {
  days: readonly number[];
  onToggle: (day: number) => void;
  /** Prevents turning off the last active day. */
  requireOne?: boolean;
  compact?: boolean;
}

export function WeekdayPicker({
  days,
  onToggle,
  requireOne = false,
  compact = false,
}: WeekdayPickerProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {WEEKDAYS.map((weekday) => {
        const active = days.includes(weekday.day);
        const isLastActive = requireOne && active && days.length === 1;

        return (
          <button
            key={weekday.day}
            type="button"
            aria-pressed={active}
            aria-label={weekday.name}
            title={
              isLastActive
                ? 'Debe quedar al menos un día de lectura'
                : weekday.name
            }
            disabled={isLastActive}
            onClick={() => onToggle(weekday.day)}
            className={`rounded-full font-semibold transition-colors duration-150 disabled:opacity-60 ${
              compact ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm'
            } ${
              active
                ? 'bg-tertiary text-on-tertiary'
                : 'border border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container'
            }`}
          >
            {weekday.label}
          </button>
        );
      })}
    </div>
  );
}
