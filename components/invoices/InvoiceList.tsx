import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Plus } from 'lucide-react';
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

export function Installments({ invoices, open }: { invoices: Invoice[]; open: Open }) {
  const active = invoices
    .filter((i) => i.status !== 'CANCELLED')
    .sort((a, b) => a.installment_number - b.installment_number);
  return (
    <section className="space-y-2">
      <div className="toolbar">
        <h2 className="section-title">Facturación por cuota</h2>
        <button className="btn btn-secondary" onClick={() => open({ kind: 'invoice' })}>
          <Plus size={15} />
          Registrar factura
        </button>
      </div>
      {active.length ? (
        <div className="grid gap-3 lg:grid-cols-3">
          {active.map((i) => (
            <article className="card space-y-2" key={i.id}>
              <div className="toolbar">
                <h3 className="font-semibold">Cuota {i.installment_number}</h3>
                <InvoiceBadge invoice={i} />
              </div>
              <div className="toolbar">
                <strong className="font-mono text-lg">{money(i.total_amount)}</strong>
                <span className="text-xs text-muted">
                  {i.sii_number ? 'SII N.º ' + i.sii_number : 'Sin número SII'}
                </span>
              </div>
              <div className="toolbar text-xs text-muted">
                <span>
                  {i.purchase_order_number ? 'Orden ' + i.purchase_order_number : 'Sin OC'}
                </span>
                <span className={'flex items-center gap-1 ' + (isOverdue(i) ? 'text-error' : '')}>
                  <CalendarDays size={13} />
                  {i.status === 'PAID' && i.paid_at
                    ? 'Pago ' + dueDate(i.paid_at)
                    : (i.is_draft ? 'Fecha prevista ' : isOverdue(i) ? 'Venció ' : 'Vence ') +
                      dueDate(i.due_date)}
                </span>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="card text-muted">No hay facturas activas en este folio.</p>
      )}
    </section>
  );
}

export function InvoiceList({ projectId, open }: { projectId: string; open: Open }) {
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
        <h2 className="section-title">Facturas del proyecto</h2>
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
            <option value="">Todos los estados</option>
            {Object.entries(invoiceStatuses).map(([key, value]) => (
              <option key={key} value={key}>
                {key === 'PENDING' ? 'Pendientes y borradores' : value}
              </option>
            ))}
          </select>
          <button className="btn" onClick={() => open({ kind: 'invoice' })}>
            <Plus size={15} />
            Registrar factura
          </button>
        </div>
      </div>
      {!list.data || list.error ? (
        <QueryFeedback error={list.error} retry={list.refetch} />
      ) : (
        <>
          {!list.data.data.length && (
            <div className="card">
              <EmptyState
                message={status ? 'Sin facturas en este estado.' : 'Sin facturas en esta página.'}
              />
            </div>
          )}
          {list.data.data.map((i) => (
            <article
              key={i.id}
              className="card space-y-2"
              aria-label={
                'Factura ' + (i.sii_number ?? 'sin SII') + ' cuota ' + i.installment_number
              }
            >
              <div className="toolbar">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-body">
                    {i.sii_number ? 'Factura N.º ' + i.sii_number : 'Factura sin SII'}
                  </strong>
                  <InvoiceBadge invoice={i} />
                </div>
                <span className="text-xs font-semibold text-muted">
                  Cuota {i.installment_number} ·{' '}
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
                  <button className="text-link" onClick={() => open({ kind: 'invoice', id: i.id })}>
                    Editar factura
                  </button>
                  {i.pdf_path ? (
                    <DownloadButton path={i.pdf_path} folder="invoices" />
                  ) : (
                    <button
                      className="text-link"
                      onClick={() =>
                        open({
                          kind: 'attach',
                          folder: 'invoices',
                          version: i.version,
                          id: i.id,
                          label: 'Adjuntar factura · Cuota ' + i.installment_number,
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
          ))}
          <Pager {...list.data.meta} move={setOffset} />
        </>
      )}
    </section>
  );
}
