import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getProjects } from '../../api/projects';
import type { ProjectRef } from '../../types/finance.types';
import { projectFolio } from '../../types/project.types';
import { integer } from '../../utils/values';
import { money } from '../dashboard/format';
import { Field } from '../ui/Field';
import { SearchField } from '../ui/ModuleParts';
import { QueryFeedback } from '../ui/QueryFeedback';
import type { AmountDraft } from './forms';

export function AmountFields({
  value,
  change,
  disabled,
}: {
  value: AmountDraft;
  change: (patch: Partial<AmountDraft>) => void;
  disabled?: boolean;
}) {
  function updateAmount(key: 'net_amount' | 'iva_amount', amount: string) {
    const next = { ...value, [key]: amount };
    change({
      [key]: amount,
      ...(integer(next.net_amount) && integer(next.iva_amount)
        ? { total_amount: String(Number(next.net_amount) + Number(next.iva_amount)) }
        : {}),
    });
  }
  const sum =
    integer(value.net_amount) && integer(value.iva_amount)
      ? Number(value.net_amount) + Number(value.iva_amount)
      : null;
  return (
    <fieldset className="min-w-0 rounded-lg bg-sidebar p-3" disabled={disabled}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field
          label="Neto (CLP)"
          inputMode="numeric"
          required
          className="font-mono"
          value={value.net_amount}
          onChange={(e) => updateAmount('net_amount', e.target.value)}
        />
        <Field
          label="IVA (CLP)"
          inputMode="numeric"
          required
          className="font-mono"
          value={value.iva_amount}
          onChange={(e) => updateAmount('iva_amount', e.target.value)}
        />
        <div className="col-span-2 sm:col-span-1">
          <Field
            label="Total (CLP)"
            inputMode="numeric"
            required
            className="font-mono font-bold"
            value={value.total_amount}
            onChange={(e) => change({ total_amount: e.target.value })}
          />
        </div>
      </div>
      {sum !== null && !disabled && (
        <div className="toolbar mt-2 text-xs text-muted">
          <span>
            Neto + IVA <b className="font-mono">{money(sum)}</b>
          </span>
          {String(sum) !== value.total_amount && (
            <span className="text-warning">Revisa el total</span>
          )}
        </div>
      )}
    </fieldset>
  );
}

export function Pager({
  offset,
  limit,
  total,
  move,
}: {
  offset: number;
  limit: number;
  total: number;
  move: (offset: number) => void;
}) {
  if (!offset && total <= limit) return null;
  return (
    <div className="toolbar text-xs">
      <button
        type="button"
        className="btn btn-secondary"
        disabled={!offset}
        onClick={() => move(Math.max(0, offset - limit))}
      >
        Anterior
      </button>
      <span>
        {offset < total
          ? offset + 1 + '–' + Math.min(offset + limit, total) + ' de ' + total
          : 'Sin filas en esta página'}
      </span>
      <button
        type="button"
        className="btn btn-secondary"
        disabled={offset + limit >= total}
        onClick={() => move(offset + limit)}
      >
        Siguiente
      </button>
    </div>
  );
}

export function ProjectPicker({
  value,
  select,
  label,
  disabled,
}: {
  value: ProjectRef | null;
  select: (p: ProjectRef) => void;
  label: string;
  disabled?: boolean;
}) {
  const [choosing, setOpen] = useState(false);
  const open = !value || choosing;
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(search.trim().replace(/^#(?=\d+(?:-\d+)?$)/, ''));
      setOffset(0);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  const list = useQuery({
    queryKey: ['projects', 'picker', term, offset],
    queryFn: ({ signal }) => getProjects(undefined, term, offset, signal),
    enabled: open,
    staleTime: 15000,
    retry: false,
    networkMode: 'always',
  });
  return (
    <div className="min-w-0 space-y-1">
      {value && (
        <button
          type="button"
          className="flex w-full items-center justify-between gap-1 rounded bg-soft p-2 text-left text-xs font-semibold text-primary wrap-anywhere"
          aria-label={label}
          disabled={disabled}
          onClick={() => setOpen(!open)}
        >
          #{projectFolio(value)} · {value.title}
          {!disabled && <Search size={14} className="shrink-0" />}
        </button>
      )}
      {open && (
        <div className="space-y-2 rounded border border-line bg-card p-2">
          <SearchField label="Buscar folio, título o cliente" value={search} onChange={setSearch} />
          {!list.data || list.error ? (
            <QueryFeedback error={list.error} retry={list.refetch} />
          ) : (
            <>
              <div className="max-h-36 divide-y divide-line overflow-auto">
                {!list.data.data.length && (
                  <p className="p-2 text-xs text-muted">Sin coincidencias.</p>
                )}
                {list.data.data.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="block w-full p-2 text-left text-xs wrap-anywhere hover:bg-sidebar"
                    onClick={() => {
                      select(p);
                      setOpen(false);
                    }}
                  >
                    <strong>
                      #{projectFolio(p)} · {p.title}
                    </strong>
                    <span className="block text-muted">{p.client.name}</span>
                  </button>
                ))}
              </div>
              <Pager {...list.data.meta} move={setOffset} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
