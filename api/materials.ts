import type { Page } from '../types/client.types';
import { queryOptions } from '@tanstack/react-query';
import type { Material, PurchaseDocument, PurchaseInput } from '../types/finance.types';
import { erpApi, RecordChangedError } from './erpApi.ts';

export function materialQuery(projectId: string) {
  return queryOptions({
    queryKey: ['materials', 'allocations', projectId],
    queryFn: async ({ signal }) =>
      (await erpApi.get<Material[]>('/materials/project/' + projectId, { signal })).data,
    retry: false,
    networkMode: 'always',
    staleTime: 15000,
  });
}

export async function getPurchases(
  projectId: string,
  search: string,
  offset: number,
  signal: AbortSignal,
) {
  return (
    await erpApi.get<Page<PurchaseDocument>>('/materials', {
      params: { projectId, offset, limit: 10, search: search || undefined },
      signal,
    })
  ).data;
}

export async function getPurchase(id: string, signal?: AbortSignal) {
  const { data } = await erpApi.get<PurchaseDocument>('/materials/' + id, { signal });
  if (data?.id !== id || !data.allocations?.length || !data.allocations.every((a) => a.project?.id))
    throw new Error('Compra incompleta');
  return data;
}

export async function checkPurchase(original: PurchaseDocument) {
  const latest = await getPurchase(original.id);
  const ids = new Set(latest.allocations.map((a) => a.id));
  if (
    !original.updated_at ||
    latest.updated_at !== original.updated_at ||
    ids.size !== original.allocations.length ||
    original.allocations.some((a) => !ids.has(a.id))
  )
    throw new RecordChangedError(
      'La compra o sus asignaciones cambiaron. Cierra el diálogo y revisa el documento actualizado.',
    );
}

export async function createPurchase(input: PurchaseInput) {
  return (await erpApi.post<PurchaseDocument>('/materials', input)).data;
}

export async function updatePurchase(id: string, input: Partial<PurchaseInput>) {
  return (await erpApi.patch<PurchaseDocument>('/materials/' + id, input)).data;
}

export async function deletePurchase(id: string) {
  await erpApi.delete('/materials/' + id);
}
