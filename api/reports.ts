import { queryOptions } from '@tanstack/react-query';
import type { Invoice } from '../types/finance.types';
import type { Client } from '../types/client.types';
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
  project: Pick<
    Project,
    | 'id'
    | 'version'
    | 'sheet'
    | 'additional_number'
    | 'commercial_sheet'
    | 'title'
    | 'status'
    | 'client'
  >;
} & {
  costs: Record<ProjectFields['costs'][number], number>;
  profitability: Record<ProjectFields['profitability'][number], number> & {
    effective_net?: number;
  };
  billing: Record<ProjectFields['billing'][number], number> & {
    accepted_adjustment: Project['active_closure_adjustment'];
    administrative_balance: number;
  };
};

export async function getProjectReport(id: string, signal: AbortSignal) {
  const { data } = await erpApi.get<ProjectReport>('/reports/projects/' + id, { signal });
  if (data?.project?.id !== id) throw new Error('Proyecto de respuesta incorrecto');
  for (const group of Object.keys(projectFields) as (keyof ProjectFields)[]) {
    checkNumbers(data[group], projectFields[group]);
  }
  if (data.profitability.effective_net !== undefined)
    checkNumbers(data.profitability, ['effective_net']);
  return data;
}

// Keys determine the report type and required fields.
// Missing amounts are distinct from zero.
const fields = {
  budgets: [
    'registered_count',
    'registered_net',
    'pending_net',
    'unbilled_count',
    'remaining_count',
    'remaining_total',
  ],
  outstanding: ['count', 'amount', 'overdue_count', 'today_count'],
  projects: ['PENDING', 'COMPLETED', 'PAID', 'CANCELLED'],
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

function checkNumbers(values: object, keys: readonly string[]) {
  if (
    !keys.every((key) => {
      const value = Reflect.get(values, key);
      return typeof value === 'number' && Number.isSafeInteger(value);
    })
  ) {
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

export interface CollectionItem extends Pick<
  Invoice,
  | 'version'
  | 'sii_number'
  | 'purchase_order_number'
  | 'installment_number'
  | 'issue_date'
  | 'due_date'
  | 'net_amount'
  | 'iva_amount'
  | 'total_amount'
> {
  invoice_id: string;
  project: Pick<
    Project,
    | 'id'
    | 'version'
    | 'sheet'
    | 'additional_number'
    | 'commercial_sheet'
    | 'title'
    | 'payment_modality'
  >;
  client: Pick<Client, 'id' | 'rut' | 'name' | 'email'>;
  is_overdue: boolean;
  days_overdue: number;
}
export interface CollectionsReport {
  summary: DashboardReport['collections'];
  items: CollectionItem[];
}

async function getCollections(signal: AbortSignal) {
  const { data } = await erpApi.get<CollectionsReport>('/reports/collections', { signal });
  checkNumbers(data?.summary, fields.collections);
  if (
    !Array.isArray(data.items) ||
    data.summary.pending_count !== data.items.length ||
    !data.items.every(
      (item) =>
        typeof item?.invoice_id === 'string' &&
        !!item.invoice_id &&
        typeof item.client?.id === 'string' &&
        typeof item.client.rut === 'string' &&
        typeof item.client.name === 'string' &&
        (item.client.email == null || typeof item.client.email === 'string') &&
        typeof item.project?.id === 'string' &&
        typeof item.project.title === 'string' &&
        Number.isSafeInteger(item.project.sheet) &&
        Number.isSafeInteger(item.sii_number) &&
        Number.isInteger(item.version) &&
        item.version > 0 &&
        (item.purchase_order_number == null || typeof item.purchase_order_number === 'string') &&
        [item.issue_date, item.due_date].every(
          (date) => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(date),
        ) &&
        [
          item.installment_number,
          item.net_amount,
          item.iva_amount,
          item.total_amount,
          item.days_overdue,
        ].every(Number.isSafeInteger) &&
        item.days_overdue >= 0 &&
        item.is_overdue === item.days_overdue > 0,
    )
  )
    throw new Error('Detalle de cobranzas inválido');
  return data;
}

export const collectionsQuery = queryOptions({
  queryKey: ['reports', 'collections'],
  queryFn: ({ signal }) => getCollections(signal),
  networkMode: 'always',
  retry: false,
  refetchOnMount: 'always',
});
