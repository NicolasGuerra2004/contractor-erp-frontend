import { CommercialTerms } from '../components/projects/CommercialTerms';
import { ProjectSupports } from '../components/projects/ProjectSupports';
import { SharedInvoice } from '../components/invoices/SharedInvoice';
import { nextInstallment } from '../components/projects/budget';
import { ProjectState } from '../components/projects/ProjectCard';
import { useClosure } from '../components/projects/closure';
import { Orders } from '../components/projects/Orders';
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
import { Activity, useState, useRef } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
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
import { paymentModes, projectFolio, type ProjectRecord } from '../types/project.types';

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
        <Metric
          label={
            p.effective_net !== undefined && p.effective_net !== p.quoted_net
              ? 'Neto vigente'
              : 'Presupuesto neto'
          }
          value={p.effective_net ?? p.quoted_net}
        />
        <Metric label="Materiales reales" value={costs.actual_materials_net} />
        <Metric
          label="Gastos generales y utilidades"
          value={costs.general_expenses + p.expected_utilities}
        />
        <Metric label="Margen después de materiales" value={p.margin_after_materials} highlight />
      </dl>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        <span>
          Costo presupuestado <b className="font-mono text-ink">{money(costs.budgeted_cost)}</b>
        </span>

        <span>
          Costo presupuestado menos materiales{' '}
          <b className={'font-mono ' + (costs.cost_variance < 0 ? 'text-error' : 'text-ink')}>
            {money(costs.cost_variance)}
          </b>
        </span>
      </div>
      <p className="text-xs text-muted">
        El margen descuenta los materiales reales del neto vigente. Otros costos operativos pueden
        reducir la utilidad final.
      </p>
    </section>
  );
}

function Billing({
  project,
  report,
  onCloseRequest,
  open,
  documents,
}: {
  project: ProjectRecord;
  report?: ProjectReport;
  onCloseRequest: () => void;
  open: (action: Operation) => void;
  documents: () => void;
}) {
  const p = project.progress;
  const adjustment = project.active_closure_adjustment;
  const pending = project.invoices.filter((i) => !i.is_draft && i.status === 'PENDING').length;
  const issued = project.invoices.filter((i) => i.sii_number != null && i.status !== 'CANCELLED');
  const delta = p.gross - p.invoiced;
  const withinTolerance = Math.abs(delta) <= 1000;
  const color = (ok: boolean, warning = false) =>
    ok ? 'text-primary' : warning ? 'text-warning' : 'text-error';
  return (
    <section className="card space-y-3">
      <div className="toolbar">
        <h2 className="section-title">
          <ReceiptText size={17} />
          Facturación y cobros · con IVA
        </h2>
        <span className="text-sm text-muted">
          {pending} {pending === 1 ? 'factura pendiente' : 'facturas pendientes'}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        <Metric
          label={project.commercial?.discount ? 'Precio acordado con IVA' : 'Presupuesto con IVA'}
          value={p.gross}
        />
        <Metric label="Total facturado" value={p.invoiced} />
        <Metric label="Total cobrado" value={p.paid} />
        <Metric label="Pendiente de facturar" value={p.pending_invoice} />
        <Metric
          label="Pendiente de cobrar"
          value={p.invoiced - p.paid}
          note="Solo facturas emitidas"
        />
        <Metric
          label={adjustment ? 'Saldo administrativo' : 'Precio aún no cobrado'}
          value={adjustment ? 0 : Math.max(0, p.gross - p.paid)}
          highlight
          note={adjustment ? 'Incluye el ajuste aceptado' : 'Precio vigente menos cobros'}
        />
      </dl>
      {!adjustment && p.invoiced > p.gross && (
        <p role="status" className="notice">
          Sobrefacturación con IVA de {money(p.invoiced - p.gross)}. Revisa las cuotas antes de
          cerrar.
        </p>
      )}
      {!adjustment && p.paid > p.gross && (
        <p className="notice">Cobrado en exceso · {money(p.paid - p.gross)} con IVA.</p>
      )}
      {adjustment && (
        <div className="notice space-y-1">
          <p>
            Ajuste aceptado: <strong>{money(adjustment.difference)}</strong>
          </p>
          <p>Motivo: {adjustment.reason}</p>
          <p>
            Saldo administrativo final: <strong>{money(0)}</strong>
          </p>
        </div>
      )}
      {!adjustment && !!report?.billing.over_budget_net && (
        <p className="notice">Exceso neto facturado · {money(report.billing.over_budget_net)}.</p>
      )}
      {project.status !== 'CANCELLED' && (
        <div className="space-y-2 border-t border-line pt-3">
          <h3 className="font-semibold">Requisitos para cerrar como pagado</h3>
          <ul className="divide-y divide-line text-sm [&>li]:flex [&>li]:flex-wrap [&>li]:items-center [&>li]:justify-between [&>li]:gap-2 [&>li]:py-2">
            <li className={color(project.status !== 'PENDING')}>
              {project.status === 'PENDING' ? (
                <>
                  Trabajo pendiente <ProjectState project={project} detail completeOnly />
                </>
              ) : (
                '✓ Trabajo completado'
              )}
            </li>
            {!issued.length && (
              <li className="text-error">
                Falta una factura vigente con número SII
                <button
                  className="text-link"
                  onClick={() =>
                    open({ kind: 'invoice', id: project.invoices.find((i) => i.is_draft)?.id })
                  }
                >
                  Revisar factura
                </button>
              </li>
            )}
            {issued.map((i) => (
              <li key={i.id} className={color(i.status === 'PAID')}>
                {i.status === 'PAID' ? '✓ Pagada' : 'Pendiente de pago'} · Factura N.º{' '}
                {i.sii_number} · {money(i.total_amount)}
                {i.status !== 'PAID' && (
                  <button className="text-link" onClick={() => open({ kind: 'invoice', id: i.id })}>
                    Ver factura
                  </button>
                )}
              </li>
            ))}
            {issued.map((i) =>
              /\.pdf$/i.test(i.pdf_path ?? '') ? (
                <li key={'pdf' + i.id} className="text-primary">
                  ✓ PDF de factura N.º {i.sii_number} registrado
                </li>
              ) : (
                <li key={'pdf' + i.id} className="text-error">
                  Falta PDF de factura N.º {i.sii_number}
                  <button
                    className="text-link"
                    onClick={() =>
                      open({
                        kind: 'attach',
                        folder: 'invoices',
                        id: i.id,
                        version: i.version,
                        path: i.pdf_path,
                        label: 'Factura N.º ' + i.sii_number,
                      })
                    }
                  >
                    Adjuntar PDF
                  </button>
                </li>
              ),
            )}
            {!!issued.length && (
              <li className={color(!delta || !!adjustment, withinTolerance)}>
                {adjustment
                  ? '✓ Diferencia aceptada'
                  : !delta
                    ? '✓ Facturación igual al precio vigente'
                    : 'Diferencia entre precio vigente y facturación de ' +
                      money(delta) +
                      (withinTolerance
                        ? ' · Dentro de la tolerancia. Requiere confirmación al cerrar.'
                        : ' · Supera el ajuste menor de $1.000. Revisa el acuerdo comercial.')}
              </li>
            )}
          </ul>
          <div className="rounded bg-surface p-2 text-xs">
            Documentos complementarios · PDF del presupuesto{' '}
            {project.pdf_path ? 'registrado' : 'sin adjuntar'} · Orden de compra{' '}
            {project.requires_order
              ? 'obligatoria'
              : project.requires_order == null
                ? 'por revisar'
                : 'opcional'}{' '}
            {project.orders?.length ? 'registrada' : 'sin registrar'} ·{' '}
            <button className="text-link" onClick={documents}>
              Ver documentos y comprobantes de compra
            </button>
          </div>
          <p className="text-caption text-muted">
            El servidor verifica la disponibilidad de los PDF al cerrar.{' '}
            {p.missing > 0 ? 'Adjunta los documentos pendientes en Documentación.' : ''}
          </p>
          {project.status === 'COMPLETED' && (p.can_close || p.can_close_with_adjustment) && (
            <button type="button" className="btn" onClick={onCloseRequest}>
              {p.can_close ? 'Cerrar como pagado' : 'Cerrar con ajuste de ' + money(p.difference)}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function RelatedProjects({ project }: { project: ProjectRecord }) {
  const parent = project.parent_project;
  const originalId = parent?.id ?? project.id;
  const related = project.related_projects ?? [];
  return (
    <section className="card space-y-2">
      <div className="toolbar">
        <h2 className="section-title">Presupuestos relacionados</h2>
        <Link className="btn btn-secondary" to={`/folios/nuevo?parent=${originalId}`}>
          Crear presupuesto adicional
        </Link>
      </div>
      <ul className="flex flex-wrap gap-2 text-sm">
        {parent && (
          <li>
            <Link className="text-link" to={`/folios/detalle/${parent.id}`}>
              Original {projectFolio(parent)} · {parent.title}
            </Link>
          </li>
        )}
        {related.map((item) => (
          <li key={item.id}>
            <Link className="text-link" to={`/folios/detalle/${item.id}`}>
              Adicional {projectFolio(item)} · {item.title}
            </Link>
          </li>
        ))}
        {!parent && !related.length && (
          <li className="text-muted">Este es el folio original; aún no tiene adicionales.</li>
        )}
      </ul>
    </section>
  );
}

function Budget({ project }: { project: ProjectRecord }) {
  return (
    <section className="card space-y-3">
      <h2 className="section-title">Presupuesto y partidas</h2>
      <dl className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <Metric label="Costo presupuestado" value={project.total_cost} />
        <Metric
          label="Gastos generales y utilidades"
          value={project.general_expenses + project.utilities}
        />
        <Metric
          label="IVA 19%"
          value={(project.commercial?.original_total ?? project.progress.gross) - project.total_net}
        />
        <Metric
          label="Total con IVA"
          value={project.commercial?.original_total ?? project.progress.gross}
        />
        <Metric label="Presupuesto neto" value={project.total_net} highlight />
      </dl>
      <p>Presupuesto realizado por {project.prepared_by || '—'}</p>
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
              {project.details.map((row) =>
                row.heading ? (
                  <tr key={row.item_number}>
                    <th colSpan={6} className="p-2 text-left bg-soft">
                      {row.item_number} · {row.description}
                    </th>
                  </tr>
                ) : (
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
                ),
              )}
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
  const navigate = useNavigate();
  const requestClosure = useClosure();
  const [notice, setNotice] = useState<string>(state?.notice ?? '');
  const [tab, setTab] = useFormState<Tab>(
    'finance-tab',
    state?.section && tabs.some((t) => t.name === state.section)
      ? state.section
      : state?.addOrder
        ? 'Documentación'
        : state?.invoiceId || state?.installment || state?.billing
          ? 'Facturación y cuotas'
          : 'Resumen',
  );
  const attachment = state?.attachInvoice && project.invoices.find((i) => i.id === state.invoiceId);
  const [operation, setOperation] = useFormState<Operation | undefined>(
    'finance-action',
    state?.purchaseId || state?.createPurchase
      ? { kind: 'purchase', id: state.purchaseId }
      : attachment
        ? {
            kind: 'attach',
            id: attachment.id,
            folder: 'invoices',
            version: attachment.version,
            path: attachment.pdf_path,
            label: 'Factura N.º ' + attachment.sii_number,
          }
        : state?.invoiceId || state?.installment || state?.createInvoice
          ? state?.pay
            ? { kind: 'pay', id: state.invoiceId }
            : { kind: 'invoice', id: state.invoiceId ?? undefined, installment: state.installment }
          : undefined,
  );
  const report = useQuery({
    queryKey: ['reports', 'project', project.id],
    queryFn: ({ signal }) => getProjectReport(project.id, signal),
    networkMode: 'always',
    retry: false,
  });
  const order = useRef<(() => boolean) | null>(null);
  const summary = tab === 'Resumen';
  const invoicing = tab === 'Facturación y cuotas';
  const materials = tab === 'Materiales y compras';
  function open(action: Operation) {
    if (order.current && !order.current()) return;
    setNotice('');
    setOperation(action);
  }
  return (
    <div className="min-w-0 wrap-anywhere">
      <header className="space-y-3 border-b border-line bg-sidebar px-3 pt-3 sm:px-4">
        <div className="toolbar">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              className="text-link"
              to="/folios"
              onClick={(e) => {
                if (state?.fromBoard && !e.ctrlKey && !e.metaKey) {
                  e.preventDefault();
                  navigate(-1);
                }
              }}
            >
              <ArrowLeft size={14} />
              Volver a folios
            </Link>
            <strong className="border-l border-line pl-2 font-mono text-primary">
              FOLIO {projectFolio(project)}
            </strong>
            <ProjectState
              detail
              project={project}
              onChanged={() => setNotice('Estado actualizado.')}
            />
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
            <dd className="text-xs text-muted">{project.assignee_email}</dd>
          </div>
          <div>
            <dt className="eyebrow">Modalidad de pago</dt>
            <dd className="font-semibold">{paymentModes[project.payment_modality]}</dd>
            <dd className="text-xs text-muted">Fecha comercial · {dueDate(project.date)}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn"
            onClick={() =>
              open({
                kind: 'invoice',
                installment: nextInstallment(project),
              })
            }
          >
            {project.invoices.length ? 'Agregar otra factura' : 'Registrar factura'}
          </button>
          <button className="btn btn-secondary" onClick={() => open({ kind: 'purchase' })}>
            Registrar compra
          </button>
          <button className="btn btn-secondary" onClick={() => setTab('Documentación')}>
            Adjuntar documentación
          </button>
        </div>
        <div
          className="flex overflow-x-auto justify-between gap-1 lg:justify-start lg:gap-2"
          role="group"
          aria-label="Secciones del proyecto"
        >
          {tabs.map(({ name, short, icon: Icon }) => (
            <button
              key={name}
              aria-label={name}
              aria-pressed={tab === name}
              onClick={() => {
                if (name !== tab && order.current && !order.current()) return;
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
        {(summary || invoicing) && (
          <Billing
            project={project}
            report={report.data}
            open={open}
            documents={() => setTab('Documentación')}
            onCloseRequest={() => requestClosure({ id: project.id })}
          />
        )}
        {project.commercial && (
          <Activity mode={summary || invoicing ? 'visible' : 'hidden'}>
            <CommercialTerms project={project} />
          </Activity>
        )}
        <Activity mode={invoicing ? 'visible' : 'hidden'}>
          <SharedInvoice project={project} />
        </Activity>
        {summary && <RelatedProjects project={project} />}
        {(summary || invoicing) && <Installments project={project} open={open} />}
        {(summary || invoicing || materials) &&
          (!report.data || report.error ? (
            <QueryFeedback error={report.error} retry={report.refetch} />
          ) : (
            <>{(summary || materials) && <Balance report={report.data} />}</>
          ))}
        {summary && <MaterialSummary projectId={project.id} open={open} />}
        {tab === 'Presupuesto y partidas' && <Budget project={project} />}
        {materials && <MaterialList projectId={project.id} open={open} />}
        {invoicing && <InvoiceList projectId={project.id} open={open} />}
        {tab === 'Documentación' && (
          <>
            <Orders beforeLeave={order} project={project} initialOpen={!!state?.addOrder} />

            <Attachments project={project} open={open} />
          </>
        )}
        <Activity mode={tab === 'Documentación' ? 'visible' : 'hidden'}>
          <ProjectSupports project={project} />
        </Activity>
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
  const { key: locationKey } = useLocation();
  const { term } = useParams();
  const project = useQuery(projectQuery(term!));
  return (
    <>
      {(!project.data || project.error) && (
        <div className="page">
          <Link className="text-link" to="/folios">
            <ArrowLeft size={15} />
            Volver a folios
          </Link>
          <QueryFeedback error={project.error} retry={project.refetch} />
        </div>
      )}
      {project.data && <ProjectPanel key={project.data.id + locationKey} project={project.data} />}
    </>
  );
}
