import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { deleteClient, getClient } from '../api/clients';
import { refreshProjects } from '../api/projects';
import { ClientDialog } from '../components/clients/ClientDialog';
import { ClientList } from '../components/clients/ClientList';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Dialog } from '../components/ui/Dialog';
import { QueryFeedback } from '../components/ui/QueryFeedback';
import { useFormGuard } from '../components/ui/useFormGuard';
import { useFormState } from '../context/sessionDraft';
import type { Client } from '../types/client.types';

export function ClientsPage() {
  const [editing, setEditing] = useFormState<string | undefined>('editing', undefined);
  const [deleting, setDeleting] = useState<Client>();
  const [dirty, setDirty] = useFormState('client-dirty', false);
  const [notice, setNotice] = useState('');
  const cache = useQueryClient();
  useFormGuard(dirty, false);
  const client = useQuery({
    queryKey: ['clients', 'detail', editing],
    queryFn: ({ signal }) => getClient(editing!, signal),
    enabled: !!editing && editing !== 'new',
    gcTime: 0,
    retry: false,
    networkMode: 'always',
  });
  const close = () => setEditing(undefined);

  return (
    <div className="page">
      <header className="toolbar">
        <div>
          <Link className="text-link" to="/folios">
            <ArrowLeft size={14} /> Volver a folios
          </Link>
          <h1 className="mt-1 flex items-center gap-2 text-xl font-semibold">
            <Users size={21} className="text-primary" />
            Clientes
          </h1>
        </div>
        <button
          className="btn"
          onClick={() => {
            setNotice('');
            setEditing('new');
          }}
        >
          <UserPlus size={16} /> Nuevo cliente
        </button>
      </header>
      {notice && (
        <p role="status" className="rounded bg-soft p-2 text-primary">
          {notice}
        </p>
      )}
      <section className="card">
        <ClientList
          onEdit={(row) => {
            setNotice('');
            setEditing(row.id);
          }}
          onDelete={(row) => {
            setNotice('');
            setDeleting(row);
          }}
        />
      </section>
      {editing &&
        (editing === 'new' || client.data ? (
          <ClientDialog
            client={client.data}
            onDirty={setDirty}
            onClose={close}
            onSaved={(row) => {
              setNotice(`Cliente guardado · ${row.name}`);
              close();
            }}
          />
        ) : (
          <Dialog label="Consultar cliente" className="dialog-panel max-w-md" onDismiss={close}>
            <div className="p-4">
              <QueryFeedback error={client.error} retry={client.refetch} />
              <button className="btn btn-secondary" onClick={close}>
                Cerrar
              </button>
            </div>
          </Dialog>
        ))}
      {deleting && (
        <ConfirmDialog
          title="Eliminar cliente"
          confirm="Eliminar cliente"
          danger
          action={() => deleteClient(deleting.id)}
          onClose={() => setDeleting(undefined)}
          onSuccess={() => {
            void cache.invalidateQueries({ queryKey: ['clients'] });
            refreshProjects(cache);
            setNotice(`Cliente eliminado · ${deleting.name}`);
            setDeleting(undefined);
          }}
        >
          ¿Eliminar a <strong>{deleting.name}</strong>? Esta acción es permanente.
        </ConfirmDialog>
      )}
    </div>
  );
}
