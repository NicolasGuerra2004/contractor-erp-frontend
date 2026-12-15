import { erpApi } from './erpApi';
import type { Project } from '../types/project.types';

const projectFields = {
  costs: ['budgeted_cost', 'general_expenses', 'actual_materials_net', 'cost_variance'],
  profitability: ['quoted_net', 'expected_utilities', 'margin_after_materials'],
  billing: [
    'invoiced_net',
    'invoiced_total',
    'paid_total',
    'pending_collection',
    'pending_to_invoice_net',
    'over_budget_net',
  ],
} as const;
type ProjectFields = typeof projectFields;
export type ProjectReport = {
  project: Pick<Project, 'id' | 'sheet' | 'title' | 'status' | 'client'>;
} & {
  [Group in keyof ProjectFields]: Record<ProjectFields[Group][number], number>;
};

export async function getProjectReport(id: string, signal: AbortSignal) {
  const { data } = await erpApi.get<ProjectReport>('/reports/projects/' + id, { signal });
  if (data?.project?.id !== id) throw new Error('Proyecto de respuesta incorrecto');
  for (const group of Object.keys(projectFields) as (keyof ProjectFields)[]) {
    checkNumbers(data[group], projectFields[group]);
  }
  return data;
}

// Las claves definen tanto el tipo como los campos obligatorios del reporte.
// Un importe ausente no equivale a un importe de cero pesos.
const fields = {
  projects: ['PENDING', 'COMPLETED', 'CANCELLED'],
  billing: ['issued_net', 'issued_total', 'paid_net', 'paid_total'],
  purchases: [
    'documents_count',
    'credit_invoices_count',
    'net_amount',
    'iva_credit',
    'total_amount',
  ],
  debts: ['paid_count', 'paid_amount', 'pending_count', 'pending_amount'],
  collections: [
    'pending_count',
    'overdue_count',
    'total_receivable',
    'total_receivable_net',
    'total_receivable_iva',
    'total_overdue',
    'total_overdue_net',
    'total_overdue_iva',
  ],
  tax_balance: ['estimated_iva_to_pay', 'estimated_iva_remaining_credit'],
} as const;

type Fields = typeof fields;

export type DashboardReport = { period: string } & {
  [Group in keyof Fields]: Record<Fields[Group][number], number>;
};

function checkNumbers(values: Record<string, number>, keys: readonly string[]) {
  if (!keys.every((key) => Number.isSafeInteger(values?.[key]))) {
    throw new Error('Reporte incompleto');
  }
}

export async function getDashboard(period: string, signal: AbortSignal) {
  const { data } = await erpApi.get<DashboardReport>('/reports/dashboard', {
    params: { period },
    signal,
  });
  if (data?.period !== period) throw new Error('Período de respuesta incorrecto');
  for (const key of Object.keys(fields) as (keyof Fields)[]) {
    checkNumbers(data[key], fields[key]);
  }
  return data;
}

interface TaxReport {
  period: string;
  disclaimer: string;
  sales: {
    invoices_count: number;
    credit_notes_count: number;
    net_amount: number;
    iva_debit: number;
    total_amount: number;
  };
  purchases: DashboardReport['purchases'];
  tax_balance: DashboardReport['tax_balance'];
}

export async function getTaxReport(period: string, signal: AbortSignal) {
  const { data } = await erpApi.get<TaxReport>('/reports/tax', { params: { period }, signal });
  if (data?.period !== period || typeof data.disclaimer !== 'string') {
    throw new Error('Reporte de IVA inválido');
  }
  checkNumbers(data.sales, [
    'invoices_count',
    'credit_notes_count',
    'net_amount',
    'iva_debit',
    'total_amount',
  ]);
  checkNumbers(data.purchases, fields.purchases);
  checkNumbers(data.tax_balance, fields.tax_balance);
  return data;
}

interface CollectionItem {
  invoice_id: string;
  sii_number?: number | null;
  project: { sheet: number; title: string };
  client: { name: string };
  due_date: string;
  is_overdue: boolean;
  days_overdue: number;
  total_amount: number;
}

export async function getOutstandingInvoices(signal: AbortSignal) {
  const { data } = await erpApi.get<{ items: CollectionItem[] }>('/reports/collections', {
    signal,
  });
  if (
    !Array.isArray(data?.items) ||
    !data.items.every(
      (item) =>
        typeof item?.invoice_id === 'string' &&
        typeof item.client?.name === 'string' &&
        typeof item.project?.title === 'string' &&
        Number.isSafeInteger(item.project.sheet) &&
        (item.sii_number == null || Number.isSafeInteger(item.sii_number)) &&
        typeof item.due_date === 'string' &&
        /^\d{4}-\d{2}-\d{2}/.test(item.due_date) &&
        typeof item.is_overdue === 'boolean' &&
        Number.isSafeInteger(item.days_overdue) &&
        Number.isSafeInteger(item.total_amount),
    )
  )
    throw new Error('Detalle de cobranzas inválido');
  return data.items;
}
