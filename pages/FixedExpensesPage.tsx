import { useQuery } from '@tanstack/react-query';
import { CalendarClock, ChevronDown, History, Wallet, X } from 'lucide-react';
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { debtsQuery, pendingQuery } from '../api/debts';
import { DebtDialog } from '../components/DebtDialog';
import { PeriodSelector } from '../components/dashboard/PeriodSelector';
import { currentPeriod, money, quantity, periodLabel } from '../components/dashboard/format';
import { DebtControls, DebtTable, TypeFilter } from '../components/debts/DebtTable';
import {
  defaults,
  filterDebts,
  orders,
  summarize,
  totalOf,
  validPeriod,
  type Filters,
  type OpenDebt,
} from '../components/debts/model';
import { useDebtActions } from '../components/debts/useDebtActions';
import { SearchField } from '../components/ui/ModuleParts';
import { QueryFeedback } from '../components/ui/QueryFeedback';
import { useFormState } from '../context/sessionDraft';
import type { Debt } from '../types/debt.types';
import { santiagoToday } from '../utils/values';

interface SectionProps {
  rows: Debt[];
  period: string;
  today: string;
  open: OpenDebt;
}

function Monthly({ rows, period, today, open }: SectionProps) {
  const [filters, setFilters] = useState<Filters>(defaults);
  const [offset, move] = useState(0);
  const summary = summarize(rows, today);
  const percent = summary.total ? (100 * summary.paid) / summary.total : 0;
  const filtered = filterDebts(rows, filters, today);
  const counts = {
    Todas: rows.length,
    Pendientes: summary.pendingCount,
    Vencidas: summary.overdueCount,
    Pagadas: summary.paidCount,
  };
  function change(patch: Partial<Filters>) {
    setFilters((prev) => ({ ...prev, ...patch }));
    move(0);
  }
  return (
    <>
      <section aria-label="Resumen de gastos" className="grid gap-3 lg:grid-cols-3">
        <div className="card flex flex-col justify-between gap-3 lg:col-span-2">
          <div className="toolbar">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-soft p-2 text-primary">
                <Wallet size={22} />
              </span>
              <div>
                <h2 className="eyebrow">Monto del período</h2>
                <strong className="font-mono text-xl tracking-tight text-primary">
                  {money(summary.total)}
                </strong>{' '}
                <span className="text-xs text-muted">CLP</span>
              </div>
            </div>
            <dl className="flex flex-wrap gap-x-5 gap-y-1 text-right text-xs">
              <div>
                <dt className="text-muted">Pagado</dt>
                <dd className="font-mono text-base font-semibold text-primary">
                  {money(summary.paid)}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Pendiente</dt>
                <dd className="font-mono text-base font-semibold text-warning">
                  {money(summary.pending)}
                </dd>
              </div>
            </dl>
          </div>
          <div className="space-y-1.5">
            <div
              className={
                'h-2 overflow-hidden rounded-full ' +
                (summary.total ? 'bg-warning-bg' : 'bg-sidebar')
              }
              aria-hidden
            >
              <div
                className="h-full rounded-full bg-primary-hover"
                style={{ width: percent + '%' }}
              />
            </div>
            <div className="toolbar text-xs text-muted">
              <span>
                {quantity(rows.length, 'obligación', 'obligaciones')} de{' '}
                {periodLabel(period).toLowerCase()}
              </span>
              {summary.total > 0 && (
                <strong className="text-primary">
                  {percent.toLocaleString('es-CL', { maximumFractionDigits: 1 })}% pagado
                </strong>
              )}
            </div>
          </div>
        </div>
        <div className="card flex flex-col justify-between gap-2 bg-sidebar">
          <div className="toolbar">
            <h2 className="eyebrow">Cuentas vencidas</h2>
            <CalendarClock
              className={summary.overdueCount ? 'text-error' : 'text-primary'}
              size={19}
            />
          </div>
          <div className="flex flex-wrap items-baseline gap-3">
            <strong
              className={'text-3xl ' + (summary.overdueCount ? 'text-error' : 'text-primary')}
            >
              {summary.overdueCount}
            </strong>
            <span className="font-mono font-semibold">{money(summary.overdue)}</span>
          </div>
          <p className="text-xs text-muted">
            Incluidas en el saldo pendiente · {summary.todayCount}{' '}
            {summary.todayCount === 1 ? 'vence' : 'vencen'} hoy
          </p>
        </div>
      </section>
      <section className="card space-y-3" aria-label="Gastos del período">
        <div className="toolbar">
          <div
            className="flex flex-wrap gap-1 rounded-md bg-sidebar p-1"
            role="group"
            aria-label="Situación de pago"
          >
            {(Object.keys(counts) as Filters['status'][]).map((s) => (
              <button
                key={s}
                aria-pressed={filters.status === s}
                onClick={() => change({ status: s })}
                className="min-h-7 rounded px-2 text-xs font-semibold text-muted hover:bg-card/60 aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-xs"
              >
                {s} ({counts[s]})
              </button>
            ))}
          </div>
          <SearchField
            label="Buscar por proveedor, cuenta o descripción"
            value={filters.search}
            onChange={(search) => change({ search })}
          />
        </div>
        <div className="toolbar">
          <div className="flex flex-wrap items-center gap-2">
            <TypeFilter type={filters.type} change={(type) => change({ type })} />
            <select
              className="field h-8 w-auto max-w-full text-xs"
              aria-label="Ordenar gastos"
              value={filters.order}
              onChange={(e) => change({ order: e.target.value as Filters['order'] })}
            >
              {Object.entries(orders).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            <button className="text-link min-h-8" onClick={() => change(defaults)}>
              <X size={14} />
              Limpiar filtros
            </button>
          </div>
          <p className="text-xs text-muted" aria-live="polite">
            Selección · {filtered.length} de {rows.length} ·{' '}
            <strong className="font-mono text-primary">{money(totalOf(filtered))}</strong>
          </p>
        </div>
        <DebtTable
          title="Gastos fijos del período"
          rows={filtered}
          today={today}
          open={open}
          offset={offset}
          move={move}
          empty={!rows.length ? 'Sin obligaciones registradas para este período.' : undefined}
        />
      </section>
    </>
  );
}

function Previous({ rows, period, open, today }: SectionProps) {
  const [expanded, setExpanded] = useState(false);
  const previous = rows.filter((d) => d.period < period);
  return (
    <section className="card space-y-2" aria-label="Pendientes de períodos anteriores">
      <button
        type="button"
        className="toolbar w-full text-left"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <span className="flex items-center gap-2 font-semibold">
          <History size={18} className="shrink-0 text-warning" />
          Pendientes de períodos anteriores ({previous.length})
        </span>
        <span className="flex items-center gap-2">
          <strong className="font-mono text-warning">{money(totalOf(previous))}</strong>
          <ChevronDown size={17} className={expanded ? 'rotate-180' : ''} />
        </span>
      </button>
      <p className="text-xs text-muted">
        Cuentas anteriores a {periodLabel(period).toLowerCase()} que siguen impagas. Se excluyen de
        los totales del período.
      </p>
      {expanded && (
        <DebtTable
          title="Obligaciones anteriores"
          rows={previous}
          open={open}
          today={today}
          empty="No hay cuentas pendientes de períodos anteriores."
        />
      )}
    </section>
  );
}

export function FixedExpensesPage() {
  const { state } = useLocation();
  const [period, setPeriod] = useFormState('expense-period', () =>
    typeof state?.period === 'string' && validPeriod(state.period)
      ? String(state.period)
      : currentPeriod(),
  );
  const today = santiagoToday();
  const monthly = useQuery(debtsQuery(period));
  const pending = useQuery(pendingQuery);
  const { action, open, close, done, notice } = useDebtActions();
  return (
    <div className="page wrap-anywhere">
      <header className="toolbar">
        <div>
          <h1 className="text-[1.75rem] leading-9 font-semibold tracking-tight">
            Gastos fijos mensuales
          </h1>
          <p className="mt-1 text-xs text-muted">
            Los importes corresponden al período de la obligación, aunque se pague en otro mes.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <PeriodSelector label="Período de gastos" period={period} onChange={setPeriod} />
          <DebtControls
            label="Nueva cuenta fija"
            busy={monthly.isFetching || pending.isFetching}
            refresh={() => {
              void monthly.refetch();
              void pending.refetch();
            }}
            add={() => open({ kind: 'new', period })}
          />
        </div>
      </header>
      {notice && (
        <p role="status" className="rounded bg-soft px-3 py-2 text-primary">
          {notice}
        </p>
      )}
      {!monthly.data || monthly.error ? (
        <div className="card">
          <QueryFeedback
            error={monthly.isFetching ? null : monthly.error}
            retry={monthly.refetch}
          />
        </div>
      ) : (
        <Monthly key={period} rows={monthly.data} period={period} today={today} open={open} />
      )}
      {!pending.data || pending.error ? (
        <section className="card">
          <h2 className="section-title">Pendientes de períodos anteriores</h2>
          <QueryFeedback
            error={pending.isFetching ? null : pending.error}
            retry={pending.refetch}
          />
        </section>
      ) : (
        <Previous
          key={'previous-' + period}
          rows={pending.data}
          period={period}
          today={today}
          open={open}
        />
      )}
      {action && <DebtDialog action={action} close={close} done={done} />}
    </div>
  );
}
