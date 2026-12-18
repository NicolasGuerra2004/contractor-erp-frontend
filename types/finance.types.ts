import type { Project } from './project.types';

export type ProjectRef = Pick<
  Project,
  | 'id'
  | 'version'
  | 'sheet'
  | 'additional_number'
  | 'commercial_sheet'
  | 'title'
  | 'payment_modality'
  | 'payment_plan'
>;

export interface Amounts {
  net_amount: number;
  iva_amount: number;
  total_amount: number;
}

export const documentTypes = {
  INVOICE: 'Factura',
  RECEIPT: 'Boleta',
  DISPATCH_GUIDE: 'Guía de despacho',
  OTHER: 'Otro',
} as const;
export type DocumentType = keyof typeof documentTypes;

interface Allocation {
  description: string;
  net_amount: number;
}

interface PurchaseFields extends Amounts {
  document_type: DocumentType;
  document_number: string;
  supplier?: string | null;
  supplier_rut?: string | null;
  purchase_date: string;
  notes?: string | null;
}
export interface PurchaseInput extends PurchaseFields {
  allocations: (Allocation & { project_id: string })[];
}
export interface Purchase extends PurchaseFields {
  version: number;
  id: string;
  receipt_path: string | null;
}
export interface PurchaseDocument extends Purchase {
  updated_at: string;
  allocations: (Allocation & { id: string; project: ProjectRef })[];
}
export interface Material extends Allocation {
  id: string;
  purchase_document: Purchase;
}

export const invoiceStatuses = {
  PENDING: 'Pendiente de pago',
  PAID: 'Pagada',
  CANCELLED: 'Anulada',
} as const;
export type InvoiceStatus = keyof typeof invoiceStatuses;

export type ExcessCalculation = {
  project_id: string;
  budget: number;
  previous: number;
  total: number;
};
export interface InvoiceInput extends Amounts {
  excess_confirmation?: ExcessCalculation;
  project_id: string;
  sii_number?: number | null;
  purchase_order_number?: string | null;
  payment_method?: string | null;
  reference_text?: string | null;
  installment_number: number;
  issue_date: string;
  due_date?: string;
  status: InvoiceStatus;
  paid_at?: string | null;
  credit_note_number?: number | null;
  credit_note_date?: string | null;
  credit_note_reason?: string | null;
}
export interface Invoice extends Omit<InvoiceInput, 'project_id'> {
  id: string;
  due_date: string;
  is_draft: boolean;
  version: number;
  pdf_path: string | null;
}
export interface InvoiceRecord extends Invoice {
  project: ProjectRef;
  updated_at: string;
}
