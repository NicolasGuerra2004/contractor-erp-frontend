import { CirclePlus, CopyPlus, History, Paperclip, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { recurrences, serviceNames, type ServiceType, type Debt } from '../../types/debt.types';
import { dueDate, money, periodLabel } from '../dashboard/format';
import { Pager } from '../finance/Fields';
import { DownloadButton } from '../projects/Documents';
import { EmptyState } from '../ui/ModuleParts';
import { statusOf, types, type OpenDebt } from './model';
import { serviceIcons } from './serviceIcons';

export function TypeFilter({
  type,
  change,
}: {
  type: ServiceType | '';
  change: (type: ServiceType | '') => void;
}) {
  return (
    <select
      aria-label="Filtrar por tipo de servicio"
      className="field h-8 w-auto max-w-full text-xs"
      value={type}
      onChange={(e) => change(e.target.value as ServiceType | '')}
    >
      <option value="">Todos los servicios</option>
      {types.map((t) => (
        <option key={t} value={t}>
          {serviceNames[t]}
        </option>
      ))}
    </select>
  );
}

export function DebtControls({
  busy,
  refresh,
  add,
  label,
}: {
  busy: boolean;
  refresh: () => void;
  add: () => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        className="btn btn-secondary"
        disabled={busy}
        onClick={refresh}
        aria-label="Actualizar"
      >
        <RefreshCw size={15} />
        {busy ? 'Actualizando…' : 'Actualizar'}
      </button>
      <button className="btn" onClick={add} aria-haspopup="dialog">
        <CirclePlus size={16} />
        {label}
      </button>
    </div>
  );
}

function PaymentStatus({ debt: d, today }: { debt: Debt; today: string }) {
  const status = statusOf(d, today);
  const color = {
    Pagado: 'bg-soft text-primary',
    Pendiente: 'bg-warning-bg text-warning',
    Vencido: 'bg-error-bg text-error',
  };
  return (
    <div className="space-y-1">
      <span className={'inline-block rounded px-2 py-0.5 font-semibold ' + color[status]}>
        {{ Pagado: 'Pagada', Pendiente: 'Pendiente de pago', Vencido: 'Vencida' }[status]}
      </span>
      {d.paid_at && <p className="font-mono text-caption">{dueDate(d.paid_at)}</p>}
      {d.is_paid !== !!d.paid_at ? (
        <p className="text-caption font-semibold text-error">Revisar fecha de pago</p>
      ) : (
        d.paid_at &&
        d.period !== d.paid_at.slice(0, 7) && (
          <p className="text-caption text-muted">Pago en otro mes</p>
        )
      )}
    </div>
  );
}

interface TableProps {
  rows: Debt[];
  title: string;
  today: string;
  open: OpenDebt;
  history?: (d: Debt) => void;
  offset?: number;
  move?: (offset: number) => void;
  empty?: string;
}
const pageSize = 10;
export function DebtTable({ rows, title, today, open, history, offset, move, empty }: TableProps) {
  const [start, setStart] = useState(0);
  const table = useRef<HTMLTableElement>(null);
  const first = Math.min(
    offset ?? start,
    Math.max(0, Math.floor((rows.length - 1) / pageSize) * pageSize),
  );
  if (!rows.length)
    return <EmptyState message={empty ?? 'No hay resultados para estos filtros.'} />;
  return (
    <div className="space-y-2">
      <div className="xl:overflow-hidden xl:rounded-lg xl:border xl:border-line/60">
        <table ref={table} className="debt-table scroll-mt-16" aria-label={title}>
          <thead className="table-head">
            <tr>
              <th scope="col">Proveedor y cuenta</th>
              <th scope="col" className="w-[12%]">
                Servicio
              </th>
              <th scope="col" className="w-[14%]">
                Período
                <br />
                Vencimiento
              </th>
              <th scope="col" className="w-[13%] text-right">
                Monto (CLP)
              </th>
              <th scope="col" className="w-[13%] text-center">
                Estado y pago
              </th>
              <th scope="col" className="w-28">
                Comprobante
              </th>
              <th scope="col" className="w-44 text-right">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(first, first + pageSize).map((d) => {
              const Icon = serviceIcons[d.service_type];
              const pay = d.is_paid ? 'Corregir pago' : 'Registrar pago';
              return (
                <tr key={d.id}>
                  <td className="col-span-2">
                    <div className="flex items-center gap-2">
                      <span className="shrink-0 rounded-lg bg-soft p-2 text-primary">
                        <Icon size={17} aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <p className="text-body font-semibold">{d.provider || 'Sin proveedor'}</p>
                        <p className="text-muted">
                          {d.account_number ? 'Cuenta ' + d.account_number : 'Sin número de cuenta'}
                        </p>
                        {d.description && (
                          <p className="line-clamp-2 text-caption text-muted" title={d.description}>
                            {d.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="text-muted max-xl:col-span-2 max-xl:row-start-2">
                    {serviceNames[d.service_type]}
                    <p className="text-caption font-semibold text-primary">
                      {recurrences[d.recurrence]}
                    </p>
                    {history && d.recurrence === 'MONTHLY' && (
                      <button className="text-link mt-1" onClick={() => history(d)}>
                        <History size={14} /> Historial
                      </button>
                    )}
                  </td>
                  <td data-label="Período y vencimiento">
                    <p className="text-muted">{periodLabel(d.period)}</p>
                    <strong
                      className={
                        'font-mono ' + (statusOf(d, today) === 'Vencido' ? 'text-error' : '')
                      }
                    >
                      {dueDate(d.due_date)}
                    </strong>
                    {!d.is_paid && today === d.due_date && (
                      <p className="text-caption font-semibold text-warning">Vence hoy</p>
                    )}
                  </td>
                  <td
                    className="text-right font-mono font-bold tabular-nums"
                    data-label="Monto (CLP)"
                  >
                    {money(d.amount)}
                  </td>
                  <td className="xl:text-center">
                    <PaymentStatus debt={d} today={today} />
                  </td>
                  <td className="max-xl:text-right">
                    {d.receipt_path ? (
                      <DownloadButton
                        name={'Gasto-' + d.service_type + '-' + d.period}
                        folder="debts"
                        label="Descargar"
                        path={d.receipt_path}
                      />
                    ) : (
                      <button
                        type="button"
                        className="text-link py-1 text-muted"
                        onClick={() => open({ kind: 'edit', debt: d })}
                      >
                        <Paperclip size={14} />
                        Adjuntar
                      </button>
                    )}
                  </td>
                  <td className="col-span-2">
                    <div className="flex flex-wrap items-center justify-end gap-1 max-xl:justify-between">
                      <button
                        className="icon-btn xl:size-7 text-primary"
                        title="Editar cuenta"
                        aria-label="Editar cuenta"
                        onClick={() => open({ kind: 'edit', debt: d })}
                      >
                        <Pencil size={15} />
                      </button>
                      {d.recurrence === 'MONTHLY' && (
                        <button
                          className="icon-btn xl:size-7 text-primary"
                          aria-label="Usar como referencia"
                          title="Usar como referencia"
                          onClick={() => open({ kind: 'copy', debt: d })}
                        >
                          <CopyPlus size={16} />
                        </button>
                      )}
                      <button
                        className="icon-btn xl:size-7 danger"
                        title="Eliminar cuenta"
                        aria-label="Eliminar cuenta"
                        onClick={() => open({ kind: 'delete', debt: d })}
                      >
                        <Trash2 size={15} />
                      </button>
                      <button
                        className={
                          'btn whitespace-nowrap px-1.5 text-xs ' +
                          (d.is_paid ? 'btn-secondary' : '')
                        }
                        onClick={() => open({ kind: 'pay', debt: d })}
                      >
                        {pay}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager
        offset={first}
        limit={pageSize}
        total={rows.length}
        move={(next) => {
          (move ?? setStart)(next);
          if (table.current && table.current.getBoundingClientRect().top < 64)
            table.current.scrollIntoView({ block: 'start' });
        }}
      />
    </div>
  );
}
