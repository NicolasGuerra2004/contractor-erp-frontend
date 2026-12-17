export const serviceNames = {
  LUZ: 'Electricidad',
  AGUA: 'Agua',
  INTERNET: 'Internet',
  TELEFONIA: 'Telefonía',
  TAG: 'TAG',
  F29: 'F29',
  PATENTE: 'Patente',
  OTRO: 'Otro',
} as const;
export type ServiceType = keyof typeof serviceNames;

export const recurrences = { MONTHLY: 'Mensual', ONE_TIME: 'Pago único' } as const;
export type Recurrence = keyof typeof recurrences;

export interface DebtInput {
  recurrence: Recurrence;
  service_type: ServiceType;
  provider: string | null;
  account_number: string | null;
  period: string;
  due_date: string;
  amount: number;
  is_paid: boolean;
  paid_at: string | null;
  description: string | null;
}

export interface Debt extends DebtInput {
  id: string;
  receipt_path: string | null;
  created_at: string;
  updated_at: string;
}
