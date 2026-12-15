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

export interface DebtInput {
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
