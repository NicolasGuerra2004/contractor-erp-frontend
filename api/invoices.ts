import { expectedVersion, type Versioned } from './version.ts';
import type { Client, Page } from '../types/client.types';
import type { InvoiceInput, InvoiceRecord, InvoiceStatus } from '../types/finance.types';
import { erpApi } from './erpApi.ts';

export async function getInvoices(
  projectId: string | undefined,
  status: InvoiceStatus | '',
  offset: number,
  signal: AbortSignal,
) {
  return (
    await erpApi.get<Page<InvoiceDetail>>('/invoices', {
      params: { projectId, status: status || undefined, offset, limit: 10 },
      signal,
    })
  ).data;
}

export type InvoiceDetail = InvoiceRecord & { project: { client: Client } };

export async function getInvoice(id: string, signal?: AbortSignal) {
  const { data } = await erpApi.get<InvoiceDetail>('/invoices/' + id, { signal });
  if (
    data?.id !== id ||
    !data.project?.id ||
    !data.project.client?.id ||
    typeof data.issue_date !== 'string' ||
    typeof data.due_date !== 'string'
  )
    throw new Error('Factura incompleta');
  expectedVersion(data.version);
  return data;
}

export async function createInvoice(input: InvoiceInput, key?: string) {
  return (
    await erpApi.post<InvoiceRecord>(
      '/invoices',
      input,
      key ? { headers: { 'Idempotency-Key': key } } : undefined,
    )
  ).data;
}

export async function updateInvoice({ id, version }: Versioned, input: Partial<InvoiceInput>) {
  return (
    await erpApi.patch<InvoiceRecord>('/invoices/' + id, { ...input, ...expectedVersion(version) })
  ).data;
}

export async function deleteInvoice({ id, version }: Versioned) {
  await erpApi.delete('/invoices/' + id, { params: expectedVersion(version) });
}
