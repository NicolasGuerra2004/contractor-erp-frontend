import { EntryInput } from './EntryInput';

export function Pesos({
  value,
  label,
  name,
  change,
  kind = 'pesos',
}: {
  value: string;
  label: string;
  name?: string;
  change: (amount: string) => void;
  kind?: 'positivePesos' | 'pesos' | 'payment';
}) {
  return (
    <EntryInput
      className="field h-9 text-right font-mono"
      aria-label={label}
      name={name}
      kind={kind}
      required
      value={value}
      onValue={change}
    />
  );
}
