import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { currentPeriod, months } from './format';

interface PeriodSelectorProps {
  label?: string;
  period: string;
  onChange: (period: string) => void;
}

export function PeriodSelector({
  period,
  onChange,
  label = 'Período del dashboard',
}: PeriodSelectorProps) {
  const [year, month] = period.split('-').map(Number);
  const today = currentPeriod();
  const firstYear = Math.max(1, year - 10);
  const lastYear = Math.min(9999, year + 10);

  function select(nextYear: number, nextMonth: number) {
    onChange(`${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      <div className="flex items-center gap-1 rounded border border-line bg-card px-1">
        <button
          type="button"
          aria-label="Mes anterior"
          className="rounded p-1 hover:bg-soft disabled:opacity-40"
          disabled={period === '0001-01'}
          onClick={() => (month === 1 ? select(year - 1, 12) : select(year, month - 1))}
        >
          <ChevronLeft size={16} aria-hidden />
        </button>
        <CalendarDays className="hidden text-primary sm:block" size={16} aria-hidden />
        <select
          className="h-8 cursor-pointer rounded px-0.5 font-semibold"
          aria-label="Mes"
          value={month}
          onChange={(event) => select(year, Number(event.target.value))}
        >
          {months.map((name, index) => (
            <option key={name} value={index + 1}>
              {name}
            </option>
          ))}
        </select>
        <select
          className="h-8 cursor-pointer rounded px-0.5 font-semibold tabular-nums"
          aria-label="Año"
          value={year}
          onChange={(event) => select(Number(event.target.value), month)}
        >
          {Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index).map(
            (value) => (
              <option key={value} value={value}>
                {String(value).padStart(4, '0')}
              </option>
            ),
          )}
        </select>
        <button
          type="button"
          aria-label="Mes siguiente"
          className="rounded p-1 hover:bg-soft disabled:opacity-40"
          disabled={period === '9999-12'}
          onClick={() => (month === 12 ? select(year + 1, 1) : select(year, month + 1))}
        >
          <ChevronRight size={16} aria-hidden />
        </button>
      </div>
      {period !== today && (
        <button type="button" className="text-link p-1" onClick={() => onChange(today)}>
          Mes actual
        </button>
      )}
    </div>
  );
}
