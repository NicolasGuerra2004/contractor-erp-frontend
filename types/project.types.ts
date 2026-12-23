import type { Client } from './client.types';
import type { Invoice } from './finance.types';

export const projectStatuses = {
  PENDING: 'Pendiente',
  COMPLETED: 'Completado',
  PAID: 'Cancelado (pagado)',
  CANCELLED: 'No realizado',
} as const;
export const paymentModes = {
  SINGLE_PAYMENT: 'Pago único',
  DOWN_PAYMENT: 'Anticipo',
  INSTALLMENTS: 'Cuotas',
} as const;
export const units = ['GL', 'M2', 'ML', 'M3', 'UNI'] as const;
export type ProjectStatus = keyof typeof projectStatuses;
export type PaymentMode = keyof typeof paymentModes;
export type Unit = (typeof units)[number];

export interface BudgetItem {
  item_number: string | number;
  heading?: boolean;
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
  unit: Unit;
}

export interface PlannedPayment {
  amount: number;
  expected_date: string | null;
}

export interface ProjectInput {
  requires_order?: boolean | null;
  client_id: string;
  sheet: number;
  additional_number?: number;
  parent_project_id?: string;
  title: string;
  work_place?: string | null;
  assignee?: string | null;
  assignee_email?: string | null;
  prepared_by?: string | null;
  date: string;
  status: ProjectStatus;
  payment_modality: PaymentMode;
  payment_plan?: PlannedPayment[] | null;
  markup_bps?: number | null;
  total_cost: number;
  general_expenses: number;
  utilities: number;
  total_net: number;
  details?: BudgetItem[];
}

export type ProjectPatch = Partial<
  Omit<ProjectInput, 'sheet' | 'additional_number' | 'parent_project_id'>
> & {
  billing_revision?: string;
  work_completed_confirmation?: boolean;
  adjustment_confirmation?: { amount: number; reason: string };
};

export interface Project extends Omit<ProjectInput, 'client_id' | 'details'> {
  billing?: { gross: number; invoiced: number; paid: number; missing?: number; numbers: number[] };
  id: string;
  version: number;
  additional_number: number;
  commercial_sheet: string;
  client: Client;
  pdf_path?: string | null;
  parent_project?: Pick<
    Project,
    'id' | 'sheet' | 'additional_number' | 'commercial_sheet' | 'title'
  > | null;
  related_projects?: (Pick<
    Project,
    'id' | 'sheet' | 'additional_number' | 'commercial_sheet' | 'title'
  > & {
    client?: Client;
  })[];
  active_closure_adjustment?: {
    difference: number;
    reason: string;
    accepted_at: string;
    active: boolean;
  } | null;
}

export interface ProjectRecord extends Project {
  commercial?: {
    original_total: number;
    final_total: number;
    discount: number;
    action: 'REVIEW' | 'COLLECT_LATER' | 'DISCOUNT' | null;
  };
  billing_revision?: string;
  details: BudgetItem[];
  invoices: Invoice[];
  materials?: { id: string }[];
  orders: { id: string; number: string; date: string; pdf_path: string }[];
  progress: {
    issued: number;
    gross: number;
    invoiced: number;
    paid: number;
    difference: number;
    missing: number;
    settled: boolean;
    pending_invoice: number;
    pending_payment: number;
    can_close: boolean;
    can_close_with_adjustment: boolean;
  };
}

export function projectBalances({ billing, status }: Project) {
  if (!billing) return;
  return {
    toInvoice: status === 'PAID' ? 0 : Math.max(0, billing.gross - billing.invoiced),
    toCollect: billing.invoiced - billing.paid,
  };
}

export function projectFolio(project: {
  sheet: number;
  additional_number?: number;
  commercial_sheet?: string;
}) {
  return (
    project.commercial_sheet ??
    (project.additional_number
      ? `${project.sheet}-${project.additional_number}`
      : String(project.sheet))
  );
}
