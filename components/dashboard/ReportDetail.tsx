import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useState } from 'react';
import { getOutstandingInvoices, getTaxReport } from '../../api/reports';
import { Dialog } from '../ui/Dialog';
import { EmptyState } from '../ui/ModuleParts';
import { dueDate, money, periodLabel, quantity } from './format';
import { ReportFeedback } from './ReportFeedback';

function TaxDetail({ period }: { period: string }) {
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ['reports', 'tax', period],
    queryFn: ({ signal }) => getTaxReport(period, signal),
    retry: false,
    networkMode: 'always',
  });
  if (isFetching || !data || error)
    return <ReportFeedback error={isFetching ? null : error} retry={refetch} />;
  const { sales, purchases, tax_balance } = data;

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">
        Estimación administrativa de {periodLabel(period).toLowerCase()}. Montos en CLP.
      </p>
      <dl className="space-y-3">
        <div className="card space-y-1">
          <dt className="font-semibold">Débito fiscal</dt>
          <dd className="font-mono text-lg">{money(sales.iva_debit)}</dd>
          <dd className="text-xs text-muted">
            {quantity(sales.invoices_count, 'factura emitida', 'facturas emitidas')} y{' '}
            {quantity(sales.credit_notes_count, 'nota de crédito', 'notas de crédito')} del período.
          </dd>
        </div>
        <div className="card space-y-1">
          <dt className="font-semibold">Crédito fiscal de compras</dt>
          <dd className="font-mono text-lg">{money(purchases.iva_credit)}</dd>
          <dd className="text-xs text-muted">
            {quantity(
              purchases.credit_invoices_count,
              'factura con crédito',
              'facturas con crédito',
            )}{' '}
            de {quantity(purchases.documents_count, 'documento de compra', 'documentos de compra')}.
          </dd>
        </div>
        <div className="toolbar rounded bg-soft p-3 font-semibold text-primary">
          <dt>IVA estimado a pagar</dt>
          <dd className="font-mono">{money(tax_balance.estimated_iva_to_pay)}</dd>
        </div>
        <div className="toolbar px-3">
          <dt>Remanente estimado</dt>
          <dd className="font-mono">{money(tax_balance.estimated_iva_remaining_credit)}</dd>
        </div>
      </dl>
      <p className="rounded bg-warning-bg/60 p-3 text-xs text-warning">{data.disclaimer}</p>
    </div>
  );
}

function CollectionDetail() {
  const [overdueOnly, setOverdueOnly] = useState(false);
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ['reports', 'collections'],
    queryFn: ({ signal }) => getOutstandingInvoices(signal),
    retry: false,
    networkMode: 'always',
  });
  if (isFetching || !data || error)
    return <ReportFeedback error={isFetching ? null : error} retry={refetch} />;
  const invoices = overdueOnly ? data.filter((item) => item.is_overdue) : data;
  return (
    <div className="space-y-3">
      <div className="toolbar text-xs text-muted">
        <span>Todos los períodos · {quantity(invoices.length, 'factura')}</span>
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={overdueOnly}
            className="accent-primary"
            onChange={(event) => setOverdueOnly(event.target.checked)}
          />
          Solo vencidas
        </label>
      </div>
      {!invoices.length && (
        <EmptyState message={overdueOnly ? 'Sin facturas vencidas.' : 'Sin facturas pendientes.'} />
      )}
      <ul className="space-y-2">
        {invoices.map((item) => (
          <li key={item.invoice_id} className="card space-y-1.5 wrap-anywhere">
            <div className="toolbar">
              <h3 className="font-semibold">{item.client.name}</h3>
              <span className="font-mono font-semibold">{money(item.total_amount)}</span>
            </div>
            <p className="text-xs text-muted">
              {item.sii_number != null
                ? `Factura n.º ${item.sii_number}`
                : 'Factura sin número SII'}{' '}
              · Folio {item.project.sheet} · {item.project.title}
            </p>
            <div className="toolbar text-xs">
              <span>Vencimiento {dueDate(item.due_date)}</span>
              {item.is_overdue && (
                <span className="rounded bg-error-bg px-2 py-0.5 font-semibold text-error">
                  {quantity(item.days_overdue, 'día')} de atraso
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface ReportDetailProps {
  detail: 'tax' | 'collections';
  period: string;
  onDismiss: () => void;
}

export function ReportDetail({ detail, period, onDismiss }: ReportDetailProps) {
  const title = detail === 'tax' ? 'Desglose de IVA estimado' : 'Facturas por cobrar';
  return (
    <Dialog
      label={title}
      onDismiss={onDismiss}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-md bg-surface shadow-lg"
    >
      <div className="min-h-full">
        <header className="toolbar sticky top-0 border-b border-line bg-sidebar p-3">
          <h2 className="section-title">{title}</h2>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded p-1 hover:bg-selected"
            aria-label="Cerrar detalle"
          >
            <X size={18} aria-hidden />
          </button>
        </header>
        <div className="p-3">
          {detail === 'tax' ? <TaxDetail period={period} /> : <CollectionDetail />}
        </div>
      </div>
    </Dialog>
  );
}
