import type { Debt } from '../types/debt.types';
import { queryOptions } from '@tanstack/react-query';
import { erpApi } from './erpApi';
type Account = Pick<Debt, 'period' | 'service_type' | 'provider' | 'account_number' | 'recurrence'>;
export type Alert = {
  id: string;
  invoice_id: string | null;
  sii_number: number | null;
  days: number | null;
} & (
  | {
      account?: null;
      sheet: number;
      kind: 'overdue' | 'soon' | 'today' | 'unbilled' | 'settled';
    }
  | {
      sheet: null;
      kind: 'account_overdue' | 'account_today' | 'account_soon';
      account: Account & Pick<Debt, 'due_date' | 'amount'>;
    }
  | {
      sheet: null;
      kind: 'account_missing';
      account: Account;
    }
);

export const notificationQuery = queryOptions({
  queryKey: ['reports', 'notifications'],
  queryFn: async ({ signal }) =>
    (await erpApi.get<Alert[]>('/reports/notifications', { signal, params: { accounts: 1 } })).data,
  staleTime: 5 * 60000,
  retry: false,
});
