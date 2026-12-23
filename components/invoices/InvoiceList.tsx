import { paymentLabel } from '../projects/budget';
import { projectFolio, type ProjectRecord } from '../../types/project.types';
import { Link } from 'react-router-dom';
import type { ProjectRef } from '../../types/finance.types';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import { getInvoices } from '../../api/invoices';
import { invoiceStatuses, type Invoice, type InvoiceStatus } from '../../types/finance.types';
import { money, dueDate } from '../dashboard/format';
import type { Open } from '../finance/actions';
import { Pager } from '../finance/Fields';
import { canDelete, isOverdue } from '../finance/forms';
import { DownloadButton } from '../projects/Documents';
import { EmptyState } from '../ui/ModuleParts';
import { QueryFeedback } from '../ui/QueryFeedback';

export function InvoiceBadge({ invoice }: { invoice: Invoice }) {
  if (invoice.is_draft)
    return (
      <span className="rounded bg-sidebar px-2 py-1 text-caption font-bold text-muted">
        Borrador
      </span>
    );
  const overdue = isOverdue(invoice);
  const tone = overdue
    ? 'bg-error-bg text-error'
    : invoice.status === 'PAID'
      ? 'bg-soft text-primary'
      : invoice.status === 'CANCELLED'
        ? 'bg-sidebar text-muted'
        : 'bg-warning-bg text-warning';
  return (
    <span className={'rounded px-2 py-1 text-caption font-bold ' + tone}>
      {overdue ? 'Vencida' : invoiceStatuses[invoice.status]}
    </span>
  );
}

export function Installments({ project, open }: { project: ProjectRecord; open: Open }) {
  const active = project.invoices.filter((i) => i.status !== 'CANCELLED');
  const numbers =
    project.payment_plan?.map((_, i) => i + 1) ??
    [...new Set(active.map((i) => i.installment_number))].sort((a, b) => a - b);
  return (
    <section className="space-y-2">
      <h2 className="section-title">Plan de pagos con IVA</h2>
      {!!project.commercial?.discount && (
        <p className="notice">
          El plan conserva los importes originales. Precio acordado {money(project.progress.gross)}{' '}
          · Falta facturar {money(project.progress.pending_invoice)} en total. La rebaja no se
          reparte automáticamente entre cuotas.
        </p>
      )}
      {!project.payment_plan && (
        <p className="text-sm text-muted">
          Folio histórico sin plan de pagos. Se muestran las facturas activas.
        </p>
      )}
      <div
        className={
          'grid gap-3 ' +
          (numbers.length === 3 ? 'lg:grid-cols-3' : numbers.length === 2 ? 'md:grid-cols-2' : '')
        }
      >
        {numbers.map((n) => {
          const plan = project.payment_plan?.[n - 1];
          const label = paymentLabel(project.payment_modality, n);
          const rows = active.filter((i) => i.installment_number === n);
          const issued = rows.filter((i) => i.sii_number != null);
          const billed = issued.reduce((sum, i) => sum + i.total_amount, 0);
          const paid = issued.reduce(
            (sum, i) => sum + (i.status === 'PAID' ? i.total_amount : 0),
            0,
          );
          return (
            <article key={n} className="card space-y-2">
              <div className="toolbar">
                <h3 className="font-semibold">{label}</h3>
                {!rows.length && <span className="text-xs text-muted">Sin factura</span>}
              </div>
              {plan && (
                <div className="toolbar rounded bg-sidebar p-2">
                  <span>
                    Previsto · {plan.expected_date ? dueDate(plan.expected_date) : 'Sin fecha'}
                  </span>
                  <strong className="font-mono text-primary">{money(plan.amount)}</strong>
                </div>
              )}
              <div className="toolbar">
                <span>Facturado {money(billed)}</span>
                <span>Cobrado {money(paid)}</span>
              </div>
              {plan && !project.active_closure_adjustment && !project.commercial?.discount && (
                <p className="text-xs text-muted">
                  Saldo de la cuota {money(Math.max(0, plan.amount - billed))}
                </p>
              )}
              {rows.map((invoice) => (
                <div key={invoice.id} className="border-t border-line pt-2 space-y-1">
                  <div className="toolbar">
                    <button
                      className="text-link"
                      onClick={() => open({ kind: 'invoice', id: invoice.id })}
                    >
                      {invoice.is_draft ? 'Editar borrador' : 'Factura N.º ' + invoice.sii_number}
                    </button>
                    <InvoiceBadge invoice={invoice} />
                    <strong className="font-mono">{money(invoice.total_amount)}</strong>
                  </div>
                  <div className="toolbar text-xs text-muted">
                    {invoice.purchase_order_number
                      ? 'OC ' + invoice.purchase_order_number
                      : 'Sin OC'}
                    {!invoice.is_draft && (
                      <span
                        className={
                          'flex items-center gap-1 ' + (isOverdue(invoice) ? 'text-error' : '')
                        }
                      >
                        <CalendarDays size={13} />
                        {invoice.status === 'PAID' && invoice.paid_at
                          ? 'Pago ' + dueDate(invoice.paid_at)
                          : (isOverdue(invoice) ? 'Venció ' : 'Vence ') + dueDate(invoice.due_date)}
                      </span>
                    )}
                    {!invoice.is_draft && invoice.status === 'PENDING' && (
                      <button
                        className="text-link"
                        onClick={() => open({ kind: 'pay', id: invoice.id })}
                      >
                        Registrar pago
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {project.status !== 'PAID' &&
                project.status !== 'CANCELLED' &&
                !(project.payment_modality === 'DOWN_PAYMENT' && n === 3) && (
                  <button
                    className="btn btn-secondary"
                    onClick={() => open({ kind: 'invoice', installment: n })}
                  >
                    {rows.length ? 'Agregar otra factura' : 'Facturar ' + label.toLowerCase()}
                  </button>
                )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function InvoiceList({
  projectId,
  open: dispatch,
}: {
  projectId?: string;
  open: (action: Parameters<Open>[0], project?: ProjectRef) => void;
}) {
  const [status, setStatus] = useState<InvoiceStatus | ''>('');
  const [offset, setOffset] = useState(0);
  const list = useQuery({
    queryKey: ['invoices', projectId, status, offset],
    queryFn: ({ signal }) => getInvoices(projectId, status, offset, signal),
    networkMode: 'always',
    retry: false,
    staleTime: 15000,
  });
  return (
    <section className="space-y-3">
      <div className="toolbar">
        <h2 className="section-title">
          {projectId ? 'Facturas del proyecto' : 'Registro de facturas'}
        </h2>
        <div className="flex flex-wrap gap-2">
          <select
            className="field h-8 w-auto text-xs"
            aria-label="Filtrar facturas"
            value={status}
            onChange={(e) => {
              setOffset(0);
              setStatus(e.target.value as InvoiceStatus | '');
            }}
          >
            <option value="">{projectId ? 'Todos los estados' : 'Todas las facturas'}</option>
            {Object.entries(invoiceStatuses).map(([key]) => (
              <option key={key} value={key}>
                {key === 'PENDING'
                  ? 'Pendientes y borradores'
                  : key === 'PAID'
                    ? 'Pagadas'
                    : 'Anuladas'}
              </option>
            ))}
          </select>
        </div>
      </div>
      {!list.data || list.error ? (
        <QueryFeedback error={list.error} retry={list.refetch} />
      ) : (
        <>
          {!list.data.data.length && (
            <div className="card">
              {!projectId && !status && (
                <button className="btn btn-secondary" onClick={() => dispatch({ kind: 'invoice' })}>
                  Registrar primera factura
                </button>
              )}
              <EmptyState
                message={status ? 'Sin facturas en este estado.' : 'Sin facturas en esta página.'}
              />
            </div>
          )}
          {list.data.data.map((i) => {
            const open: Open = (action) => dispatch(action, i.project);
            return (
              <article
                key={i.id}
                className="card space-y-2"
                aria-label={
                  'Factura ' +
                  (i.sii_number ?? 'sin SII') +
                  ' · ' +
                  paymentLabel(i.project.payment_modality, i.installment_number)
                }
              >
                <div className="toolbar">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-body">
                      {i.sii_number ? 'Factura N.º ' + i.sii_number : 'Factura sin SII'}
                    </strong>
                    <InvoiceBadge invoice={i} />
                    {!projectId && (
                      <Link className="text-link" to={'/folios/detalle/' + i.project.id}>
                        Folio #{projectFolio(i.project)} · {i.project.client.name}
                      </Link>
                    )}
                  </div>
                  <span className="text-xs font-semibold text-muted">
                    {paymentLabel(i.project.payment_modality, i.installment_number)} ·{' '}
                    {i.purchase_order_number
                      ? 'Orden de compra ' + i.purchase_order_number
                      : 'Sin orden de compra'}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-2 rounded bg-surface p-2 sm:grid-cols-3 xl:grid-cols-6">
                  {[
                    ['Emisión', dueDate(i.issue_date)],
                    ['Vencimiento', dueDate(i.due_date)],
                    ['Fecha de pago', i.paid_at ? dueDate(i.paid_at) : '—'],
                    ['Neto', money(i.net_amount)],
                    ['IVA', money(i.iva_amount)],
                    ['Total', money(i.total_amount)],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="eyebrow">{label}</dt>
                      <dd
                        className={
                          'font-mono text-xs font-semibold ' +
                          (label === 'Vencimiento' && isOverdue(i) ? 'text-error' : '')
                        }
                      >
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {(i.payment_method || i.reference_text) && (
                  <p className="text-xs text-muted whitespace-pre-line">
                    {[i.payment_method, i.reference_text].filter(Boolean).join(' · ')}
                  </p>
                )}
                {i.status === 'CANCELLED' && (
                  <p className="rounded bg-sidebar p-2 text-xs">
                    <strong>Nota de crédito N.º {i.credit_note_number}</strong> ·{' '}
                    {i.credit_note_date && dueDate(i.credit_note_date)}{' '}
                    {i.credit_note_reason && ' · ' + i.credit_note_reason}
                    {i.paid_at && ' · El pago anterior queda excluido de los saldos.'}
                  </p>
                )}
                <div className="toolbar">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      className="text-link"
                      onClick={() => open({ kind: 'invoice', id: i.id })}
                    >
                      Editar factura
                    </button>
                    {i.pdf_path ? (
                      <DownloadButton
                        name={
                          'Folio-' +
                          projectFolio(i.project) +
                          '_Factura-' +
                          (i.sii_number ?? 'Borrador')
                        }
                        path={i.pdf_path}
                        folder="invoices"
                      />
                    ) : (
                      <button
                        className="text-link"
                        onClick={() =>
                          open({
                            kind: 'attach',
                            folder: 'invoices',
                            version: i.version,
                            id: i.id,
                            label:
                              'Adjuntar factura · ' +
                              paymentLabel(i.project.payment_modality, i.installment_number),
                          })
                        }
                      >
                        Adjuntar archivo
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {canDelete(i) && (
                      <button
                        className="text-link text-error"
                        onClick={() => open({ kind: 'deleteInvoice', id: i.id })}
                      >
                        Eliminar factura
                      </button>
                    )}
                    {!i.is_draft && i.status !== 'CANCELLED' && (
                      <button
                        className="text-link text-error"
                        onClick={() => open({ kind: 'cancel', id: i.id })}
                      >
                        Anular con nota de crédito
                      </button>
                    )}
                    {i.status === 'PAID' && (
                      <button
                        className="btn btn-secondary"
                        onClick={() => open({ kind: 'reverse', id: i.id })}
                      >
                        Corregir pago
                      </button>
                    )}
                    {!i.is_draft && i.status === 'PENDING' && (
                      <button
                        className="btn btn-secondary"
                        onClick={() => open({ kind: 'pay', id: i.id })}
                      >
                        Registrar pago
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
          <Pager {...list.data.meta} move={setOffset} />
        </>
      )}
    </section>
  );
}
