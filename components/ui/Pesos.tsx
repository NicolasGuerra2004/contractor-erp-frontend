import { useLayoutEffect, useRef, useState } from 'react';

export function Pesos({
  value,
  label,
  change,
}: {
  value: string;
  label: string;
  change: (amount: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // Al quitar los separadores de miles se pierde la selección del valor anterior.
  useLayoutEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);
  return (
    <input
      ref={input}
      className="field h-9 text-right font-mono"
      aria-label={label}
      inputMode="numeric"
      required
      pattern={editing ? '[0-9]+' : undefined}
      value={editing || !/^\d+$/.test(value) ? value : Number(value).toLocaleString('es-CL')}
      onFocus={() => setEditing(true)}
      onBlur={() => setEditing(false)}
      onChange={(e) => {
        const raw = e.target.value.replace(/^\$\s*/, '');
        change(/^\d{1,3}(\.\d{3})+$/.test(raw) ? raw.replaceAll('.', '') : raw);
      }}
    />
  );
}
