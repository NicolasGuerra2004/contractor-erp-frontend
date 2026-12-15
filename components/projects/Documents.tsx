import { useMutation } from '@tanstack/react-query';
import { Download, Paperclip, X } from 'lucide-react';
import { downloadDocument } from '../../api/files';
import { getApiErrorMessage } from '../../api/erpApi';
import { ErrorMessage } from '../ui/Feedback';

export function DownloadButton({ path }: { path: string }) {
  const download = useMutation({ mutationFn: () => downloadDocument(path), networkMode: 'always' });
  return (
    <div>
      <button
        className="text-link py-1"
        type="button"
        disabled={download.isPending}
        onClick={() => download.mutate()}
      >
        <Download size={15} />
        {download.isPending ? 'Descargando…' : 'Descargar documento'}
      </button>
      {download.error && <ErrorMessage message={getApiErrorMessage(download.error)} />}
    </div>
  );
}

export function DocumentPicker({
  path,
  file,
  onChange,
}: {
  path?: string | null;
  file?: File;
  onChange: (file?: File) => void;
}) {
  return (
    <section className="space-y-3">
      <div className="toolbar">
        <h2 className="section-title">
          <Paperclip size={16} />
          Documento del proyecto
        </h2>
        {path && <DownloadButton path={path} />}
      </div>
      <div className="rounded-lg border border-dashed border-line bg-surface p-3">
        <label className="btn btn-secondary cursor-pointer text-xs focus-within:outline-2 focus-within:outline-primary">
          {path ? 'Reemplazar documento' : 'Adjuntar documento (opcional)'}
          <input
            className="sr-only"
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) onChange(selected);
              e.target.value = '';
            }}
          />
        </label>
        <p className="mt-2 text-xs text-muted">
          Un PDF, JPG, PNG o WEBP de hasta 10 MB. Se subirá después de guardar el folio.
        </p>
        {file && (
          <div className="toolbar mt-2 rounded bg-soft px-2 text-xs">
            <strong className="wrap-anywhere">{file.name}</strong>
            <button
              className="icon-btn"
              type="button"
              aria-label="Quitar adjunto seleccionado"
              onClick={() => onChange()}
            >
              <X size={15} />
            </button>
          </div>
        )}
      </div>
      {path && file && (
        <p className="notice">La carga reemplazará el documento actual de forma permanente.</p>
      )}
    </section>
  );
}
