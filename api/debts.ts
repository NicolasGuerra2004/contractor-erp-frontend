import { civilDate } from '../utils/values';
import { queryOptions } from '@tanstack/react-query';
import type { Page } from '../types/client.types';
import { recurrences, serviceNames, type Debt, type DebtInput } from '../types/debt.types';
import { erpApi, RecordChangedError } from './erpApi';

function validDebt(d: Debt) {
  return (
    typeof d?.id === 'string' &&
    !!d.id &&
    Object.hasOwn(recurrences, d.recurrence) &&
    Object.hasOwn(serviceNames, d.service_type) &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(d.period) &&
    civilDate(d.due_date) &&
    (d.paid_at == null || civilDate(d.paid_at)) &&
    Number.isSafeInteger(d.amount) &&
    d.amount > 0 &&
    typeof d.is_paid === 'boolean' &&
    [d.provider, d.account_number, d.receipt_path, d.description, d.paid_at].every(
      (v) => v == null || typeof v === 'string',
    ) &&
    typeof d.updated_at === 'string' &&
    typeof d.created_at === 'string'
  );
}

// The server caps pages at 100 records. Never display partial totals.
async function listDebts(signal: AbortSignal, period?: string) {
  const items: Debt[] = [];
  const ids = new Set<string>();
  let total: number | undefined;
  do {
    const offset = items.length;
    const { data: page } = await erpApi.get<Page<Debt>>('/debts', {
      params: { period, limit: 100, offset },
      signal,
    });
    const { data, meta } = page;
    if (
      !Array.isArray(data) ||
      !Number.isSafeInteger(meta?.total) ||
      meta.offset !== offset ||
      (total !== undefined && total !== meta.total) ||
      offset + data.length > meta.total ||
      (!data.length && offset < meta.total)
    )
      throw new Error('Listado de gastos incompleto');
    total = meta.total;
    for (const d of data) {
      if (!validDebt(d) || ids.has(d.id) || (period && d.period !== period))
        throw new Error('Listado de gastos inconsistente');
      items.push(d);
      ids.add(d.id);
    }
  } while (items.length < total);
  return items;
}

export function debtsQuery(period?: string) {
  return queryOptions({
    queryKey: ['debts', 'list', period ?? 'all'],
    queryFn: ({ signal }) => listDebts(signal, period),
    networkMode: 'always',
    retry: false,
  });
}

export async function createDebt(input: DebtInput) {
  const { data } = await erpApi.post<Debt>('/debts', input);
  if (!data?.id) throw new Error('Registro sin confirmar');
  return data;
}

export async function checkDebt(debt: Debt) {
  const { data } = await erpApi.get<Debt>('/debts/' + debt.id);
  if (!validDebt(data) || data.id !== debt.id || data.updated_at !== debt.updated_at)
    throw new RecordChangedError(
      'La cuenta cambió. Cierra este diálogo y revisa los datos actualizados antes de continuar.',
    );
}

export async function updateDebt(debt: Debt, input: Partial<DebtInput>) {
  await checkDebt(debt);
  if (!Object.keys(input).length) return debt;
  const { data } = await erpApi.patch<Debt>('/debts/' + debt.id, {
    ...input,
    expected_updated_at: debt.updated_at,
  });
  if (data?.id !== debt.id) throw new Error('Actualización sin confirmar');
  if (data.is_paid !== Boolean(data.paid_at))
    throw new RecordChangedError(
      'El servidor guardó una fecha de pago incompatible con el estado. Revisa el registro antes de continuar.',
    );
  return data;
}

export async function deleteDebt(debt: Debt) {
  await checkDebt(debt);
  await erpApi.delete('/debts/' + debt.id);
  return { id: debt.id };
}
