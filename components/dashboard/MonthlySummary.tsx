import {
  ArrowRight,
  ChartColumn,
  CircleCheck,
  CircleDollarSign,
  Clock3,
  FileText,
  Landmark,
  PackageOpen,
  ReceiptText,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { DashboardReport } from '../../api/reports';
import { EmptyState, SummaryCard } from '../ui/ModuleParts';
import { money, periodLabel, quantity } from './format';

function AmountChart({ billing, purchases }: Pick<DashboardReport, 'billing' | 'purchases'>) {
  const amounts = [
    { label: 'Facturado', total: billing.issued_total, net: billing.issued_net },
    { label: 'Cobrado', total: billing.paid_total, net: billing.paid_net },
    { label: 'Compras', total: purchases.total_amount, net: purchases.net_amount },
  ];
  const max = Math.max(...amounts.flatMap((row) => [row.total, row.net]));

  return (
    <section className="card flex flex-col gap-3">
      <div className="toolbar">
        <h3 className="section-title">
          <ChartColumn size={18} className="text-primary" aria-hidden /> Montos del período
        </h3>
        <div aria-hidden className="flex items-center gap-3 text-xs text-muted">
          <span className="flex items-center gap-1">
            <i className="size-2.5 rounded-xs bg-primary" />
            Total
          </span>
          <span className="flex items-center gap-1">
            <i className="size-2.5 rounded-xs bg-primary/40" />
            Neto
          </span>
        </div>
      </div>
      {max === 0 ? (
        <EmptyState
          icon={ChartColumn}
          message="Sin montos de facturación, cobros ni compras en este período."
        />
      ) : (
        <dl className="grid flex-1 grid-cols-[minmax(0,1fr)_max-content] content-evenly gap-3 rounded bg-surface p-3 sm:grid-cols-[auto_minmax(0,1fr)_max-content]">
          {amounts.map(({ label, total, net }) => (
            <div key={label} className="col-span-full grid grid-cols-subgrid items-center gap-y-1">
              <dt className="col-span-full text-xs font-medium sm:col-auto">{label}</dt>
              <dd className="col-span-2 grid grid-cols-subgrid items-center gap-y-1 text-right font-mono text-xs">
                <div
                  aria-hidden
                  className="h-2 rounded-xs bg-primary"
                  style={{ width: `${(100 * total) / max}%` }}
                />
                <span>
                  <span className="sr-only">Total </span>
                  {money(total)}
                </span>
                <div
                  aria-hidden
                  className="h-2 rounded-xs bg-primary/40"
                  style={{ width: `${(100 * net) / max}%` }}
                />
                <span className="text-muted">
                  <span className="sr-only">Neto </span>
                  {money(net)}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function Expenses({ debts, period }: Pick<DashboardReport, 'debts' | 'period'>) {
  const { paid_count, pending_count, paid_amount, pending_amount } = debts;
  const total = paid_amount + pending_amount;

  return (
    <section className="card flex flex-col gap-3">
      <div className="toolbar">
        <h3 className="section-title">
          <Wallet size={18} className="text-primary" aria-hidden /> Cuentas del período
        </h3>
        <Link className="text-link" to="/gastos" state={{ period }}>
          Ver cuentas <ArrowRight size={14} aria-hidden />
        </Link>
      </div>
      {paid_count === 0 && pending_count === 0 ? (
        <EmptyState icon={ReceiptText} message="Sin cuentas registradas para este período." />
      ) : (
        <>
          <dl className="flex flex-1 flex-col gap-2">
            <div className="toolbar flex-1 rounded bg-sidebar p-2.5">
              <dt className="flex items-center gap-2">
                <CircleCheck size={19} className="text-primary" aria-hidden />
                <div>
                  <span className="font-semibold">Pagadas</span>
                  <p className="text-xs text-muted">{quantity(paid_count, 'cuenta')}</p>
                </div>
              </dt>
              <dd className="font-mono text-sm font-semibold text-primary">{money(paid_amount)}</dd>
            </div>
            <div className="toolbar flex-1 rounded bg-warning-bg/50 p-2.5">
              <dt className="flex items-center gap-2">
                <Clock3 size={19} className="text-warning" aria-hidden />
                <div>
                  <span className="font-semibold">Pendientes</span>
                  <p className="text-xs text-muted">{quantity(pending_count, 'cuenta')}</p>
                </div>
              </dt>
              <dd className="font-mono text-sm font-semibold text-warning">
                {money(pending_amount)}
              </dd>
            </div>
          </dl>
          <div>
            <div className="toolbar text-xs text-muted">
              <span>Total comprometido</span>
              <strong className="font-mono text-body text-ink">{money(total)}</strong>
            </div>
            {total > 0 && (
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-warning-bg" aria-hidden>
                <div
                  className="h-full bg-primary-hover"
                  style={{ width: `${(100 * paid_amount) / total}%` }}
                />
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

interface MonthlySummaryProps {
  report: DashboardReport;
  onTaxDetail: () => void;
}

export function MonthlySummary({ report, onTaxDetail }: MonthlySummaryProps) {
  const { period, billing, purchases, debts, tax_balance } = report;
  const noActivity =
    !report.budgets.registered_count &&
    [billing, purchases, debts, tax_balance].every((group) =>
      Object.values(group).every((value) => value === 0),
    );

  return (
    <section aria-labelledby="monthly-heading" className="space-y-3">
      <div className="toolbar">
        <h2
          id="monthly-heading"
          className="flex flex-wrap items-center gap-2 text-base font-semibold"
        >
          Resultados del período
          <span className="rounded bg-soft px-2 py-0.5 text-xs font-medium text-primary">
            {periodLabel(period)}
          </span>
        </h2>
        <span className="text-xs text-muted">
          Pesos chilenos · Totales con IVA salvo indicación de neto
        </span>
      </div>
      {noActivity && (
        <p role="status" className="rounded border border-line bg-sidebar px-3 py-2 text-muted">
          Sin movimientos en los indicadores del mes. La cartera y los proyectos se muestran a la
          fecha.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <SummaryCard
          title="Presupuestos registrados"
          icon={FileText}
          value={money(report.budgets.registered_net)}
          unit="neto"
          caption={quantity(report.budgets.registered_count, 'folio') + ' · por fecha de registro'}
        />
        <SummaryCard
          title="Facturación emitida"
          icon={FileText}
          value={money(billing.issued_total)}
          caption="Por fecha de emisión, sin anuladas"
        />
        <SummaryCard
          title="Cobros recibidos"
          icon={CircleDollarSign}
          value={money(billing.paid_total)}
          caption="Facturas por fecha de pago"
        />
        <SummaryCard
          title="Compras registradas"
          icon={PackageOpen}
          value={money(purchases.total_amount)}
          caption={
            <div className="toolbar gap-1">
              <span>{quantity(purchases.documents_count, 'documento')}</span>
              <span>
                IVA crédito <span className="font-mono">{money(purchases.iva_credit)}</span>
              </span>
            </div>
          }
        />
        <SummaryCard
          title="IVA estimado a pagar"
          icon={Landmark}
          value={money(tax_balance.estimated_iva_to_pay)}
          caption={
            <div className="toolbar gap-1">
              <span>
                Remanente{' '}
                <span className="font-mono">
                  {money(tax_balance.estimated_iva_remaining_credit)}
                </span>
              </span>
              <button className="text-link" aria-haspopup="dialog" onClick={onTaxDetail}>
                Ver IVA <ArrowRight size={13} aria-hidden />
              </button>
            </div>
          }
        />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <AmountChart billing={billing} purchases={purchases} />
        <Expenses debts={debts} period={period} />
      </div>
    </section>
  );
}
