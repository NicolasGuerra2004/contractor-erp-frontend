import type { LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';

type FieldProps = ComponentProps<'input'> & {
  label: string;
  icon?: LucideIcon;
};

export function Field({ label, icon: Icon, className = '', ...props }: FieldProps) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="font-medium">{label}</span>
      <span className="relative">
        {Icon && (
          <Icon
            size={16}
            className="absolute top-1/2 left-3 -translate-y-1/2 text-muted"
            aria-hidden
          />
        )}
        <input {...props} className={`field ${Icon ? 'pl-9' : ''} ${className}`} />
      </span>
    </label>
  );
}
