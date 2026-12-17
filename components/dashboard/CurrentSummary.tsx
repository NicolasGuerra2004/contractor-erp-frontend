import { ArrowRight, Folders, HandCoins, ListFilter } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { DashboardReport } from '../../api/reports';
import { EmptyState } from '../ui/ModuleParts';
import { count, money, quantity, reportDate } from './format';

function ProjectSummary({ projects }: Pick<DashboardReport, 'projects'>) {
  const rows = [
    { label: 'Pendientes', value: projects.PENDING, color: 'bg-warning' },
    { label: 'Completados', value: projects.COMPLETED, color: 'bg-primary-hover' },
    { label: 'Cancelados (pagados)', value: projects.PAID, color: 'bg-primary' },
    { label: 'No realizados', value: projects.CANCELLED, color: 'bg-muted' },
  ];
  const total = rows.reduce((sum, row) => sum + row.value, 0);

  return (
    <section className="card flex flex-col gap-3 xl:col-span-5">
      <div className="toolbar">
        <h3 className="section-title">
          <Folders size={18} className="text-primary" aria-hidden /> Proyectos por estado
        </h3>
        <Link to="/folios" className="text-link">
          Ver tablero <ArrowRight size={14} aria-hidden />
        </Link>
      </div>
      {total === 0 ? (
        <EmptyState icon={Folders} message="Sin proyectos registrados." />
      ) : (
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Cantidad actual de proyectos por estado</caption>
          <thead className="bg-sidebar text-muted">
            <tr>
              <th className="px-2 py-1.5" scope="col">
                Estado
              </th>
              <th className="px-2 py-1.5 text-right" scope="col">
                Proyectos
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/50">
            {rows.map((row) => (
              <tr key={row.label}>
                <th className="px-2 py-2.5 font-medium" scope="row">
                  {row.label}
                </th>
                <td className="px-2 py-2.5">
                  <div className="flex items-center justify-end gap-3">
                    <div aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-soft">
                      <div
                        className={`h-full ${row.color}`}
                        style={{ width: `${(100 * row.value) / total}%` }}
                      />
                    </div>
                    <span className="min-w-8 text-right font-mono font-semibold">
                      {count(row.value)}
                    </span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line font-semibold">
              <th scope="row" className="px-2 pt-2">
                Total de proyectos
              </th>
              <td className="px-2 pt-2 text-right font-mono">{count(total)}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}

interface CurrentSummaryProps {
  report: DashboardReport;
  updatedAt: number;
  onCollectionsDetail: () => void;
}

export function CurrentSummary({ report, updatedAt, onCollectionsDetail }: CurrentSummaryProps) {
  const { collections, projects, budgets, outstanding } = report;
  const hasOverdue = collections.overdue_count > 0;
  return (
    <section aria-labelledby="current-heading" className="space-y-3">
      <div className="toolbar">
        <h2
          id="current-heading"
          className="flex flex-wrap items-center gap-2 text-base font-semibold"
        >
          Situación actual
          <span className="rounded bg-soft px-2 py-0.5 text-xs font-medium text-primary">
            {reportDate(updatedAt)}
          </span>
        </h2>
        <p className="text-xs text-muted">Incluye todos los períodos</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {[
          {
            label: 'Trabajos pendientes',
            value: budgets.pending_net,
            detail: quantity(projects.PENDING, 'folio') + ' · presupuesto neto',
            link: '/folios?estado=PENDING',
          },
          {
            label: 'Por facturar de trabajos completados',
            value: budgets.remaining_total,
            detail: quantity(budgets.remaining_count, 'folio') + ' · con IVA',
            link: '/folios?estado=COMPLETED',
          },
          {
            label: 'Cuentas por pagar',
            value: outstanding.amount,
            detail:
              quantity(outstanding.count, 'cuenta') +
              ' · ' +
              outstanding.overdue_count +
              (outstanding.overdue_count === 1 ? ' vencida · ' : ' vencidas · ') +
              outstanding.today_count +
              ' para hoy',
            link: '/gastos?pendientes=1',
          },
        ].map(({ label, value, detail, link }) => (
          <Link key={link} className="card flex flex-col gap-1 hover:border-primary" to={link}>
            <span className="toolbar text-sm font-semibold">
              {label} <ArrowRight size={15} className="text-primary" />
            </span>
            <strong className="mt-auto text-2xl tracking-tight tabular-nums wrap-anywhere">
              {money(value)}
            </strong>
            <span className="text-xs text-muted">{detail}</span>
          </Link>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-12">
        <section className="card flex flex-col gap-3 xl:col-span-7">
          <div className="toolbar">
            <h3 className="section-title">
              <HandCoins size={18} className="text-primary" aria-hidden /> Cuentas por cobrar
            </h3>
            <Link to="/cobranzas" className="text-link">
              Ver cobranzas <ArrowRight size={14} aria-hidden />
            </Link>
          </div>
          {collections.pending_count === 0 ? (
            <EmptyState icon={HandCoins} message="Sin facturas pendientes de cobro." />
          ) : (
            <>
              <dl className="grid flex-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <div className="rounded bg-sidebar p-3">
                  <dt className="toolbar text-xs font-semibold">
                    Total pendiente con IVA
                    <span className="text-caption font-medium text-muted">
                      {quantity(collections.pending_count, 'factura')}
                    </span>
                  </dt>
                  <dd className="my-1 text-xl font-semibold wrap-anywhere tabular-nums">
                    {money(collections.total_receivable)}
                  </dd>
                  <dd className="toolbar text-xs text-muted">
                    Neto{' '}
                    <span className="font-mono">{money(collections.total_receivable_net)}</span>
                  </dd>
                  <dd className="toolbar text-xs text-muted">
                    IVA <span className="font-mono">{money(collections.total_receivable_iva)}</span>
                  </dd>
                </div>
                <div className={`rounded p-3 ${hasOverdue ? 'bg-error-bg/50' : 'bg-surface'}`}>
                  <dt className="toolbar text-xs font-semibold">
                    Saldo vencido con IVA
                    <span className={`text-caption ${hasOverdue ? 'text-error' : 'text-muted'}`}>
                      {quantity(collections.overdue_count, 'factura')}
                    </span>
                  </dt>
                  <dd
                    className={`my-1 text-xl font-semibold wrap-anywhere tabular-nums ${hasOverdue ? 'text-error' : ''}`}
                  >
                    {money(collections.total_overdue)}
                  </dd>
                  <dd className="toolbar text-xs text-muted">
                    Neto <span className="font-mono">{money(collections.total_overdue_net)}</span>
                  </dd>
                  <dd className="toolbar text-xs text-muted">
                    IVA <span className="font-mono">{money(collections.total_overdue_iva)}</span>
                  </dd>
                </div>
              </dl>
              <div className="toolbar">
                <p className="text-xs text-muted">
                  {hasOverdue
                    ? 'El total pendiente incluye el saldo vencido.'
                    : 'Sin facturas vencidas.'}
                </p>
                <button className="text-link" aria-haspopup="dialog" onClick={onCollectionsDetail}>
                  <ListFilter size={14} aria-hidden /> Ver facturas
                </button>
              </div>
            </>
          )}
        </section>
        <ProjectSummary projects={projects} />
      </div>
    </section>
  );
}
