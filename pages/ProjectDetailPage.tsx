import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Building2,
  ChartNoAxesCombined,
  ClipboardList,
  Files,
  Package,
  Pencil,
  ReceiptText,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { projectQuery } from '../api/projects';
import { getProjectReport, type ProjectReport } from '../api/reports';
import { formatRut } from '../components/clients/rut';
import { dueDate, money } from '../components/dashboard/format';
import type { Operation } from '../components/finance/actions';
import { Attachments } from '../components/finance/Attachments';
import { FinanceDialog } from '../components/finance/FinanceDialog';
import { Installments, InvoiceList } from '../components/invoices/InvoiceList';
import { MaterialList, MaterialSummary } from '../components/materials/MaterialList';
import { QueryFeedback } from '../components/ui/QueryFeedback';
import { useFormState } from '../context/sessionDraft';
import { paymentModes, projectStatuses, type ProjectRecord } from '../types/project.types';

const tabs = [
  { name: 'Resumen', short: 'Resumen', icon: ChartNoAxesCombined },
  { name: 'Presupuesto y partidas', short: 'Presupuesto', icon: ClipboardList },
  { name: 'Materiales y compras', short: 'Compras', icon: Package },
  { name: 'Facturación y cuotas', short: 'Facturas', icon: ReceiptText },
  { name: 'Documentación', short: 'Archivos', icon: Files },
] as const;
type Tab = (typeof tabs)[number]['name'];

function Metric({
  label,
  value,
  note,
  highlight,
}: {
  label: string;
  value: number;
  note?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={'min-w-0 rounded-lg p-3 ' + (highlight ? 'bg-primary text-card' : 'bg-surface')}
    >
      <dt className={'text-xs font-semibold ' + (highlight ? '' : 'text-muted')}>{label}</dt>
      <dd
        className={
          'mt-1 font-mono text-[clamp(0.9rem,1.26vw,1.2rem)] font-semibold ' +
          (!highlight && value < 0 ? 'text-error' : '')
        }
      >
        {money(value)}
      </dd>
      {note && (
        <dd className={'mt-1 text-caption ' + (highlight ? 'text-soft' : 'text-muted')}>{note}</dd>
      )}
    </div>
  );
}

function Balance({ report }: { report: ProjectReport }) {
  const { costs, profitability: p } = report;
  return (
    <section className="card space-y-2">
      <h2 className="section-title">
        <ChartNoAxesCombined size={18} className="text-primary" />
        Balance del folio
      </h2>
      <dl className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <Metric label="Presupuesto neto" value={p.quoted_net} />
        <Metric label="Materiales reales" value={costs.actual_materials_net} />
        <Metric label="Gastos generales" value={costs.general_expenses} />
        <Metric label="Margen después de materiales" value={p.margin_after_materials} highlight />
      </dl>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        <span>
          Costo presupuestado <b className="font-mono text-ink">{money(costs.budgeted_cost)}</b>
        </span>
        <span>
          Utilidad esperada <b className="font-mono text-ink">{money(p.expected_utilities)}</b>
        </span>
        <span>
          Costo presupuestado menos materiales{' '}
          <b className={'font-mono ' + (costs.cost_variance < 0 ? 'text-error' : 'text-ink')}>
            {money(costs.cost_variance)}
          </b>
        </span>
      </div>
      <p className="text-xs text-muted">
        El margen descuenta materiales y gastos generales del presupuesto neto. Otros costos
        operativos pueden reducir la utilidad final.
      </p>
    </section>
  );
}

function Billing({ report, pending }: { report: ProjectReport; pending: number }) {
  const b = report.billing;
  return (
    <section className="card space-y-2">
      <div className="toolbar">
        <h2 className="section-title">
          <ReceiptText size={17} className="text-primary" />
          Facturación y cobros
        </h2>
        <span className="rounded bg-sidebar px-2 py-1 text-xs font-semibold">
          {pending} {pending === 1 ? 'factura pendiente' : 'facturas pendientes'}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <Metric
          label="Total facturado"
          value={b.invoiced_total}
          note={'Neto ' + money(b.invoiced_net)}
        />
        <Metric label="Total cobrado" value={b.paid_total} note="Pagos con IVA" />
        <Metric label="Saldo por cobrar" value={b.pending_collection} note="Incluye IVA" />
        <Metric
          label="Por facturar · neto"
          value={b.pending_to_invoice_net}
          note={'Exceso neto ' + money(b.over_budget_net)}
        />
      </dl>
      {b.over_budget_net > 0 && (
        <p role="status" className="notice">
          El neto facturado supera el presupuesto en <strong>{money(b.over_budget_net)}</strong>.
        </p>
      )}
    </section>
  );
}

function Budget({ project }: { project: ProjectRecord }) {
  return (
    <section className="card space-y-3">
      <h2 className="section-title">Presupuesto y partidas</h2>
      <dl className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <Metric label="Costo presupuestado" value={project.total_cost} />
        <Metric label="Gastos generales" value={project.general_expenses} />
        <Metric label="Utilidad esperada" value={project.utilities} />
        <Metric label="Presupuesto neto" value={project.total_net} highlight />
      </dl>
      {project.details.length ? (
        <div className="overflow-x-auto rounded border border-line">
          <table
            className="budget-table w-full text-right text-xs"
            aria-label="Partidas del presupuesto"
          >
            <thead className="table-head text-right">
              <tr>
                <th>Ítem</th>
                <th className="text-left">Descripción</th>
                <th>Unidad</th>
                <th>Cantidad</th>
                <th>Precio unitario</th>
                <th>Total (CLP)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {project.details.map((row) => (
                <tr key={row.item_number} className="font-mono [&>td]:p-2">
                  <td className="max-lg:hidden">{row.item_number}</td>
                  <td className="col-span-2 min-w-36 text-left font-sans max-lg:font-semibold">
                    <span className="lg:hidden">{row.item_number}. </span>
                    {row.description}
                  </td>
                  <td data-label="Unidad">{row.unit}</td>
                  <td data-label="Cantidad">{Number(row.quantity).toLocaleString('es-CL')}</td>
                  <td data-label="Precio unitario">{money(row.unit_price)}</td>
                  <td data-label="Total (CLP)" className="font-semibold">
                    {money(row.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-muted">Presupuesto sin partidas registradas.</p>
      )}
    </section>
  );
}

function ProjectPanel({ project }: { project: ProjectRecord }) {
  const { state } = useLocation();
  const [notice, setNotice] = useState<string>(state?.notice ?? '');
  const [tab, setTab] = useFormState<Tab>('finance-tab', 'Resumen');
  const [operation, setOperation] = useFormState<Operation | undefined>(
    'finance-action',
    undefined,
  );
  const report = useQuery({
    queryKey: ['reports', 'project', project.id],
    queryFn: ({ signal }) => getProjectReport(project.id, signal),
    networkMode: 'always',
    retry: false,
  });
  const summary = tab === 'Resumen';
  const invoicing = tab === 'Facturación y cuotas';
  const materials = tab === 'Materiales y compras';
  function open(action: Operation) {
    setNotice('');
    setOperation(action);
  }
  return (
    <div className="min-w-0 wrap-anywhere">
      <header className="space-y-3 border-b border-line bg-sidebar px-3 pt-3 sm:px-4">
        <div className="toolbar">
          <div className="flex flex-wrap items-center gap-2">
            <Link className="text-link" to="/folios">
              <ArrowLeft size={14} />
              Volver al tablero
            </Link>
            <strong className="border-l border-line pl-2 font-mono text-primary">
              FOLIO #{project.sheet}
            </strong>
            <span
              className={
                'rounded px-2 py-1 text-caption font-semibold ' +
                (project.status === 'PENDING'
                  ? 'bg-warning-bg text-warning'
                  : project.status === 'CANCELLED'
                    ? 'bg-error-bg text-error'
                    : 'bg-selected text-primary')
              }
            >
              {projectStatuses[project.status]}
            </span>
          </div>
          <Link
            className="btn btn-secondary max-sm:px-2"
            aria-label="Editar folio"
            to={'/folios/editar/' + project.id}
          >
            <Pencil size={15} />
            <span className="hidden sm:inline">Editar folio</span>
          </Link>
        </div>
        <h1 className="text-xl leading-tight font-semibold tracking-tight">{project.title}</h1>
        <dl className="card grid grid-cols-2 gap-3 xl:grid-cols-4">
          <div>
            <dt className="eyebrow">Presupuesto neto</dt>
            <dd className="font-mono text-lg font-bold text-primary">{money(project.total_net)}</dd>
          </div>
          <div>
            <dt className="eyebrow">Cliente mandante</dt>
            <dd className="flex items-center gap-1 font-semibold">
              <Building2 size={14} className="shrink-0" />
              {project.client.name}
            </dd>
            <dd className="font-mono text-xs text-muted">{formatRut(project.client.rut)}</dd>
          </div>
          <div>
            <dt className="eyebrow">Lugar de trabajo</dt>
            <dd className="font-semibold">{project.work_place || '—'}</dd>
            <dd className="text-xs text-muted">Responsable · {project.assignee || '—'}</dd>
          </div>
          <div>
            <dt className="eyebrow">Modalidad de pago</dt>
            <dd className="font-semibold">{paymentModes[project.payment_modality]}</dd>
            <dd className="text-xs text-muted">Fecha comercial · {dueDate(project.date)}</dd>
          </div>
        </dl>
        <div
          className="flex justify-between gap-1 lg:justify-start lg:gap-2"
          role="group"
          aria-label="Secciones del proyecto"
        >
          {tabs.map(({ name, short, icon: Icon }) => (
            <button
              key={name}
              aria-label={name}
              aria-pressed={tab === name}
              onClick={() => {
                setNotice('');
                setTab(name);
              }}
              className="flex min-h-9 flex-col items-center justify-center gap-1 border-b-2 border-transparent py-1 text-caption font-semibold text-muted hover:bg-soft aria-pressed:border-primary aria-pressed:text-primary sm:text-xs lg:flex-row lg:gap-1.5 lg:px-1.5"
            >
              <Icon size={15} />
              <span className="lg:hidden">{short}</span>
              <span className="hidden lg:inline">{name}</span>
            </button>
          ))}
        </div>
      </header>
      <div className="page">
        {notice && (
          <p role="status" className="rounded bg-soft p-2 text-primary">
            {notice}
          </p>
        )}
        {summary && <Installments invoices={project.invoices} open={open} />}
        {(summary || invoicing || materials) &&
          (!report.data || report.error ? (
            <QueryFeedback error={report.error} retry={report.refetch} />
          ) : (
            <>
              {(summary || invoicing) && (
                <Billing
                  report={report.data}
                  pending={
                    project.invoices.filter((i) => !i.is_draft && i.status === 'PENDING').length
                  }
                />
              )}
              {(summary || materials) && <Balance report={report.data} />}
            </>
          ))}
        {summary && <MaterialSummary projectId={project.id} open={open} />}
        {tab === 'Presupuesto y partidas' && <Budget project={project} />}
        {materials && <MaterialList projectId={project.id} open={open} />}
        {invoicing && <InvoiceList projectId={project.id} open={open} />}
        {tab === 'Documentación' && <Attachments project={project} open={open} />}
      </div>
      {operation && (
        <FinanceDialog
          project={project}
          operation={operation}
          close={() => setOperation(undefined)}
          done={(message) => {
            setOperation(undefined);
            setNotice(message);
          }}
        />
      )}
    </div>
  );
}

export function ProjectDetailPage() {
  const { term } = useParams();
  const project = useQuery(projectQuery(term!));
  return (
    <>
      {(!project.data || project.error) && (
        <div className="page">
          <Link className="text-link" to="/folios">
            <ArrowLeft size={15} />
            Volver al tablero
          </Link>
          <QueryFeedback error={project.error} retry={project.refetch} />
        </div>
      )}
      {project.data && <ProjectPanel key={project.data.id} project={project.data} />}
    </>
  );
}
