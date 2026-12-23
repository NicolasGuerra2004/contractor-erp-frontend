import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  Files,
  ExternalLink,
  MapPin,
  Pencil,
  ReceiptText,
  Users,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { projectQuery } from '../../api/projects';
import { projectFolio, paymentModes, type ProjectRecord } from '../../types/project.types';
import { formatRut } from '../clients/rut';
import { money, dueDate } from '../dashboard/format';
import { nextInstallment } from './budget';
import { InvoiceBadge } from '../invoices/InvoiceList';
import { MaterialSummary } from '../materials/MaterialList';
import { QueryFeedback } from '../ui/QueryFeedback';
import { ProjectState } from './ProjectCard';
import { useClosure } from './closure';

const sections = ['Facturas', 'Órdenes de compra', 'Compras', 'Datos de obra'] as const;
function nextAction(project: ProjectRecord) {
  const p = project.progress;
  if (project.status === 'CANCELLED')
    return ['Trabajo no realizado', 'El presupuesto queda como referencia.'];
  if (project.status === 'PAID')
    return ['Folio cerrado y pagado', 'Consulta los documentos y pagos en la ficha.'];
  if (project.status === 'PENDING')
    return ['Trabajo pendiente', 'Marca el trabajo como completado cuando haya terminado.'];
  if (project.commercial?.action === 'REVIEW')
    return [
      'Diferencia en revisión',
      'Resuelve la diferencia comercial en la ficha antes de cerrar.',
    ];
  if (p.can_close || p.can_close_with_adjustment)
    return [
      'Revisar cierre',
      p.can_close
        ? 'Facturas pagadas y documentos completos.'
        : 'Revisa la diferencia antes de confirmar el cierre.',
    ];
  if (p.pending_invoice > 0) {
    if (project.requires_order && !project.orders.length)
      return ['Falta la orden de compra', 'Registra la OC con su PDF antes de facturar.'];
    return [
      p.issued ? 'Facturación parcial' : 'Trabajo por facturar',
      'Quedan ' + money(p.pending_invoice) + ' por facturar con IVA.',
    ];
  }
  if (p.pending_payment > 0)
    return ['Pago pendiente', 'Quedan ' + money(p.pending_payment) + ' en facturas por cobrar.'];
  return [
    'Revisar cierre',
    p.missing
      ? 'Faltan documentos de facturas vigentes.'
      : 'Revisa los importes y requisitos de cierre.',
  ];
}

function FinancialSummary({ project }: { project: ProjectRecord }) {
  const { gross, invoiced, paid, pending_invoice } = project.progress;
  const due = invoiced - paid;
  const amounts = [
    ['Cobrado', paid, '#21805a'],
    ['Por cobrar', due, '#6797cf'],
    ['Por facturar', pending_invoice, '#edba58'],
  ] as const;
  const adjustment = project.active_closure_adjustment;
  const showBar =
    gross > 0 &&
    !adjustment &&
    project.status !== 'CANCELLED' &&
    paid + due + pending_invoice === gross;
  return (
    <section className="folio-finance">
      <div className="toolbar">
        <h3 className="text-base font-bold tracking-tight">Resumen financiero</h3>
        <span>CLP con IVA</span>
      </div>
      <div className="toolbar">
        <span>
          {project.commercial?.discount ? 'Precio acordado' : 'Presupuesto'} <b>{money(gross)}</b>
        </span>
        <span>
          Facturado <b>{money(invoiced)}</b>
        </span>
      </div>
      {showBar && (
        <div className="folio-bar" aria-hidden>
          {amounts.map(
            ([label, n, color]) =>
              n > 0 && <span key={label} style={{ flex: n, backgroundColor: color }} />,
          )}
        </div>
      )}
      <dl>
        {amounts.map(([label, n, color]) => (
          <div key={label}>
            <dt>
              <i style={{ backgroundColor: color }} />
              {label}
            </dt>
            <dd>{money(n)}</dd>
          </div>
        ))}
      </dl>
      {adjustment ? (
        <p>Ajuste de cierre · {money(adjustment.difference)}</p>
      ) : (
        invoiced > gross && (
          <p className="text-warning">Facturado en exceso · {money(invoiced - gross)}</p>
        )
      )}
    </section>
  );
}

function Summary({ project }: { project: ProjectRecord }) {
  const [selectedTab, setTab] = useState<(typeof sections)[number]>();
  const requestClosure = useClosure();
  const { progress: p, orders, invoices, status } = project;
  const to = '/folios/detalle/' + project.id;
  const detail = (options: object = {}) => ({ to, state: { fromBoard: true, ...options } });
  const [title, message] = nextAction(project);
  const closed = status === 'PAID' || status === 'CANCELLED';
  const close = !closed && (p.can_close || p.can_close_with_adjustment);
  const needOrder = project.requires_order && !orders.length;
  const count = [invoices.length, orders.length, project.materials?.length ?? 0];
  const tab = selectedTab ?? sections.find((_, i) => count[i] > 0) ?? 'Datos de obra';
  const orderLink = (
    <Link className="text-link" {...detail({ addOrder: true })}>
      Registrar OC
    </Link>
  );
  const billingLink = (
    <Link className="text-link" {...detail({ billing: true })}>
      Revisar cobro <ArrowRight size={14} />
    </Link>
  );
  const invoiceLink = (
    <Link
      className="text-link"
      {...detail({ createInvoice: true, installment: nextInstallment(project) })}
    >
      Registrar factura
    </Link>
  );
  return (
    <>
      <div className="folio-summary-head">
        <div className="toolbar">
          <div className="flex flex-wrap items-center gap-2">
            <b className="text-primary">Folio #{projectFolio(project)}</b>
            <ProjectState project={project} />
          </div>
          <div className="flex items-center gap-3">
            <Link className="text-link" {...detail()}>
              Abrir ficha <ExternalLink size={14} />
            </Link>
            <Link
              title="Editar folio"
              aria-label="Editar folio"
              className="icon-btn"
              state={{ fromBoard: true }}
              to={'/folios/editar/' + project.id}
            >
              <Pencil size={16} />
            </Link>
          </div>
        </div>
        <h2>{project.title}</h2>
        <div className="folio-meta">
          <span>
            <Building2 />
            {project.client.name}
          </span>
          {project.work_place && (
            <span>
              <MapPin />
              {project.work_place}
            </span>
          )}
          <span title="Fecha comercial">
            <CalendarDays />
            {dueDate(project.date)}
          </span>
        </div>
      </div>
      <section className="folio-task">
        <span className="folio-emblem">
          {closed || close ? <ClipboardCheck size={18} /> : <ReceiptText size={18} />}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold">{title}</h3>
          <p className="text-xs text-muted">{message}</p>
        </div>
        <div className="folio-actions">
          {closed ? (
            <Link className="text-link" {...detail(status === 'PAID' ? { billing: true } : {})}>
              {status === 'PAID' ? 'Ver facturas' : 'Ver datos'}
            </Link>
          ) : status === 'PENDING' ? (
            <ProjectState project={project} detail completeOnly />
          ) : close || (!p.pending_invoice && !p.pending_payment) ? (
            <button className="text-link" onClick={() => requestClosure({ id: project.id })}>
              Revisar cierre
            </button>
          ) : (
            p.pending_invoice > 0 && (needOrder ? orderLink : invoiceLink)
          )}
          {!closed && p.pending_payment > 0 && billingLink}
        </div>
      </section>
      <FinancialSummary project={project} />
      <div className="folio-tabs" role="group" aria-label="Resumen del folio">
        {sections.map((name, i) => (
          <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
            {name}
            {count[i] != null && <span className="folio-count">{count[i]}</span>}
          </button>
        ))}
      </div>
      <div className="folio-sheet" key={tab}>
        {tab === 'Facturas' && (
          <>
            {invoices.length ? (
              <div className="overflow-auto">
                <table className="folio-invoices" aria-label="Facturas del folio">
                  <thead>
                    <tr>
                      <th>N.º SII</th>
                      <th>OC</th>
                      <th>Vencimiento</th>
                      <th>Estado</th>
                      <th className="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((i) => (
                      <tr key={i.id}>
                        <td>
                          <Link className="text-link" {...detail({ invoiceId: i.id })}>
                            {i.sii_number ? '#' + i.sii_number : 'Ver borrador'}
                          </Link>
                        </td>
                        <td data-label="OC">{i.purchase_order_number || '—'}</td>
                        <td data-label="Vencimiento">{i.due_date ? dueDate(i.due_date) : '—'}</td>
                        <td>
                          <InvoiceBadge invoice={i} />
                        </td>
                        <td className="text-right font-semibold">{money(i.total_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="folio-empty">Sin facturas registradas.</p>
            )}
            <div className="toolbar">
              <Link className="text-link" {...detail({ billing: true })}>
                Facturación y cuotas
              </Link>
              {!closed && (!p.pending_invoice || status === 'PENDING' || close) && invoiceLink}
              {p.pending_payment > 0 && <span>Saldo por cobrar · {money(p.pending_payment)}</span>}
            </div>
          </>
        )}
        {tab === 'Órdenes de compra' && (
          <>
            {orders.length ? (
              <div className="overflow-auto">
                <table aria-label="Órdenes del folio">
                  <thead>
                    <tr>
                      <th>Orden de compra</th>
                      <th>Fecha</th>
                      <th>Facturas vinculadas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <td>{o.number}</td>
                        <td>{dueDate(o.date)}</td>
                        <td>
                          {invoices
                            .filter(
                              (i) =>
                                i.purchase_order_number === o.number && i.status !== 'CANCELLED',
                            )
                            .map((i) => (i.sii_number ? '#' + i.sii_number : 'Borrador'))
                            .join(', ') || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="folio-empty">Sin órdenes registradas.</p>
            )}
            <div className="toolbar">
              <span>
                {project.requires_order == null
                  ? 'Requisito sin definir'
                  : project.requires_order
                    ? 'Obligatoria para facturar'
                    : 'Opcional para facturar'}
              </span>
              <Link className="text-link" {...detail({ section: 'Documentación' })}>
                Documentación
              </Link>
              {!closed &&
                (!needOrder || status === 'PENDING' || !p.pending_invoice || close) &&
                orderLink}
            </div>
          </>
        )}
        {tab === 'Compras' && <Purchases project={project} />}
        {tab === 'Datos de obra' && (
          <>
            <div className="folio-work-details">
              <section>
                <h3>
                  <Users size={16} />
                  Cliente y responsables
                </h3>
                <dl>
                  <dt>RUT del cliente</dt>
                  <dd>{formatRut(project.client.rut)}</dd>
                  <dt>Responsable</dt>
                  <dd>{project.assignee || <span>Sin asignar</span>}</dd>
                  <dt>Preparado por</dt>
                  <dd>{project.prepared_by || <span>Sin indicar</span>}</dd>
                </dl>
              </section>
              <section>
                <h3>
                  <Wallet size={16} />
                  Presupuesto y pago
                </h3>
                <dl>
                  <dt>Forma de pago</dt>
                  <dd>{paymentModes[project.payment_modality]}</dd>
                  <dt>Presupuesto neto</dt>
                  <dd>{money(project.total_net)}</dd>
                  <dt>IVA</dt>
                  <dd>
                    {money((project.commercial?.original_total ?? p.gross) - project.total_net)}
                  </dd>
                </dl>
              </section>
            </div>
            <div className="folio-work-links">
              <Link className="text-link" {...detail({ section: 'Presupuesto y partidas' })}>
                <ClipboardList size={15} />
                Presupuesto y partidas
              </Link>
              <Link className="text-link" {...detail({ section: 'Documentación' })}>
                <Files size={15} />
                Documentación
              </Link>
            </div>
          </>
        )}
      </div>
    </>
  );
}

function Purchases({ project }: { project: ProjectRecord }) {
  const navigate = useNavigate();
  const to = '/folios/detalle/' + project.id;
  return (
    <>
      <MaterialSummary
        projectId={project.id}
        open={({ id }) =>
          navigate(to, {
            state: { fromBoard: true, purchaseId: id, section: 'Materiales y compras' },
          })
        }
      />
      <div className="toolbar">
        <Link
          className="text-link"
          to={to}
          state={{ fromBoard: true, section: 'Materiales y compras' }}
        >
          Materiales y compras
        </Link>
        <Link className="text-link" to={to} state={{ fromBoard: true, createPurchase: true }}>
          Registrar compra
        </Link>
      </div>
    </>
  );
}

export function FolioSummary({ id, back }: { id: string; back?: () => void }) {
  const result = useQuery({ ...projectQuery(id), staleTime: 15000 });
  return (
    <article className="folio-pane folio-preview" aria-label="Ficha resumida">
      {back && (
        <button className="text-link mx-4 mt-3" onClick={back}>
          <ArrowLeft size={16} />
          Volver
        </button>
      )}
      {!result.data || result.error ? (
        <div className="p-5">
          <QueryFeedback error={result.error} retry={result.refetch} />
        </div>
      ) : (
        <Summary project={result.data} />
      )}
    </article>
  );
}
