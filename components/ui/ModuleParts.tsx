import { CalendarDays, Inbox, Search, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function Period() {
  const month = new Intl.DateTimeFormat('es-CL', {
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Santiago',
  }).format(new Date());

  return (
    <span className="inline-flex items-center gap-1.5 rounded bg-soft px-2 py-1 text-xs font-semibold">
      <CalendarDays size={16} className="text-primary" aria-hidden />
      <span className="eyebrow">Período</span>
      <span className="first-letter:uppercase">{month}</span>
    </span>
  );
}

interface SummaryCardProps {
  title: string;
  icon: LucideIcon;
  value?: string;
  caption?: ReactNode;
  unit?: string;
  className?: string;
  tone?: 'primary' | 'error' | 'warning';
}

export function SummaryCard({
  title,
  icon: Icon,
  value,
  caption,
  unit = 'CLP',
  className = '',
  tone = 'primary',
}: SummaryCardProps) {
  const color = { primary: 'text-primary', error: 'text-error', warning: 'text-warning' };
  return (
    <div className={`card flex flex-col justify-between gap-2 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="eyebrow">{title}</h2>
        <Icon size={19} className={`shrink-0 ${color[tone]}`} aria-hidden />
      </div>
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        {value !== undefined ? (
          <span className="text-[clamp(1.2rem,1.9vw,1.75rem)] leading-tight font-semibold tracking-tight wrap-anywhere tabular-nums">
            {value}
          </span>
        ) : (
          <span className="font-mono text-2xl" aria-label="Sin datos">
            —
          </span>
        )}
        <span className="text-caption text-muted">{unit}</span>
      </div>
      {caption && <div className="text-xs text-muted">{caption}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  message,
}: {
  icon?: LucideIcon;
  message: string;
}) {
  return (
    <div className="grid min-h-28 flex-1 place-content-center justify-items-center gap-2 p-3 text-center text-xs text-muted">
      <Icon size={26} strokeWidth={1.5} className="text-muted/70" aria-hidden />
      {message}
    </div>
  );
}

interface TableProps {
  title: string;
  columns: string[];
  message: string;
}

export function EmptyTable({ title, columns, message }: TableProps) {
  return (
    <div className="rounded border border-line/70">
      <div className="overflow-x-auto border-b border-line/60">
        <table className="w-full text-left" aria-label={title}>
          <thead className="bg-sidebar text-caption font-semibold tracking-wide text-muted uppercase">
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col" className="px-3 py-2 whitespace-nowrap">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody />
        </table>
      </div>
      <EmptyState message={message} />
    </div>
  );
}

export function SearchField({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <div className="relative w-full max-w-sm">
      <Search size={15} className="absolute top-2 left-2 text-muted" aria-hidden />
      <input
        className="field h-8 pl-8 text-xs"
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
        disabled={!onChange}
      />
    </div>
  );
}
