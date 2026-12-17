import { useQuery } from '@tanstack/react-query';
import { CalendarClock, ChevronDown, History, Wallet, X } from 'lucide-react';
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ServiceHistory } from '../components/debts/ServiceHistory';
import { debtsQuery } from '../api/debts';
import { DebtDialog } from '../components/DebtDialog';
import { PeriodSelector } from '../components/dashboard/PeriodSelector';
import { currentPeriod, money, quantity, periodLabel } from '../components/dashboard/format';
import { DebtControls, DebtTable, TypeFilter } from '../components/debts/DebtTable';
import {
  defaults,
  byStatus,
  groupServices,
  serviceKey,
  missingMonthly,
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
import { recurrences, serviceNames, type Debt } from '../types/debt.types';
import { santiagoToday } from '../utils/values';

interface SectionProps {
  rows: Debt[];
  period: string;
  today: string;
  open: OpenDebt;
}

function Accounts({
  rows,
  period,
  today,
  open,
  history,
  pending,
  focus,
}: SectionProps & { focus?: string; history: (d: Debt) => void; pending: boolean }) {
  const [filters, setFilters] = useState<Filters>({
    ...defaults,
    status: pending ? 'Pendientes' : 'Todas',
  });
  const [offset, move] = useState(0);
  const summary = summarize(rows, today);
  const percent = summary.total ? (100 * summary.paid) / summary.total : 0;
  const matching = filterDebts(
    focus ? rows.filter((d) => d.id === focus) : rows,
    { ...filters, status: 'Todas' },
    today,
  );
  const filtered = byStatus(matching, filters.status, today);
  const countsByStatus = summarize(matching, today);
  const counts = {
    Todas: matching.length,
    Pendientes: countsByStatus.pendingCount,
    Vencidas: countsByStatus.overdueCount,
    Pagadas: countsByStatus.paidCount,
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
                <h2 className="eyebrow">{period ? 'Monto del período' : 'Todos los períodos'}</h2>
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
                {quantity(rows.length, 'cuenta', 'cuentas')} de{' '}
                {period ? periodLabel(period).toLowerCase() : 'todos los períodos'}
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
            <select
              className="field h-8 w-auto max-w-full text-xs"
              aria-label="Filtrar por tipo de cuenta"
              value={filters.recurrence}
              onChange={(e) => change({ recurrence: e.target.value as Filters['recurrence'] })}
            >
              <option value="">Todos los tipos</option>
              {Object.entries(recurrences).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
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
          title="Gastos y cuentas por pagar"
          history={history}
          rows={filtered}
          today={today}
          open={open}
          offset={offset}
          move={move}
          empty={!rows.length ? 'Sin cuentas registradas para este período.' : undefined}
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
          title="Cuentas anteriores"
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
  const location = useLocation();
  return <Expenses key={location.key} />;
}

function Expenses() {
  const { state, search } = useLocation();
  const pending = new URLSearchParams(search).has('pendientes');
  const current = currentPeriod();
  const [period, setPeriod] = useFormState('expense-period', () =>
    typeof state?.period === 'string' && validPeriod(state.period) ? String(state.period) : current,
  );
  const [all, showAll] = useState(pending);
  const [key, setKey] = useState('');
  const [focus, setFocus] = useState<string | undefined>(state?.accountId);
  const today = santiagoToday();
  const query = useQuery(debtsQuery());
  const { action, open, close, done, notice } = useDebtActions();
  const rows = query.data ?? [];
  const groups = groupServices(rows);
  const selected = groups.find((g) => g.key === key);
  const missing = !all && period === current ? missingMonthly(groups, period) : [];
  const accounts = all ? rows : rows.filter((d) => d.period === period);
  const focused = accounts.find((d) => d.id === focus);
  const openAccount: OpenDebt = (next) =>
    open(
      next.kind === 'copy'
        ? { ...next, period: !all && period !== next.debt.period ? period : current }
        : next,
    );

  return (
    <div className="page wrap-anywhere">
      <header className="toolbar">
        <div>
          <h1 className="text-[1.75rem] leading-9 font-semibold tracking-tight">
            Gastos y cuentas por pagar
          </h1>
          <p className="mt-1 text-xs text-muted">
            Cada cuenta se suma en su período, aunque se pague en otro mes.
          </p>
        </div>
        <DebtControls
          label="Nueva cuenta"
          busy={query.isFetching}
          refresh={() => void query.refetch()}
          add={() => open({ kind: 'new', period: all ? current : period })}
        />
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <PeriodSelector
          label="Período de gastos"
          period={period}
          onChange={(value) => {
            setPeriod(value);
            showAll(false);
            setFocus(undefined);
          }}
        />
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            className="accent-primary"
            checked={all}
            onChange={(e) => {
              showAll(e.target.checked);
              setFocus(undefined);
            }}
          />
          Todos los períodos
        </label>
      </div>
      {notice && (
        <p role="status" className="rounded bg-soft px-3 py-2 text-primary">
          {notice}
        </p>
      )}
      {!query.data || query.error ? (
        <div className="card">
          <QueryFeedback error={query.isFetching ? null : query.error} retry={query.refetch} />
        </div>
      ) : (
        <>
          {missing.length > 0 && (
            <section className="card space-y-2">
              <h2 className="section-title">
                <CalendarClock size={18} /> Pendientes de registrar este mes ({missing.length})
              </h2>
              <p className="text-xs text-muted">
                Servicios del mes anterior. Se suman al total solo cuando guardas la cuenta.
              </p>
              {missing.map((d) => (
                <div className="toolbar border-t border-line pt-2" key={d.id}>
                  <span>
                    {[serviceNames[d.service_type], d.provider, d.account_number]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <button
                    className="btn btn-secondary"
                    onClick={() => openAccount({ kind: 'copy', debt: d })}
                  >
                    Usar datos del mes anterior
                  </button>
                </div>
              ))}
            </section>
          )}
          {focused && (
            <div className="toolbar rounded bg-soft p-2">
              <span>Cuenta seleccionada desde notificaciones</span>
              <button className="text-link" onClick={() => setFocus(undefined)}>
                Ver todas las cuentas del período
              </button>
            </div>
          )}
          <Accounts
            key={focused?.id ?? (all ? 'all' : period)}
            focus={focused?.id}
            rows={accounts}
            period={all ? '' : period}
            today={today}
            open={openAccount}
            history={(d) => setKey(serviceKey(d))}
            pending={all && pending}
          />
          {!all && !focused && (
            <Previous
              key={'previous-' + period}
              rows={rows.filter((d) => !d.is_paid)}
              period={period}
              today={today}
              open={openAccount}
            />
          )}
          {selected && !action && (
            <ServiceHistory
              group={selected}
              today={today}
              open={openAccount}
              close={() => setKey('')}
            />
          )}
        </>
      )}
      {action && (
        <DebtDialog
          action={action}
          close={close}
          done={(message) => {
            setKey('');
            setFocus(undefined);
            done(message);
          }}
        />
      )}
    </div>
  );
}
