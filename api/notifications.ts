import type { Debt } from '../types/debt.types';
import { queryOptions } from '@tanstack/react-query';
import { erpApi } from './erpApi';
type Account = Pick<Debt, 'period' | 'service_type' | 'provider' | 'account_number' | 'recurrence'>;
export type Alert = {
  id: string;
  occurrence?: string;
  state?: 'seen' | 'hidden' | null;
  invoice_id: string | null;
  sii_number: number | null;
  days: number | null;
  installment?: number | null;
  amount?: number | null;
  expected_date?: string | null;
} & (
  | {
      account?: null;
      sheet: number;
      commercial_sheet: string | null;
      kind:
        | 'overdue'
        | 'soon'
        | 'today'
        | 'unbilled'
        | 'settled'
        | 'adjustable'
        | 'missing_order'
        | 'link_order'
        | 'excess'
        | 'partial'
        | 'missing_pdf'
        | 'plan_overdue'
        | 'plan_soon'
        | 'plan_undated';
    }
  | {
      sheet: null;
      commercial_sheet: null;
      kind: 'account_overdue' | 'account_today' | 'account_soon';
      account: Account & Pick<Debt, 'due_date' | 'amount'>;
    }
  | {
      sheet: null;
      commercial_sheet: null;
      kind: 'account_missing';
      account: Account;
    }
);

export const allNotifications = queryOptions({
  queryKey: ['reports', 'notifications'],
  queryFn: async ({ signal }) =>
    (
      await erpApi.get<Alert[]>('/reports/notifications', {
        signal,
        params: { accounts: 1, details: 1 },
      })
    ).data,
  staleTime: Infinity,
  retry: false,
});
export const notificationQuery = {
  ...allNotifications,
  select: (rows: Alert[]) => rows.filter((a) => a.state !== 'hidden'),
};

export async function setPreference(occurrence: string, state: 'active' | 'seen' | 'hidden') {
  await erpApi.patch('/reports/notifications', { occurrence, state });
}
