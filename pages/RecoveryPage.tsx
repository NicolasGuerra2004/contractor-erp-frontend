import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import { erpApi } from '../api/erpApi';
import { downloadName, saveBlob } from '../api/files';
import { refreshProjects } from '../api/projects';
import { Pager } from '../components/finance/Fields';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { QueryFeedback } from '../components/ui/QueryFeedback';
import type { Page } from '../types/client.types';

const folders = {
  supports: 'HES o informe',
  projects: 'Folio',
  invoices: 'Factura',
  purchases: 'Compra',
  debts: 'Gasto',
};
type Entry = {
  id: string;
  folder: keyof typeof folders;
  source_id: string;
  retired_at: string;
  label: string | null;
  has_current: boolean;
  allowed: boolean;
  revision: string;
};
type Choice = { entry: Entry; action: 'restore' | 'copy' };
const retired = '/retired-documents';
async function recover({ entry, action }: Choice) {
  const path = retired + '/' + entry.id + '/' + action;
  const body = { confirmed: true, revision: entry.revision };
  if (action === 'restore') {
    await erpApi.post(path, { ...body, replace: entry.has_current });
    return;
  }
  const { data } = await erpApi.post<Blob>(path, body, { responseType: 'blob' });
  await saveBlob(data, downloadName('Adjunto-' + entry.id, data.type));
}

export function RecoveryPage() {
  const admin = useAuth().user?.roles.includes('admin');
  const [offset, move] = useState(0);
  const [choice, choose] = useState<Choice>();
  const [notice, setNotice] = useState('');
  const cache = useQueryClient();
  const list = useQuery({
    queryKey: ['retired-documents', offset],
    queryFn: async ({ signal }) =>
      (await erpApi.get<Page<Entry>>(retired, { params: { offset, limit: 10 }, signal })).data,
    enabled: !!admin,
    gcTime: 0,
    retry: false,
  });
  if (!admin) return <Navigate to="/" replace />;
  if (!list.data || list.error) return <QueryFeedback error={list.error} retry={list.refetch} />;
  const copy = choice?.action === 'copy';
  function reload() {
    choose(undefined);
    void list.refetch();
  }
  return (
    <div className="page">
      <header className="card toolbar">
        <h1 className="text-xl font-semibold">Papelera de adjuntos</h1>
        <button className="btn btn-secondary" onClick={reload}>
          Actualizar
        </button>
      </header>
      <p>
        Solo se recuperan archivos. Los registros eliminados o protegidos permiten descargar una
        copia por separado.
      </p>
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      {!list.data.data.length && <p>No hay adjuntos retirados en esta página.</p>}
      {list.data.data.map((entry) => (
        <section key={entry.id} className="card toolbar">
          <div>
            <strong>
              {folders[entry.folder]} · {entry.label ?? 'Origen eliminado'}
            </strong>
            <p className="text-sm text-muted">
              Retirado el{' '}
              {new Date(entry.retired_at).toLocaleString('es-CL', { timeZone: 'America/Santiago' })}
            </p>
            <p className="text-xs text-muted">Origen {entry.source_id}</p>
          </div>
          <button className="text-link" onClick={() => choose({ entry, action: 'copy' })}>
            Descargar copia
          </button>
          {entry.allowed && (
            <button className="btn" onClick={() => choose({ entry, action: 'restore' })}>
              Restaurar vínculo
            </button>
          )}
        </section>
      ))}
      <Pager {...list.data.meta} move={move} />
      {choice && (
        <ConfirmDialog
          title={copy ? '¿Descargar una copia?' : '¿Restaurar el adjunto?'}
          confirm={
            copy
              ? 'Descargar'
              : choice.entry.has_current
                ? 'Reemplazar y conservar el actual'
                : 'Restaurar'
          }
          action={() => recover(choice)}
          onClose={() => choose(undefined)}
          reload={reload}
          onSuccess={() => {
            choose(undefined);
            if (!copy) {
              setNotice('Adjunto restaurado.');
              if (offset && list.data?.data.length === 1) move(offset - 10);
              else void list.refetch();
              refreshProjects(cache);
              void cache.invalidateQueries({ queryKey: ['debts'] });
            }
          }}
        >
          {copy
            ? 'La copia se guardará en tu equipo sin modificar el registro.'
            : choice.entry.has_current
              ? 'Se reemplazará el adjunto actual y podrás recuperarlo desde esta papelera.'
              : 'Se volverá a vincular el archivo al registro de origen.'}
        </ConfirmDialog>
      )}
    </div>
  );
}
