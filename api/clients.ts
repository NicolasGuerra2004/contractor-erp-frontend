import type { Client, ClientInput, Page } from '../types/client.types';
import { erpApi } from './erpApi';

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

// NestJS también busca por RUT. Si el texto no tiene dígitos genera ILIKE '%%'.
// Para nombres y RUT parciales se filtra el directorio completo que Query mantiene en caché.
export async function getClientDirectory(signal: AbortSignal) {
  const clients: Client[] = [];
  while (true) {
    const page = await getClients(clients.length, 100, signal);
    clients.push(...page.data);
    if (clients.length >= page.meta.total || !page.data.length) return clients;
  }
}

export async function getClient(term: string, signal: AbortSignal) {
  return (await erpApi.get<Client>(`/clients/${encodeURIComponent(term)}`, { signal })).data;
}

export async function saveClient(input: ClientInput, id?: string) {
  if (id) return (await erpApi.patch<Client>(`/clients/${id}`, input)).data;
  return (await erpApi.post<Client>('/clients', input)).data;
}

export async function deleteClient(id: string) {
  await erpApi.delete(`/clients/${id}`);
}
