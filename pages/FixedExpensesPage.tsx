import { CalendarClock, Wallet } from 'lucide-react';
import { DebtDialog } from '../components/DebtDialog';
import { EmptyTable, Period, SearchField, SummaryCard } from '../components/ui/ModuleParts';

export function FixedExpensesPage() {
  return (
    <div className="page">
      <header className="toolbar">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[1.75rem] leading-9 font-semibold tracking-tight">
              Gastos fijos mensuales
            </h1>
            <Period />
          </div>
          <p className="mt-1 text-xs text-muted">Cuentas, vencimientos y pagos del período.</p>
        </div>
        <DebtDialog label="Nueva cuenta fija" />
      </header>
      <section aria-label="Resumen de gastos" className="grid gap-3 lg:grid-cols-3">
        <div className="card toolbar lg:col-span-2">
          <div className="flex items-center gap-2">
            <span className="rounded bg-soft p-2 text-primary">
              <Wallet size={22} aria-hidden />
            </span>
            <div>
              <h2 className="eyebrow">Monto mensual comprometido</h2>
              <p>
                <span className="font-mono text-xl">—</span> CLP
              </p>
            </div>
          </div>
          <dl className="flex gap-4 text-right text-xs">
            <div>
              <dt>Pagado</dt>
              <dd className="font-mono text-primary">— CLP</dd>
            </div>
            <div>
              <dt>Pendiente</dt>
              <dd className="font-mono text-warning">— CLP</dd>
            </div>
          </dl>
        </div>
        <SummaryCard
          title="Cuentas pendientes"
          icon={CalendarClock}
          tone="warning"
          unit="cuentas"
          className="bg-sidebar"
        />
      </section>
      <section className="card space-y-3">
        <div className="toolbar">
          <div className="flex gap-1 rounded bg-sidebar p-1">
            {['Todas', 'Pendientes', 'Pagadas'].map((label) => (
              <button
                key={label}
                className="rounded px-2 py-1 text-xs font-medium text-muted first:bg-card"
                disabled
              >
                {label}
              </button>
            ))}
          </div>
          <SearchField label="Buscar por proveedor o cuenta" />
        </div>
        <EmptyTable
          title="Gastos fijos del período"
          columns={[
            'Proveedor',
            'Categoría',
            'Vencimiento',
            'Monto (CLP)',
            'Estado',
            'Fecha de pago',
          ]}
          message="El listado de gastos fijos aún no está disponible."
        />
      </section>
    </div>
  );
}
