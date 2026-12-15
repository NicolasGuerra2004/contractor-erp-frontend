import {
  serviceNames,
  type Debt,
  type DebtInput,
  type ServiceType,
} from '../../types/debt.types.ts';
import { integer } from '../../utils/values.ts';
import { changedFields } from '../finance/forms.ts';

export const types = Object.keys(serviceNames) as ServiceType[];
export type DebtAction =
  { kind: 'new'; period: string } | { kind: 'copy' | 'edit' | 'pay' | 'delete'; debt: Debt };
export type OpenDebt = (action: DebtAction) => void;

export function draftFor(action: DebtAction) {
  const debt = action.kind === 'new' ? undefined : action.debt;
  const edit = action.kind === 'edit' ? action.debt : undefined;
  return {
    service_type: debt?.service_type ?? ('' as const),
    provider: debt?.provider ?? '',
    account_number: debt?.account_number ?? '',
    period: action.kind === 'new' ? action.period : (edit?.period ?? ''),
    due_date: edit?.due_date ?? '',
    amount: edit ? String(edit.amount) : '',
    description: edit?.description ?? '',
    is_paid: edit?.is_paid ?? false,
    paid_at: edit?.is_paid ? (edit.paid_at ?? '') : '',
  };
}
export type DebtDraft = ReturnType<typeof draftFor>;

export function validPeriod(period: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(period) && !period.startsWith('0000');
}

export function debtError(d: DebtDraft) {
  if (!d.service_type) return 'Selecciona el tipo de servicio.';
  if (d.provider.trim().length > 100 || d.account_number.trim().length > 50)
    return 'Usa hasta 100 caracteres para el proveedor y 50 para la cuenta.';
  if (!validPeriod(d.period)) return 'Selecciona el mes y año de la obligación.';
  if (!d.due_date) return 'Indica la fecha de vencimiento.';
  if (!integer(d.amount) || Number(d.amount) < 1)
    return 'Ingresa el monto en pesos enteros entre $1 y $2.147.483.647.';
  if (d.is_paid && !d.paid_at) return 'Indica la fecha efectiva de pago.';
}

export function paymentFields(paid: boolean, date: string) {
  return { is_paid: paid, paid_at: paid ? date : null };
}

export function debtInput(d: DebtDraft): DebtInput {
  if (!d.service_type) throw new Error('Servicio sin seleccionar');
  return {
    service_type: d.service_type,
    provider: d.provider.trim() || null,
    account_number: d.account_number.trim() || null,
    period: d.period,
    due_date: d.due_date,
    amount: Number(d.amount),
    description: d.description.trim() || null,
    ...paymentFields(d.is_paid, d.paid_at),
  };
}

export function debtPatch(debt: Debt, inputs: DebtInput) {
  const patch = changedFields<DebtInput>(debt, inputs);
  // En una reversión NestJS conserva la fecha anterior si se omite paid_at.
  if ('is_paid' in patch || 'paid_at' in patch) {
    patch.is_paid = inputs.is_paid;
    patch.paid_at = inputs.paid_at;
  }
  return patch;
}

export function statusOf(d: Debt, today: string) {
  return d.is_paid ? 'Pagado' : d.due_date < today ? 'Vencido' : 'Pendiente';
}

export function totalOf(rows: Debt[]) {
  return rows.reduce((sum, d) => sum + d.amount, 0);
}

export function summarize(rows: Debt[], today: string) {
  const paid = rows.filter((d) => d.is_paid);
  const pending = rows.filter((d) => !d.is_paid);
  const overdue = pending.filter((d) => d.due_date < today);
  return {
    total: totalOf(rows),
    paid: totalOf(paid),
    pending: totalOf(pending),
    overdue: totalOf(overdue),
    paidCount: paid.length,
    pendingCount: pending.length,
    overdueCount: overdue.length,
    todayCount: pending.filter((d) => d.due_date === today).length,
  };
}

function normalize(value: string) {
  return value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function matches(d: Debt, search: string, type: ServiceType | '') {
  return (
    (!type || type === d.service_type) &&
    (!search ||
      normalize(
        [
          serviceNames[d.service_type],
          d.service_type,
          d.provider,
          d.account_number,
          d.description,
        ].join(' '),
      ).includes(normalize(search)))
  );
}

export const orders = {
  due: 'Vencimiento más próximo',
  latest: 'Vencimiento más lejano',
  high: 'Mayor monto',
  low: 'Menor monto',
};
export type Filters = {
  type: ServiceType | '';
  search: string;
  status: 'Todas' | 'Pendientes' | 'Vencidas' | 'Pagadas';
  order: keyof typeof orders;
};
export const defaults: Filters = { type: '', search: '', status: 'Todas', order: 'due' };

export function filterDebts(rows: Debt[], filters: Filters, today: string) {
  return rows
    .filter((d) => {
      if (!matches(d, filters.search, filters.type)) return false;
      switch (filters.status) {
        case 'Pagadas':
          return d.is_paid;
        case 'Pendientes':
          return !d.is_paid;
        case 'Vencidas':
          return statusOf(d, today) === 'Vencido';
        default:
          return true;
      }
    })
    .sort((a, b) => {
      const due = a.due_date.localeCompare(b.due_date);
      switch (filters.order) {
        case 'latest':
          return -due;
        case 'high':
          return b.amount - a.amount || due;
        case 'low':
          return a.amount - b.amount || due;
        default:
          return due;
      }
    });
}

export function serviceKey(d: Debt) {
  return JSON.stringify([
    d.service_type,
    d.provider?.trim().toLowerCase() || '',
    d.account_number?.trim() || '',
  ]);
}

export function groupServices(rows: Debt[]) {
  const history = new Map<string, Debt[]>();
  for (const d of rows) {
    const key = serviceKey(d);
    const entries = history.get(key) ?? [];
    entries.push(d);
    history.set(key, entries);
  }
  return Array.from(history, ([key, entries]) => {
    entries.sort(
      (a, b) =>
        b.period.localeCompare(a.period) ||
        b.due_date.localeCompare(a.due_date) ||
        b.created_at.localeCompare(a.created_at),
    );
    return { key, latest: entries[0], entries };
  }).sort(
    (a, b) =>
      Number(a.latest.is_paid) - Number(b.latest.is_paid) ||
      a.latest.due_date.localeCompare(b.latest.due_date),
  );
}
export type ServiceGroup = ReturnType<typeof groupServices>[number];
