import { Plus, Trash2 } from 'lucide-react';
import { units, type Unit } from '../../types/project.types';
import { money } from '../dashboard/format';
import { Field } from '../ui/Field';
import { breakdown, itemTotal, type ItemDraft, type ProjectDraft } from './budget';

interface Props {
  draft: ProjectDraft;
  change: (patch: Partial<ProjectDraft>) => void;
}

export function BudgetEditor({ draft, change }: Props) {
  const rows = draft.details;
  const sum = breakdown(draft);
  const subtotal = rows.reduce((result, row) => result + (itemTotal(row) ?? 0), 0);
  const complete = rows.every((row) => itemTotal(row) != null);

  function add() {
    const item_number = Math.max(0, ...rows.map((row) => row.item_number)) + 1;
    change({
      details: [
        ...rows,
        { item_number, description: '', quantity: '1', unit_price: '', unit: 'GL' },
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
      <div className="grid gap-3 lg:grid-cols-12">
        <section className="card space-y-3 lg:col-span-7">
          <h2 className="section-title">Desglose presupuestado</h2>
          <div className="grid items-end gap-2 sm:grid-cols-3">
            <Field
              label="Costo (CLP)"
              inputMode="numeric"
              value={draft.total_cost}
              onChange={(e) => change({ total_cost: e.target.value })}
              placeholder="0"
            />
            <Field
              label="Gastos generales (CLP)"
              inputMode="numeric"
              value={draft.general_expenses}
              onChange={(e) => change({ general_expenses: e.target.value })}
              placeholder="0"
            />
            <Field
              label="Utilidad (CLP)"
              inputMode="numeric"
              value={draft.utilities}
              onChange={(e) => change({ utilities: e.target.value })}
              placeholder="0"
            />
          </div>
          <p className="text-xs text-muted">
            Para un presupuesto simplificado puedes dejar el desglose en blanco e ingresar solo el
            neto.
          </p>
        </section>
        <section className="space-y-2 rounded-lg bg-sidebar p-3 lg:col-span-5">
          <Field
            label="Total neto (CLP)"
            required
            inputMode="numeric"
            className="font-mono text-base font-semibold"
            value={draft.total_net}
            onChange={(e) => change({ total_net: e.target.value })}
          />
          <div className="toolbar text-xs text-muted">
            <span>
              Suma del desglose{' '}
              <strong className="font-mono">{sum === null ? '—' : money(sum)}</strong>
            </span>
            {sum !== null && sum > 0 && (
              <button
                className="text-link"
                type="button"
                onClick={() => change({ total_net: String(sum) })}
              >
                Usar suma
              </button>
            )}
          </div>
          {sum !== null && sum > 0 && sum !== Number(draft.total_net) && (
            <p className="text-xs text-warning">El desglose y el total neto aún no coinciden.</p>
          )}
        </section>
      </div>
      <section className="space-y-2">
        <div className="toolbar">
          <div>
            <h2 className="section-title">Partidas del presupuesto</h2>
            <p className="text-xs text-muted">
              Costos estimados de la obra. Las compras se registran por separado.
            </p>
          </div>
          <button className="btn btn-secondary" type="button" onClick={add}>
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
                  <tr key={row.item_number}>
                    <td className="self-center px-2 font-mono font-semibold text-primary lg:w-12 lg:text-center">
                      <span className="lg:hidden">Ítem </span>
                      {row.item_number}
                    </td>
                    <td data-label="Descripción" className="col-span-2 p-1">
                      <input
                        aria-label={`Descripción ${row.item_number}`}
                        className="field h-8"
                        value={row.description}
                        onChange={(e) => update(index, { description: e.target.value })}
                      />
                    </td>
                    <td data-label="Unidad" className="p-1 lg:w-20">
                      <select
                        className="field h-8 px-1"
                        aria-label={`Unidad ${row.item_number}`}
                        value={row.unit}
                        onChange={(e) => update(index, { unit: e.target.value as Unit })}
                      >
                        {units.map((u) => (
                          <option key={u}>{u}</option>
                        ))}
                      </select>
                    </td>
                    <td data-label="Cantidad" className="p-1 lg:w-24">
                      <input
                        className="field h-8 text-right font-mono text-xs"
                        inputMode="decimal"
                        aria-label={`Cantidad ${row.item_number}`}
                        value={row.quantity}
                        onChange={(e) => update(index, { quantity: e.target.value })}
                      />
                    </td>
                    <td data-label="Precio unitario" className="p-1 lg:w-32">
                      <input
                        className="field h-8 text-right font-mono text-xs"
                        inputMode="numeric"
                        aria-label={`Precio unitario ${row.item_number}`}
                        value={row.unit_price}
                        onChange={(e) => update(index, { unit_price: e.target.value })}
                      />
                    </td>
                    <td
                      data-label="Total (CLP)"
                      className="px-2 text-right font-mono font-semibold max-lg:p-1 max-lg:leading-8 lg:w-32"
                    >
                      {total === null ? '—' : money(total)}
                    </td>
                    <td className="col-start-2 row-start-1 justify-self-end lg:w-10">
                      <button
                        className="icon-btn danger"
                        type="button"
                        aria-label={`Quitar partida ${row.item_number}`}
                        onClick={() => remove(index)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!rows.length ? (
          <p className="p-2 text-center text-xs text-muted">
            Sin partidas. El desglose por ítem es opcional.
          </p>
        ) : (
          <div className="toolbar text-xs">
            <span className="text-warning">
              {complete &&
                subtotal !== Number(draft.total_cost) &&
                'La suma de partidas difiere del costo. Puedes guardar de todas formas.'}
            </span>
            <span>
              Suma de partidas{' '}
              <strong className="font-mono">{complete ? money(subtotal) : '—'}</strong>
            </span>
          </div>
        )}
      </section>
    </>
  );
}
