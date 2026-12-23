import type { VersionedFolder } from '../../api/files';
import { getInvoice } from '../../api/invoices';
import { getPurchase } from '../../api/materials';
import { getProject } from '../../api/projects';
import type {
  Invoice,
  InvoiceInput,
  InvoiceRecord,
  PurchaseDocument,
} from '../../types/finance.types';
import { invoiceStatuses, documentTypes } from '../../types/finance.types';
import {
  projectFolio,
  projectStatuses,
  paymentModes,
  type ProjectRecord,
} from '../../types/project.types';
import { santiagoToday } from '../../utils/values';
import { money, dueDate } from '../dashboard/format';

export type Review = { text: string; apply?: () => void };
export type Reload = () => Promise<Review>;

type Financial = Pick<
  Invoice,
  | 'issue_date'
  | 'due_date'
  | 'paid_at'
  | 'credit_note_date'
  | 'net_amount'
  | 'iva_amount'
  | 'total_amount'
  | 'status'
  | 'sii_number'
>;
function amounts(value: Pick<Financial, 'net_amount' | 'iva_amount' | 'total_amount'>) {
  return (
    'Neto ' +
    money(value.net_amount) +
    ' · IVA ' +
    money(value.iva_amount) +
    ' · Total ' +
    money(value.total_amount)
  );
}
function invoiceSummary(value: Financial) {
  return [
    value.sii_number
      ? 'SII ' + value.sii_number + ' · ' + invoiceStatuses[value.status]
      : 'Borrador',
    amounts(value),
    'Emisión ' + dueDate(value.issue_date) + ' · Vencimiento ' + dueDate(value.due_date),
    'Pago ' +
      (value.paid_at ? dueDate(value.paid_at) : '—') +
      ' · Nota de crédito ' +
      (value.credit_note_date ? dueDate(value.credit_note_date) : '—'),
  ].join('\n');
}

export function correction(before: Financial, patch: Partial<InvoiceInput>) {
  const after = { ...before, ...patch };
  if (after.status === 'PENDING') after.paid_at = null;
  const period = santiagoToday().slice(0, 7);
  const past = [before, after].some((item) =>
    [item.issue_date, item.due_date, item.paid_at, item.credit_note_date].some(
      (date) => date && date.slice(0, 7) < period,
    ),
  );
  if (!past && !before.paid_at && before.status !== 'PAID') return;
  return [
    'Valores anteriores',
    invoiceSummary(before),
    'Nuevos valores',
    invoiceSummary(after),
    'Esta corrección puede recalcular facturación, cobranzas e IVA de meses anteriores.',
    before.paid_at && after.status === 'CANCELLED'
      ? 'La nota de crédito no registra una devolución de dinero.'
      : '',
    '¿Confirmas los cambios?',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function serverSummary(record: ProjectRecord | InvoiceRecord | PurchaseDocument) {
  const path = 'receipt_path' in record ? record.receipt_path : record.pdf_path;
  const lines = ['Versión ' + record.version + ' · ' + (path?.split('/').at(-1) || 'Sin adjunto')];
  if ('details' in record)
    lines.push(
      '#' +
        projectFolio(record) +
        ' · ' +
        record.title +
        ' · ' +
        record.client.name +
        ' · ' +
        dueDate(record.date),
      [
        record.work_place,
        record.assignee,
        record.assignee_email,
        record.prepared_by,
        projectStatuses[record.status],
        paymentModes[record.payment_modality],
      ]
        .filter(Boolean)
        .join(' · '),
      'Costo ' +
        money(record.total_cost) +
        ' · Gastos generales y utilidades ' +
        money(record.general_expenses + record.utilities) +
        ' · Neto ' +
        money(record.total_net),
      ...record.details.map((row) =>
        [
          row.item_number,
          row.description,
          row.quantity,
          row.unit,
          money(row.unit_price),
          money(row.total),
        ].join(' · '),
      ),
    );
  else if ('allocations' in record)
    lines.push(
      [
        documentTypes[record.document_type],
        record.document_number,
        record.supplier,
        record.supplier_rut,
        dueDate(record.purchase_date),
        record.notes,
      ]
        .filter(Boolean)
        .join(' · '),
      amounts(record),
      ...record.allocations.map(
        (a) => projectFolio(a.project) + ' · ' + a.description + ' · ' + money(a.net_amount),
      ),
    );
  else
    lines.push(
      'Folio ' +
        projectFolio(record.project) +
        ' · Cuota ' +
        record.installment_number +
        ' · OC ' +
        (record.purchase_order_number || '—'),
      invoiceSummary(record),
      [record.payment_method, record.reference_text].filter(Boolean).join(' · '),
      [record.credit_note_number, record.credit_note_reason].filter(Boolean).join(' · '),
    );
  return lines.join('\n');
}

export async function fileReview(
  folder: VersionedFolder,
  id: string,
  accept: (version: number, path?: string | null) => void,
) {
  const record =
    folder === 'projects'
      ? await getProject(id)
      : folder === 'invoices'
        ? await getInvoice(id)
        : await getPurchase(id);
  return {
    version: record.version,
    text: serverSummary(record),
    apply: () =>
      accept(record.version, 'receipt_path' in record ? record.receipt_path : record.pdf_path),
  };
}
