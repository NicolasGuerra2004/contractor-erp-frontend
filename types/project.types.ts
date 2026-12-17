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
  client_id: string;
  sheet: number;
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

export type ProjectPatch = Partial<Omit<ProjectInput, 'sheet'>>;

export interface Project extends Omit<ProjectInput, 'client_id' | 'details'> {
  id: string;
  version: number;
  client: Client;
  pdf_path?: string | null;
}

export interface ProjectRecord extends Project {
  details: BudgetItem[];
  invoices: Invoice[];
  orders: { id: string; number: string; date: string; pdf_path: string }[];
  progress: {
    issued: number;
    gross: number;
    invoiced: number;
    paid: number;
    missing: number;
    settled: boolean;
    pending_invoice: number;
    pending_payment: number;
    can_close: boolean;
  };
}
