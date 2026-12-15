import type { Client } from './client.types';
import type { Invoice } from './finance.types';

export const projectStatuses = {
  PENDING: 'Pendiente',
  COMPLETED: 'Completado',
  CANCELLED: 'Cancelado',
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
  item_number: number;
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
  unit: Unit;
}

export interface ProjectInput {
  client_id: string;
  sheet: number;
  title: string;
  work_place?: string | null;
  assignee?: string | null;
  date: string;
  status: ProjectStatus;
  payment_modality: PaymentMode;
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
}
