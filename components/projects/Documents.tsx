import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Eye } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { isAxiosError } from 'axios';
import { refreshFinance } from '../finance/actions';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Paperclip, X } from 'lucide-react';
import {
  downloadDocument,
  readDocument,
  type DocumentFolder,
  type FileFolder,
} from '../../api/files';
import { getApiErrorMessage } from '../../api/erpApi';
import { ErrorMessage } from '../ui/Feedback';

export function DownloadButton({
  path,
  folder,
  name,
  label = 'Descargar documento',
}: {
  path: string;
  folder?: DocumentFolder;
  label?: string;
  name?: string;
}) {
  const [preview, show] = useState(false);
  const cache = useQueryClient();
  const download = useMutation({
    mutationFn: () => downloadDocument(path, folder, name),
    networkMode: 'always',
    onError: (error) => {
      if (isAxiosError(error) && error.response?.status === 404) refreshFinance(cache);
    },
  });
  return (
    <div className="flex flex-wrap gap-3">
      <button type="button" className="text-link py-1" onClick={() => show(true)}>
        <Eye size={15} />
        Ver documento
      </button>
      {preview && <Preview key={path} path={path} folder={folder} close={() => show(false)} />}
      <button
        className="text-link py-1"
        type="button"
        disabled={download.isPending}
        onClick={() => download.mutate()}
      >
        <Download size={15} />
        {download.isPending ? 'Descargando…' : label}
      </button>
      {download.error && (
        <ErrorMessage
          message={
            isAxiosError(download.error)
              ? getApiErrorMessage(download.error)
              : 'No se pudo guardar el documento. Comprueba el formato, la extensión y los permisos del destino.'
          }
        />
      )}
    </div>
  );
}

export function DocumentPicker({
  required,
  folder = 'projects',
  path,
  file,
  onChange,
}: {
  folder?: FileFolder;
  required?: boolean;
  path?: string | null;
  file?: File;
  onChange: (file?: File) => void;
}) {
  return (
    <section className="space-y-3">
      <div className="toolbar">
        <h2 className="section-title">
          <Paperclip size={16} />
          {folder === 'projects'
            ? 'Documento del proyecto'
            : folder === 'invoices'
              ? 'Archivo de la factura'
              : folder === 'debts'
                ? 'Comprobante de pago'
                : 'Comprobante de compra'}
        </h2>
        {path && <DownloadButton path={path} folder={folder} />}
      </div>
      <div className="rounded-lg border border-dashed border-line bg-surface p-3">
        <label className="btn btn-secondary cursor-pointer text-xs focus-within:outline-2 focus-within:outline-primary">
          {file
            ? 'Cambiar archivo'
            : path
              ? 'Reemplazar documento'
              : required
                ? 'Elegir archivo'
                : 'Adjuntar documento (opcional)'}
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
          {file
            ? 'Se adjuntará al guardar. No necesitas volver a seleccionarlo.'
            : 'Un PDF, JPG, PNG o WEBP de hasta 10 MiB.'}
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
        <p className="notice">
          El documento actual pasará a la papelera de adjuntos. Un administrador podrá recuperarlo.
        </p>
      )}
    </section>
  );
}

export function ReviewLayout({
  file,
  children,
  failed,
  section,
}: {
  section?: number;
  file?: File;
  children: ReactNode;
  failed?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState(() => window.matchMedia('(min-width: 85rem)').matches);
  useEffect(() => {
    if (!open) return;
    const mq = window.matchMedia('(min-width: 85rem)');
    const resize = () => setSide(mq.matches);
    mq.addEventListener('change', resize);
    return () => mq.removeEventListener('change', resize);
  }, [open]);
  const pdf = file?.type === 'application/pdf' ? file : undefined;
  const split = !!pdf && open && side;
  return (
    <>
      {pdf && (
        <div className="toolbar border-b border-line bg-surface px-4 py-2 text-xs">
          <span className="min-w-0 flex-1 truncate font-semibold" title={pdf.name}>
            {pdf.name}
          </span>
          <button
            className="text-link"
            type="button"
            onClick={() => {
              setSide(window.matchMedia('(min-width: 85rem)').matches);
              setOpen(!open);
            }}
          >
            <Eye size={16} />
            {split ? 'Ocultar PDF' : 'Ver PDF'}
          </button>
          {failed && (
            <p role="alert" className="w-full text-warning">
              No se pudo extraer el contenido. Conservamos el PDF. Completa los datos manualmente o
              cambia el archivo.
            </p>
          )}
        </div>
      )}
      <div className={'flex min-h-0 flex-1 ' + (split ? 'review-open' : '')}>
        <div key={section} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          {children}
        </div>
        {pdf && open && (
          <Preview
            key={pdf.name + pdf.lastModified + '-' + pdf.size + '-' + side}
            path=""
            local={pdf}
            side={side}
            close={() => setOpen(false)}
          />
        )}
      </div>
    </>
  );
}

function Preview({
  local,
  side,
  path,
  folder,
  close,
}: {
  path: string;
  folder?: DocumentFolder;
  close: () => void;
  local?: File;
  side?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  // One authenticated transfer per open dialog, including page changes.
  const [file] = useState(() => {
    let request: ReturnType<typeof readDocument> | undefined;
    return {
      load: () =>
        (request ??= local
          ? Promise.resolve({ data: local, name: local.name })
          : readDocument(path, folder)),
    };
  });
  useEffect(() => {
    let active = true;
    let dispose = () => {};
    async function draw() {
      const { data } = await file.load();
      if (!active) return;
      const node = canvas.current!;
      if (data.type === 'application/pdf') {
        const { openPdf } = await import('../../utils/pdf');
        const { task, doc } = await openPdf(data);
        if (!active) {
          await task.destroy();
          return;
        }
        dispose = () => {
          void task.destroy();
        };
        setPages(doc.numPages);
        const pdfPage = await doc.getPage(page);
        if (!active) return;
        const { width, height } = pdfPage.getViewport({ scale: 1 });
        const viewport = pdfPage.getViewport({
          scale: Math.min(2, 3000 / Math.max(width, height)),
        });
        node.width = viewport.width;
        node.height = viewport.height;
        await pdfPage.render({ canvas: node, viewport }).promise;
      } else {
        const bitmap = await createImageBitmap(data);
        if (active) {
          const scale = Math.min(1, 3000 / Math.max(bitmap.width, bitmap.height));
          node.width = bitmap.width * scale;
          node.height = bitmap.height * scale;
          node.getContext('2d')!.drawImage(bitmap, 0, 0, node.width, node.height);
        }
        bitmap.close();
      }
      if (active) setReady(true);
    }
    void draw().catch((e) => {
      if (active)
        setError(
          isAxiosError(e)
            ? getApiErrorMessage(e)
            : 'No se pudo abrir el documento. Puede estar dañado o protegido.',
        );
    });
    return () => {
      active = false;
      dispose();
    };
  }, [file, page]);
  function move(n: number) {
    setReady(false);
    setPage(n);
  }
  const content = (
    <>
      <div className="toolbar sticky top-0 bg-card p-3">
        <b>Vista previa</b>
        {pages > 1 && (
          <div className="flex gap-2">
            <button type="button" disabled={!ready || page === 1} onClick={() => move(page - 1)}>
              Anterior
            </button>
            {page} / {pages}
            <button
              type="button"
              disabled={!ready || page === pages}
              onClick={() => move(page + 1)}
            >
              Siguiente
            </button>
          </div>
        )}
        <button type="button" className="btn btn-secondary" onClick={close}>
          Cerrar
        </button>
      </div>
      {error ? (
        <ErrorMessage message={error} />
      ) : (
        !ready && (
          <p role="status" className="p-4">
            Abriendo documento…
          </p>
        )
      )}
      <canvas
        ref={canvas}
        hidden={!ready}
        className="mx-auto h-auto max-w-full"
        aria-label={'Página ' + page}
      />
    </>
  );
  return side ? (
    <aside
      className="w-[40%] overflow-auto border-l border-line bg-surface"
      aria-label="Vista previa"
    >
      {content}
    </aside>
  ) : (
    <Dialog label="Vista previa" className="dialog-panel max-w-4xl" onDismiss={close}>
      {content}
    </Dialog>
  );
}
