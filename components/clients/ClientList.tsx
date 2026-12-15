import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { getClientDirectory, getClients } from '../../api/clients';
import type { Client } from '../../types/client.types';
import { EmptyState, SearchField } from '../ui/ModuleParts';
import { QueryFeedback } from '../ui/QueryFeedback';
import { compactRut, formatRut, validRut } from './rut';

type Props =
  | { onSelect: (client: Client) => void; onDelete?: never; onEdit?: never }
  | { onSelect?: never; onDelete: (client: Client) => void; onEdit: (client: Client) => void };

export function ClientList({ onSelect, onEdit, onDelete }: Props) {
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const limit = onSelect ? 5 : 10;
  const term = search.trim().toLocaleLowerCase('es-CL');
  const rut = compactRut(term);
  const local = !!term && !validRut(term);
  const serverSearch = local ? '' : term;
  const page = useQuery({
    queryKey: ['clients', 'list', offset, limit, serverSearch],
    queryFn: ({ signal }) => getClients(offset, limit, signal, serverSearch || undefined),
    enabled: !local,
    staleTime: 30000,
    networkMode: 'always',
    retry: false,
  });
  const directory = useQuery({
    queryKey: ['clients', 'directory'],
    queryFn: ({ signal }) => getClientDirectory(signal),
    enabled: local,
    staleTime: 60000,
    networkMode: 'always',
    retry: false,
  });

  const filtered = local
    ? directory.data?.filter(
        (client) =>
          client.name.toLocaleLowerCase('es-CL').includes(term) ||
          (/^\d+K?$/.test(rut) && compactRut(client.rut).includes(rut)),
      )
    : undefined;
  const rows = local ? filtered?.slice(offset, offset + limit) : page.data?.data;
  const total = local ? filtered?.length : page.data?.meta.total;
  const query = local ? directory : page;
  return (
    <div className="min-w-0 space-y-3">
      <div className="toolbar">
        <SearchField
          label="Buscar cliente por nombre o RUT"
          value={search}
          onChange={(value) => {
            setSearch(value);
            setOffset(0);
          }}
        />
        {total != null && (
          <span className="text-xs text-muted">
            {total} {total === 1 ? 'cliente' : 'clientes'}
          </span>
        )}
      </div>
      {query.error || !rows ? (
        <QueryFeedback error={query.error} retry={query.refetch} />
      ) : (
        <>
          {rows.length ? (
            <div className="rounded border border-line/70">
              <table aria-label="Clientes" className="w-full table-fixed text-left">
                <thead className="table-head">
                  <tr>
                    <th>Cliente</th>
                    <th className="hidden w-36 sm:table-cell">RUT</th>
                    {!onSelect && <th className="hidden lg:table-cell">Contacto</th>}
                    <th className="w-24 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {rows.map((client) => (
                    <tr key={client.id} className="hover:bg-surface">
                      <td className="p-2 wrap-anywhere">
                        <span className="font-semibold">{client.name}</span>
                        <div className="font-mono text-xs text-muted sm:hidden">
                          {formatRut(client.rut)}
                        </div>
                        {!onSelect && (
                          <div className="text-xs text-muted lg:hidden">
                            {[client.email, client.phone].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="hidden p-2 font-mono text-xs sm:table-cell">
                        {formatRut(client.rut)}
                      </td>
                      {!onSelect && (
                        <td className="hidden p-2 wrap-anywhere lg:table-cell">
                          {client.email || (!client.phone && '—')}
                          <div className="text-xs text-muted">{client.phone}</div>
                        </td>
                      )}
                      <td className="p-2 text-right">
                        {onSelect ? (
                          <button
                            className="text-link min-h-8"
                            type="button"
                            onClick={() => onSelect(client)}
                          >
                            Seleccionar
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="icon-btn"
                              title="Editar cliente"
                              aria-label={`Editar ${client.name}`}
                              onClick={() => onEdit(client)}
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn danger"
                              title="Eliminar cliente"
                              aria-label={`Eliminar ${client.name}`}
                              onClick={() => onDelete(client)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              message={
                term
                  ? 'No hay clientes que coincidan.'
                  : offset
                    ? 'No quedan clientes en esta página.'
                    : 'Aún no hay clientes registrados.'
              }
            />
          )}
          {(offset > 0 || (total ?? 0) > limit) && (
            <div className="toolbar text-xs">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!offset}
                onClick={() => setOffset(offset - limit)}
              >
                <ChevronLeft size={14} /> Anterior
              </button>
              <span>Página {offset / limit + 1}</span>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={offset + limit >= (total ?? 0)}
                onClick={() => setOffset(offset + limit)}
              >
                Siguiente <ChevronRight size={14} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
