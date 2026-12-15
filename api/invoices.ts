import type { Client, Page } from '../types/client.types';
import type { InvoiceInput, InvoiceRecord, InvoiceStatus } from '../types/finance.types';
import { erpApi, RecordChangedError } from './erpApi.ts';

export async function getInvoices(
  projectId: string,
  status: InvoiceStatus | '',
  offset: number,
  signal: AbortSignal,
) {
  return (
    await erpApi.get<Page<InvoiceRecord>>('/invoices', {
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
  return data;
}

export async function createInvoice(input: InvoiceInput) {
  return (await erpApi.post<InvoiceRecord>('/invoices', input)).data;
}

export async function checkInvoice(original: InvoiceRecord) {
  const current = await getInvoice(original.id);
  if (
    !original.updated_at ||
    current.updated_at !== original.updated_at ||
    current.status !== original.status ||
    current.total_amount !== original.total_amount ||
    current.project.id !== original.project.id
  )
    throw new RecordChangedError(
      'La factura cambió. No se guardaron cambios. Cierra el diálogo y revisa la factura actualizada.',
    );
}

export async function updateInvoice(id: string, input: Partial<InvoiceInput>) {
  return (await erpApi.patch<InvoiceRecord>('/invoices/' + id, input)).data;
}

export async function deleteInvoice(id: string) {
  await erpApi.delete('/invoices/' + id);
}
