import { expectedVersion, type Versioned } from './version.ts';
import type { Page } from '../types/client.types';
import { queryOptions } from '@tanstack/react-query';
import type { Material, PurchaseDocument, PurchaseInput } from '../types/finance.types';
import { erpApi } from './erpApi.ts';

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
  expectedVersion(data.version);
  return data;
}

export async function createPurchase(input: PurchaseInput) {
  return (await erpApi.post<PurchaseDocument>('/materials', input)).data;
}

export async function updatePurchase({ id, version }: Versioned, input: Partial<PurchaseInput>) {
  return (
    await erpApi.patch<PurchaseDocument>('/materials/' + id, {
      ...input,
      ...expectedVersion(version),
    })
  ).data;
}

export async function deletePurchase({ id, version }: Versioned) {
  await erpApi.delete('/materials/' + id, { params: expectedVersion(version) });
}
