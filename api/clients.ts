import type { Client, ClientInput, Page } from '../types/client.types';
import { erpApi, RecordChangedError } from './erpApi.ts';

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
  const ids = new Set<string>();
  let total: number | undefined;
  do {
    const offset = clients.length;
    const { data, meta } = await getClients(offset, 100, signal);
    if (
      !Array.isArray(data) ||
      !Number.isSafeInteger(meta?.total) ||
      meta.offset !== offset ||
      (total !== undefined && total !== meta.total) ||
      offset + data.length > meta.total ||
      (!data.length && offset < meta.total)
    )
      throw new RecordChangedError('El directorio de clientes está incompleto. Vuelve a intentarlo.');
    total = meta.total;
    for (const client of data) {
      if (!client?.id || ids.has(client.id))
        throw new RecordChangedError('El directorio de clientes cambió. Vuelve a intentarlo.');
      ids.add(client.id);
      clients.push(client);
    }
  } while (clients.length < total);
  return clients;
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
