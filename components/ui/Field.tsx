import { EntryInput, type EntryProps } from './EntryInput';
import { dueDate, periodLabel } from '../dashboard/format';
import type { LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';

type FieldProps = ComponentProps<'input'> & {
  label: string;
  icon?: LucideIcon;
} & (EntryProps | { kind?: never });

export function Field({ label, icon: Icon, className = '', ...props }: FieldProps) {
  const date = typeof props.value === 'string' ? props.value : '';
  const display =
    props.type === 'date'
      ? date
        ? dueDate(date)
        : 'dd-mm-aaaa'
      : props.type === 'month'
        ? date
          ? periodLabel(date)
          : 'Mes y año'
        : undefined;
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="font-medium">
        {label}
        {props.required && (
          <span aria-hidden="true" className="text-error">
            {' '}
            *
          </span>
        )}
      </span>
      <span className="relative">
        {Icon && (
          <Icon
            size={16}
            className="absolute top-1/2 left-3 -translate-y-1/2 text-muted"
            aria-hidden
          />
        )}
        {props.kind ? (
          <EntryInput aria-label={label} {...props} className={`field ${className}`} />
        ) : (
          <input
            aria-label={label}
            {...props}
            className={`field ${display ? 'civil-date' : ''} ${Icon ? 'pl-9' : ''} ${className}`}
          />
        )}
        {display && (
          <span
            aria-hidden
            className={
              'pointer-events-none absolute inset-y-0 left-3 items-center text-body ' +
              (date ? 'text-ink' : 'text-muted')
            }
          >
            {display}
          </span>
        )}
      </span>
    </label>
  );
}
