import type { Client, ClientInput, Page } from '../types/client.types';
import { erpApi } from './erpApi.ts';

export async function getClients(
  offset: number,
  limit: number,
  signal: AbortSignal,
  search?: string,
) {
  const { data } = await erpApi.get<Page<Client>>('/clients', {
    params: { offset, limit, search },
    signal,
  });
  return data;
}

export async function getClient(term: string, signal: AbortSignal) {
  return (await erpApi.get<Client>(`/clients/${encodeURIComponent(term)}`, { signal })).data;
}

export async function saveClient(input: ClientInput, id?: string, updatedAt?: string) {
  if (id)
    return (
      await erpApi.patch<Client>(`/clients/${id}`, { ...input, expected_updated_at: updatedAt })
    ).data;
  return (await erpApi.post<Client>('/clients', input)).data;
}

export async function deleteClient(id: string) {
  await erpApi.delete(`/clients/${id}`);
}
