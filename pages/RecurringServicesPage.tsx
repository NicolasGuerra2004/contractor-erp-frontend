import { useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  CircleCheck,
  CopyPlus,
  History,
  ReceiptText,
  Wallet,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { debtsQuery } from '../api/debts';
import { DebtDialog } from '../components/DebtDialog';
import { currentPeriod, money, quantity } from '../components/dashboard/format';
import { DebtControls, DebtTable, TypeFilter } from '../components/debts/DebtTable';
import {
  groupServices,
  matches,
  serviceKey,
  summarize,
  totalOf,
  type OpenDebt,
  type ServiceGroup,
} from '../components/debts/model';
import { useDebtActions } from '../components/debts/useDebtActions';
import { Dialog } from '../components/ui/Dialog';
import { Period, SearchField, SummaryCard } from '../components/ui/ModuleParts';
import { QueryFeedback } from '../components/ui/QueryFeedback';
import { serviceNames, type ServiceType } from '../types/debt.types';
import { santiagoToday } from '../utils/values';

function ServiceHistory({
  group,
  open,
  close,
  today,
}: {
  group: ServiceGroup;
  open: OpenDebt;
  close: () => void;
  today: string;
}) {
  const { latest, entries } = group;
  const pending = entries.filter((d) => !d.is_paid);
  return (
    <Dialog label="Historial del servicio" className="dialog-panel max-w-6xl" onDismiss={close}>
      <header className="form-bar sticky top-0 z-10 border-b">
        <h2 className="section-title">
          <History size={17} />
          Historial del servicio
        </h2>
        <button className="icon-btn" aria-label="Cerrar historial" onClick={close}>
          <X size={17} />
        </button>
      </header>
      <div className="space-y-3 p-3 wrap-anywhere">
        <div className="toolbar">
          <div>
            <h3 className="font-semibold">
              {[serviceNames[latest.service_type], latest.provider, latest.account_number]
                .filter(Boolean)
                .join(' · ')}
            </h3>
            <p className="text-xs text-muted">
              {quantity(entries.length, 'registro')} · Pendiente de pago {money(totalOf(pending))}
            </p>
          </div>
          <button className="btn" onClick={() => open({ kind: 'copy', debt: latest })}>
            <CopyPlus size={16} />
            Usar último como referencia
          </button>
        </div>
        <DebtTable title="Historial mensual" rows={entries} today={today} open={open} />
      </div>
    </Dialog>
  );
}

export function RecurringServicesPage() {
  const query = useQuery(debtsQuery());
  const [search, setSearch] = useState('');
  const [type, setType] = useState<ServiceType | ''>('');
  const [offset, move] = useState(0);
  const [key, setKey] = useState('');
  const { action, open, close, done, notice } = useDebtActions();
  const period = currentPeriod();
  const today = santiagoToday();
  const rows = query.data ?? [];
  const summary = summarize(
    rows.filter((d) => d.period === period),
    today,
  );
  const groups = groupServices(rows);
  const selected = groups.find((g) => g.key === key);
  const results = groups.filter((g) => matches(g.latest, search, type));
  return (
    <div className="page wrap-anywhere">
      <header className="toolbar">
        <div>
          <p className="eyebrow mb-1 flex items-center gap-1 text-primary">
            <Wallet size={15} />
            Deudas y servicios básicos
          </p>
          <h1 className="text-[1.75rem] leading-9 font-semibold tracking-tight">
            Control de servicios recurrentes
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Period />
          <DebtControls
            label="Nueva deuda"
            busy={query.isFetching}
            refresh={() => void query.refetch()}
            add={() => open({ kind: 'new', period })}
          />
        </div>
      </header>
      {notice && (
        <p role="status" className="rounded bg-soft px-3 py-2 text-primary">
          {notice}
        </p>
      )}
      {query.error || !query.data ? (
        <div className="card">
          <QueryFeedback error={query.isFetching ? null : query.error} retry={query.refetch} />
        </div>
      ) : (
        <>
          <section
            aria-label="Resumen de servicios"
            className="grid grid-cols-2 gap-2 xl:grid-cols-4"
          >
            <SummaryCard
              title="Monto del período"
              icon={Wallet}
              value={money(summary.total)}
              caption={quantity(
                summary.paidCount + summary.pendingCount,
                'obligación',
                'obligaciones',
              )}
            />
            <SummaryCard
              title="Pendiente del período"
              icon={CalendarClock}
              tone={summary.overdueCount ? 'error' : 'warning'}
              value={money(summary.pending)}
              caption={
                summary.overdueCount ? (
                  <span className="font-semibold text-error">
                    {quantity(summary.overdueCount, 'cuenta vencida', 'cuentas vencidas')} ·{' '}
                    {money(summary.overdue)}
                  </span>
                ) : (
                  'Sin cuentas vencidas'
                )
              }
            />
            <SummaryCard
              title="Pagado del período"
              icon={CircleCheck}
              value={money(summary.paid)}
              caption="Incluye pagos de otros meses"
            />
            <SummaryCard
              title="Servicios registrados"
              icon={ReceiptText}
              value={String(groups.length)}
              unit={groups.length === 1 ? 'servicio' : 'servicios'}
              caption="Todos los períodos"
              className="bg-sidebar"
            />
          </section>
          <section className="card space-y-3">
            <div className="toolbar">
              <div>
                <h2 className="section-title">Servicios registrados</h2>
                <p className="mt-1 text-xs text-muted">
                  Última obligación por tipo, proveedor y cuenta. El historial incluye todos los
                  períodos.
                </p>
              </div>
              <span className="rounded bg-sidebar px-2 py-1 text-xs font-semibold text-primary">
                {quantity(results.length, 'servicio')}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SearchField
                label="Buscar por proveedor o cuenta"
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  move(0);
                }}
              />
              <TypeFilter
                type={type}
                change={(v) => {
                  setType(v);
                  move(0);
                }}
              />
              <button
                className="text-link min-h-8"
                onClick={() => {
                  setType('');
                  setSearch('');
                  move(0);
                }}
              >
                <X size={14} />
                Limpiar filtros
              </button>
            </div>
            <DebtTable
              title="Última obligación por servicio"
              rows={results.map((g) => g.latest)}
              history={(d) => setKey(serviceKey(d))}
              today={today}
              open={open}
              offset={offset}
              move={move}
              empty={
                groups.length
                  ? undefined
                  : 'Aún no hay servicios registrados. Crea la primera obligación para comenzar.'
              }
            />
            {groups.length > 0 && (
              <p className="flex items-center gap-1.5 text-xs text-muted">
                <CopyPlus size={15} className="shrink-0 text-primary" />
                Usa un registro como referencia para ingresar otro período. Cada obligación se
                guarda manualmente.
              </p>
            )}
          </section>
          {selected && !action && (
            <ServiceHistory group={selected} today={today} open={open} close={() => setKey('')} />
          )}
        </>
      )}
      {action && (
        <DebtDialog
          action={action}
          close={close}
          done={(message) => {
            setKey('');
            done(message);
          }}
        />
      )}
    </div>
  );
}
