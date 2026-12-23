import type {
  Amounts,
  Invoice,
  InvoiceInput,
  InvoiceRecord,
  ProjectRef,
  PurchaseDocument,
  PurchaseInput,
  DocumentType,
  InvoiceStatus,
} from '../../types/finance.types';
import { civilDate, integer, santiagoToday } from '../../utils/values.ts';
import { formatRut, validRut } from '../clients/rut.ts';

export type AmountDraft = { [K in keyof Amounts]: string };

export function remainingToInvoice(
  invoices: Invoice[],
  installment: number,
  planned: number,
  budget: number,
  omit?: string,
) {
  let remaining = budget;
  let balance = planned;
  for (const i of invoices) {
    if (i.id === omit || i.status === 'CANCELLED' || i.sii_number == null) continue;
    remaining -= i.total_amount;
    if (i.installment_number === installment) balance -= i.total_amount;
  }
  return Math.max(0, Math.min(balance, remaining));
}

export function planAmounts(total: number): AmountDraft {
  const net = Math.round((total * 100) / 119);
  return { net_amount: String(net), iva_amount: String(total - net), total_amount: String(total) };
}

export function invoiceNetAmounts(net: string): AmountDraft {
  if (!integer(net)) return { net_amount: net, iva_amount: '', total_amount: '' };
  const vat = Math.round((Number(net) * 19) / 100);
  return { net_amount: net, iva_amount: String(vat), total_amount: String(Number(net) + vat) };
}

function amounts(value?: Amounts): AmountDraft {
  return {
    net_amount: String(value?.net_amount ?? ''),
    iva_amount: String(value?.iva_amount ?? ''),
    total_amount: String(value?.total_amount ?? ''),
  };
}
function parseAmounts(draft: AmountDraft): Amounts {
  return {
    net_amount: Number(draft.net_amount),
    iva_amount: Number(draft.iva_amount),
    total_amount: Number(draft.total_amount),
  };
}
export function amountsError(draft: AmountDraft) {
  if (![draft.net_amount, draft.iva_amount, draft.total_amount].every(integer))
    return 'Completa neto, IVA y total en pesos enteros desde $0 hasta $2.147.483.647.';
  const value = parseAmounts(draft);
  if (value.net_amount + value.iva_amount !== value.total_amount)
    return 'El total debe coincidir con la suma del neto y el IVA.';
}
function positive(value: string) {
  return integer(value) && Number(value) > 0;
}

// Compare normalized DTOs without allocation IDs or TypeORM relations.
export function changedFields<T extends object>(before: T, after: T): Partial<T> {
  const patch: Partial<T> = {};
  for (const key of Object.keys(after) as (keyof T)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) patch[key] = after[key];
  }
  return patch;
}

export interface AllocationDraft {
  project: ProjectRef | null;
  description: string;
  net_amount: string;
}
export function purchaseDraft(project: ProjectRef, doc?: PurchaseDocument) {
  const allocations: AllocationDraft[] = doc
    ? doc.allocations.map((a) => ({
        project: a.project,
        description: a.description,
        net_amount: String(a.net_amount),
      }))
    : [{ project, description: '', net_amount: '' }];
  return {
    document_type: doc?.document_type ?? ('INVOICE' as DocumentType),
    document_number: doc?.document_number ?? '',
    supplier: doc?.supplier ?? '',
    supplier_rut: formatRut(doc?.supplier_rut ?? ''),
    purchase_date: doc?.purchase_date.slice(0, 10) ?? santiagoToday(),
    notes: doc?.notes ?? '',
    ...amounts(doc),
    allocations,
  };
}
export type PurchaseDraft = ReturnType<typeof purchaseDraft>;

export function distributed(draft: PurchaseDraft) {
  return draft.allocations.reduce(
    (sum, a) => sum + (integer(a.net_amount) ? Number(a.net_amount) : 0),
    0,
  );
}
export function purchaseError(draft: PurchaseDraft) {
  if (!draft.document_number.trim() || draft.document_number.trim().length > 30)
    return 'Ingresa un número de documento de hasta 30 caracteres.';
  if ((draft.document_type ?? 'INVOICE') === 'INVOICE' && !draft.supplier_rut.trim())
    return 'Ingresa un RUT válido del proveedor para la factura.';
  if (!civilDate(draft.purchase_date)) return 'Indica la fecha de compra.';
  if (draft.supplier.trim().length === 1 || draft.supplier.trim().length > 100)
    return 'El proveedor debe tener entre 2 y 100 caracteres.';
  if (draft.supplier_rut.trim() && !validRut(draft.supplier_rut))
    return 'Revisa el RUT del proveedor y su dígito verificador.';
  const error = amountsError(draft);
  if (error) return error;
  if (!draft.allocations.length) return 'Agrega al menos una asignación.';
  for (const [index, a] of draft.allocations.entries()) {
    if (!a.project || !a.description.trim() || !positive(a.net_amount))
      return (
        'En la asignación ' +
        (index + 1) +
        ' selecciona un proyecto, escribe una descripción e ingresa un neto entero mayor que cero.'
      );
  }
  if (distributed(draft) !== Number(draft.net_amount))
    return 'La suma de las asignaciones debe coincidir con el neto de la compra.';
}
export function purchaseInput(draft: PurchaseDraft, editing = false): PurchaseInput {
  return {
    document_type: draft.document_type,
    document_number: draft.document_number.trim(),
    supplier: draft.supplier.trim() || null,
    ...(draft.supplier_rut.trim()
      ? { supplier_rut: formatRut(draft.supplier_rut.trim()) }
      : editing
        ? { supplier_rut: null }
        : {}),
    purchase_date: draft.purchase_date,
    notes: draft.notes.trim() || null,
    ...parseAmounts(draft),
    allocations: draft.allocations.map((a) => ({
      project_id: a.project!.id,
      description: a.description.trim(),
      net_amount: Number(a.net_amount),
    })),
  };
}

export function isOverdue(invoice: Invoice, today = santiagoToday()) {
  return (
    !invoice.is_draft &&
    invoice.sii_number != null &&
    invoice.status === 'PENDING' &&
    invoice.due_date.slice(0, 10) < today
  );
}
export function canDelete(invoice: Invoice) {
  return invoice.status === 'PENDING' && invoice.is_draft && invoice.sii_number == null;
}
export function creditDraft(invoice: Invoice) {
  return {
    number: String(invoice.credit_note_number ?? ''),
    date: invoice.credit_note_date?.slice(0, 10) ?? santiagoToday(),
    reason: invoice.credit_note_reason ?? '',
  };
}
export type CreditDraft = ReturnType<typeof creditDraft>;
export function creditError(note: CreditDraft, issue: string) {
  if (!positive(note.number) || !civilDate(note.date))
    return 'La nota de crédito necesita un número mayor que cero y una fecha válida.';
  if (note.date < issue.slice(0, 10))
    return 'La nota de crédito no puede ser anterior a la emisión.';
}
export function creditInput(note: CreditDraft) {
  return {
    credit_note_number: Number(note.number),
    credit_note_date: note.date,
    credit_note_reason: note.reason.trim() || null,
  };
}

export function dueFrom(issue: string, days: number) {
  if (!civilDate(issue)) return '';
  return new Date(Date.parse(issue) + days * 86400000).toISOString().slice(0, 10);
}

export function invoiceDraft(project: ProjectRef | null, invoice?: InvoiceRecord) {
  return {
    project: invoice?.project ?? project,
    sii_number: String(invoice?.sii_number ?? ''),
    purchase_order_number: invoice?.purchase_order_number ?? '',
    payment_method: invoice?.payment_method ?? '',
    reference_text: invoice?.reference_text ?? '',
    installment_number: invoice?.installment_number ?? 1,
    issue_date: invoice?.issue_date.slice(0, 10) ?? santiagoToday(),
    due_date: invoice?.due_date.slice(0, 10) ?? '',
    paid_at: invoice?.paid_at?.slice(0, 10) ?? santiagoToday(),
    status: invoice?.status ?? ('PENDING' as InvoiceStatus),
    credit: invoice ? creditDraft(invoice) : { number: '', date: '', reason: '' },
    ...amounts(invoice),
  };
}
export type InvoiceDraft = ReturnType<typeof invoiceDraft>;
export function invoiceError(draft: InvoiceDraft, existing?: InvoiceRecord) {
  if (!existing && !draft.sii_number.trim()) return 'Ingresa el número SII de la factura.';
  if (draft.purchase_order_number.trim().length > 50)
    return 'La orden de compra admite hasta 50 caracteres.';
  if (draft.sii_number && !positive(draft.sii_number))
    return 'Ingresa el número SII sin puntos ni letras, entre 1 y 2.147.483.647.';
  if (existing?.sii_number != null && !draft.sii_number)
    return 'No puedes quitar un número SII asignado.';
  if (!draft.sii_number && draft.status !== 'PENDING')
    return 'Un borrador sin SII no admite pagos ni notas de crédito.';
  if (!draft.project) return 'Selecciona el folio de la factura.';
  if (draft.project.payment_modality === 'SINGLE_PAYMENT' && draft.installment_number !== 1)
    return 'El pago único solo admite la cuota 1.';
  if (
    draft.project.payment_modality === 'DOWN_PAYMENT' &&
    draft.installment_number === 3 &&
    !(existing?.project.id === draft.project.id && existing.installment_number === 3)
  )
    return 'Selecciona el anticipo o el saldo.';
  if (![1, 2, 3].includes(draft.installment_number)) return 'Selecciona una cuota del 1 al 3.';
  if (!civilDate(draft.issue_date) || ((existing || draft.due_date) && !civilDate(draft.due_date)))
    return 'Completa las fechas de la factura.';
  if (draft.due_date && draft.due_date < draft.issue_date)
    return 'El vencimiento no puede ser anterior a la emisión.';
  if (draft.status === 'PAID' && !civilDate(draft.paid_at)) return 'Ingresa la fecha de pago.';
  const error = amountsError(draft);
  if (error) return error;
  if (draft.status === 'CANCELLED') return creditError(draft.credit, draft.issue_date);
}
export function invoiceInput(draft: InvoiceDraft): InvoiceInput {
  return {
    project_id: draft.project?.id ?? '',
    sii_number: draft.sii_number ? Number(draft.sii_number) : undefined,
    purchase_order_number: draft.purchase_order_number.trim() || null,
    payment_method: draft.payment_method.trim() || null,
    reference_text: draft.reference_text.trim() || null,
    installment_number: draft.installment_number,
    issue_date: draft.issue_date,
    due_date: draft.due_date || undefined,
    status: draft.status,
    ...(draft.status === 'PAID' ? { paid_at: draft.paid_at } : {}),
    ...(draft.status === 'CANCELLED' ? creditInput(draft.credit) : {}),
    ...parseAmounts(draft),
  };
}
