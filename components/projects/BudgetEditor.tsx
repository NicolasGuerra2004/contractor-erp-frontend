import { EntryInput } from '../ui/EntryInput';
import { Pesos } from '../ui/Pesos';
import { Plus, Trash2 } from 'lucide-react';
import { units, type Unit } from '../../types/project.types';
import { money, quantity } from '../dashboard/format';
import { useState } from 'react';
import { hasPendingEntry } from '../ui/entryForm';
import { Field } from '../ui/Field';
import {
  equivalentPercent,
  needsSourceReview,
  recalculate,
  withVat,
  itemTotal,
  type ItemDraft,
  type ProjectDraft,
} from './budget';

interface Props {
  draft: ProjectDraft;
  change: (patch: Partial<ProjectDraft>) => void;
}

export function BudgetEditor({ draft, change }: Props) {
  const rows = draft.details;
  const [previousPercent, remember] = useState(draft.percent ?? (draft.source ? '' : '20'));
  const net = Number(draft.total_net);
  const source = draft.source;
  const sourceAmounts = source
    ? [source.total_cost, source.general_expenses, source.utilities, source.total_net]
    : [];
  const extra = Number(draft.general_expenses) + Number(draft.utilities);
  const percentage = draft.percent !== null;
  const equivalent = equivalentPercent(draft);
  const validAmount =
    draft.general_expenses !== '' && draft.utilities !== '' && Number.isFinite(extra);
  function switchMode(rate: boolean) {
    if (rate === percentage) return;
    if (!rate) {
      remember(draft.percent || (draft.source ? '' : '20'));
      return change({
        percent: null,
        general_expenses: draft.general_expenses || '0',
        utilities: draft.utilities || '0',
      });
    }
    const percent = equivalent ?? previousPercent;
    const next = recalculate({ ...draft, percent });
    if (
      validAmount &&
      Number(next.total_net) !== Number(draft.total_net) &&
      !window.confirm(
        'Con dos decimales, el nuevo neto será ' +
          money(Number(next.total_net)) +
          '. ¿Cambiar a porcentaje?',
      )
    )
      return;
    change({ percent });
  }
  function add(heading = false) {
    const item_number = String(
      Math.max(0, ...rows.map((row) => Number.parseInt(String(row.item_number), 10) || 0)) + 1,
    );
    change({
      details: [
        ...rows,
        { item_number, heading, description: '', quantity: '1', unit_price: '', unit: 'GL' },
      ],
    });
  }
  function update(index: number, patch: Partial<ItemDraft>) {
    change({ details: rows.map((row, i) => (i === index ? { ...row, ...patch } : row)) });
  }
  function remove(index: number) {
    if (rows[index].description || rows[index].unit_price) {
      if (!window.confirm(`¿Quitar la partida ${rows[index].item_number} del presupuesto?`)) return;
    }
    change({ details: rows.filter((_, i) => i !== index) });
  }

  return (
    <>
      <section className="card space-y-3">
        <h2 className="section-title">Gastos generales y utilidades</h2>
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div role="group" aria-label="Método de cálculo" className="segmented">
            <button
              type="button"
              aria-pressed={percentage}
              onClick={(event) => !hasPendingEntry(event.currentTarget.form) && switchMode(true)}
            >
              Porcentaje (%)
            </button>
            <button
              type="button"
              aria-pressed={!percentage}
              onClick={(event) => !hasPendingEntry(event.currentTarget.form) && switchMode(false)}
            >
              Monto fijo ($)
            </button>
          </div>
          {percentage ? (
            <>
              <Field
                label="Porcentaje del costo directo"
                required
                kind="markup"
                value={draft.percent ?? ''}
                onValue={(percent) => change({ percent })}
              />
              <div className="calculated">
                Monto calculado <strong>{validAmount ? money(extra) : '—'}</strong>
              </div>
            </>
          ) : (
            <>
              <label className="space-y-1 font-medium">
                Monto combinado (CLP)
                <Pesos
                  label="Monto combinado (CLP)"
                  value={
                    draft.utilities === '0'
                      ? draft.general_expenses
                      : validAmount
                        ? String(extra)
                        : ''
                  }
                  change={(value) => {
                    if (value === '0') remember('0');
                    change({ general_expenses: value, utilities: '0' });
                  }}
                />
              </label>
              <div className="calculated">
                {equivalent !== null ? (
                  <>
                    Equivale a <strong>{equivalent.replace('.', ',')} %</strong>
                  </>
                ) : Number(draft.total_cost) > 0 ? (
                  'Revisa el monto para calcular el porcentaje.'
                ) : (
                  'Agrega un costo directo para calcular el porcentaje.'
                )}
              </div>
            </>
          )}
        </div>
        {Number(draft.utilities) > 0 && (
          <p className="text-xs text-muted">
            Desglose conservado · Gastos generales {money(Number(draft.general_expenses))} ·
            Utilidad {money(Number(draft.utilities))}. Al editar el importe se usará el monto
            combinado.
          </p>
        )}
        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-sidebar p-3 lg:grid-cols-5">
          {[
            'Costo directo',
            'Gastos generales y utilidades',
            'Total neto sin IVA',
            'IVA 19%',
            'Total con IVA',
          ].map((label, i) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="font-mono font-semibold">
                {!draft.total_cost || (!draft.total_net && i > 0)
                  ? '—'
                  : money(
                      [Number(draft.total_cost), extra, net, withVat(net) - net, withVat(net)][i],
                    )}
              </dd>
            </div>
          ))}
        </dl>
        {source && (
          <p className="notice">
            PDF original ·{' '}
            {['Costo directo', 'Gastos generales', 'Utilidades', 'Total neto']
              .map(
                (key, i) =>
                  key +
                  ' ' +
                  (sourceAmounts[i] !== '' ? money(Number(sourceAmounts[i])) : 'pendiente'),
              )
              .join(' · ')}
            {draft.total_net &&
              source.total_net &&
              source.total_net !== draft.total_net &&
              ' · Diferencia de neto ' +
                money(Math.abs(Number(source.total_net) - net)) +
                '. Revisa las partidas y el recargo.'}
            {draft.total_cost &&
              source.total_cost &&
              source.total_cost !== draft.total_cost &&
              ' · El costo directo difiere del PDF.'}
          </p>
        )}
      </section>
      <section className="space-y-2">
        <div className="toolbar">
          <div>
            <h2 className="section-title">Partidas del presupuesto</h2>
            <p className="text-xs text-muted">
              Cantidad con hasta dos decimales, por ejemplo 1,5. Precio en pesos enteros, por
              ejemplo 20.000.
            </p>
          </div>
          <button type="button" className="text-link" onClick={() => add(true)}>
            Agregar encabezado
          </button>
          <button className="btn btn-secondary" data-add-item type="button" onClick={() => add()}>
            <Plus size={16} />
            Agregar partida
          </button>
        </div>
        <div className="overflow-x-auto rounded border border-line">
          <table
            aria-label="Partidas del presupuesto"
            className="budget-table w-full text-left text-xs lg:min-w-[660px]"
          >
            <thead className="table-head">
              <tr>
                <th>Ítem</th>
                <th>Descripción</th>
                <th>Unidad</th>
                <th>Cantidad</th>
                <th>Precio unitario</th>
                <th className="text-right">Total (CLP)</th>
                <th aria-label="Quitar" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {rows.map((row, index) => {
                const total = itemTotal(row);
                return (
                  <tr key={row.evidence?.id ?? index}>
                    <td className="self-center px-2 font-mono font-semibold text-primary lg:w-12 lg:text-center">
                      <span className="lg:hidden">Ítem </span>
                      <EntryInput
                        kind="item"
                        required
                        className="field h-9 w-16"
                        aria-label={'Ítem ' + (index + 1)}
                        value={String(row.item_number)}
                        onValue={(item_number) => update(index, { item_number })}
                      />
                    </td>
                    <td data-label="Descripción" className="col-span-2 p-1">
                      <textarea
                        rows={2}
                        required
                        aria-label={`Descripción ${row.item_number}`}
                        className="field min-h-14 resize-y py-1 leading-snug"
                        value={row.description}
                        onChange={(e) => update(index, { description: e.target.value })}
                      />
                      {row.evidence && (
                        <details className="my-1 whitespace-normal break-words font-normal">
                          <summary className="cursor-pointer text-primary">
                            Origen · pág. {row.evidence.page}
                          </summary>
                          <p className="whitespace-pre-line">{row.evidence.original}</p>
                          {row.evidence.notes.map((n) => (
                            <p key={n}>{n}</p>
                          ))}
                          {row.evidence.calculated && (
                            <p>
                              Cálculo del PDF · {money(Number(row.evidence.calculated))} ·{' '}
                              {row.source_total
                                ? 'Impreso ' + money(Number(row.source_total))
                                : 'Sin total impreso'}
                            </p>
                          )}
                        </details>
                      )}
                    </td>
                    {row.heading ? (
                      <td colSpan={4} className="text-muted">
                        Encabezado
                        <button
                          type="button"
                          className="text-link ml-2"
                          onClick={() =>
                            update(index, {
                              heading: false,
                              unit: '',
                              quantity: '',
                              unit_price: '',
                            })
                          }
                        >
                          Convertir en partida
                        </button>
                      </td>
                    ) : (
                      <>
                        <td data-label="Unidad" className="p-1 lg:w-20">
                          <select
                            required
                            className="field h-9 px-1"
                            aria-label={`Unidad ${row.item_number}`}
                            value={row.unit}
                            onChange={(e) => update(index, { unit: e.target.value as Unit })}
                          >
                            <option value="" disabled>
                              —
                            </option>
                            {units.map((u) => (
                              <option key={u}>{u}</option>
                            ))}
                          </select>
                        </td>
                        <td data-label="Cantidad" className="p-1 lg:w-24">
                          <EntryInput
                            kind="quantity"
                            name={'quantity-' + index}
                            className="field h-8 text-right font-mono text-xs"
                            required
                            aria-label={`Cantidad ${row.item_number}`}
                            value={row.quantity}
                            onValue={(quantity) => update(index, { quantity })}
                          />
                        </td>
                        <td data-label="Precio unitario" className="p-1 lg:w-32">
                          <Pesos
                            name={'price-' + index}
                            label={`Precio unitario ${row.item_number}`}
                            value={row.unit_price}
                            change={(unit_price) => update(index, { unit_price })}
                          />
                        </td>
                        <td
                          data-label="Total (CLP)"
                          className="px-2 text-right font-mono font-semibold max-lg:p-1 max-lg:leading-8 lg:w-32"
                        >
                          {total === null ? '—' : money(total)}
                          {row.evidence?.missingAmount && (
                            <p className="text-warning">
                              Sin total impreso
                              {row.evidence.calculated
                                ? ' · Cálculo ' + money(Number(row.evidence.calculated))
                                : ''}
                            </p>
                          )}
                          {row.source_total && total !== Number(row.source_total) && (
                            <p className="text-warning">PDF {money(Number(row.source_total))}</p>
                          )}
                        </td>
                      </>
                    )}
                    <td className="col-start-2 row-start-1 justify-self-end lg:w-10">
                      <button
                        className="icon-btn danger"
                        type="button"
                        title="Eliminar partida"
                        aria-label={`Quitar partida ${row.item_number}`}
                        onClick={(event) =>
                          !hasPendingEntry(event.currentTarget.form) && remove(index)
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <p className="p-2 text-center text-xs text-muted">
            Agrega al menos una partida monetaria.
          </p>
        )}
      </section>
      {source && needsSourceReview(draft) && (
        <label className="notice flex gap-2">
          <input
            type="checkbox"
            checked={!!source.confirmed}
            disabled={!draft.total_net || !draft.total_cost}
            onChange={(e) => change({ source: { ...source, confirmed: e.target.checked } })}
          />
          Revisé las diferencias con el PDF y confirmo las partidas, los recargos y el neto del
          borrador {draft.total_net ? money(net) : 'pendiente'}.
        </label>
      )}
      <div className="toolbar sticky bottom-0 rounded-lg max-sm:gap-1 max-sm:text-xs border border-line bg-card px-3 py-2 text-sm shadow-xs">
        <span>{quantity(rows.filter((r) => !r.heading).length, 'partida')}</span>
        <span>
          Neto <b>{draft.total_net ? money(net) : '—'}</b>
        </span>
        <strong className="text-primary">
          Total con IVA {draft.total_net ? money(withVat(net)) : '—'}
        </strong>
      </div>
    </>
  );
}
