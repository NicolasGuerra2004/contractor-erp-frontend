import { useState } from 'react';
import { ArrowRight, FileInput, PenLine } from 'lucide-react';
import { documentError } from '../../api/files';
import type { TextCell } from '../../utils/extract';
import { Dialog } from '../ui/Dialog';
import { Loading, ErrorMessage } from '../ui/Feedback';

export function PdfImport({
  label,
  apply,
  start,
  cancel,
}: {
  label: 'presupuesto' | 'factura';
  apply: (pages: TextCell[][]) => void;
  start: (file?: File, failed?: boolean) => void;
  cancel: () => void;
}) {
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const invoice = label === 'factura';
  const title = invoice ? 'Registrar factura' : 'Crear nuevo folio';
  async function read(file: File) {
    const problem = documentError(file);
    if (problem || file.type !== 'application/pdf')
      return setError(problem || 'Selecciona un archivo PDF.');
    setReading(true);
    setError('');
    try {
      const { readPdf } = await import('../../utils/pdf');
      const pages = await readPdf(file, invoice);
      if (!pages.some((page) => page.length)) throw Error();
      apply(pages);
    } catch {
      start(file, true);
      return;
    }
    start(file);
  }
  return (
    <Dialog
      label={title}
      onDismiss={() => {
        if (!reading) cancel();
      }}
      className="dialog-panel max-w-lg"
    >
      <div className="space-y-5 p-5 sm:p-6">
        <div>
          <h1 className="text-xl font-bold">{title}</h1>
          <p className="mt-1 text-muted">
            Elige cómo empezar. Podrás revisar todo antes de guardar.
          </p>
        </div>
        {reading ? (
          <Loading label="Leyendo el PDF en este equipo…" />
        ) : (
          <div className="space-y-3">
            <label className="relative flex items-center gap-4 rounded-lg bg-primary p-4 text-white hover:bg-primary-hover focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
              <FileInput size={26} className="shrink-0" aria-hidden />
              <span>
                <strong className="block text-base">Importar {label} PDF</strong>
                <span className="text-sm">Completa los datos y conserva el archivo adjunto.</span>
              </span>
              <ArrowRight className="ml-auto shrink-0" size={18} aria-hidden />
              <input
                type="file"
                className="absolute inset-0 size-full cursor-pointer opacity-0"
                accept="application/pdf"
                aria-label={'Importar ' + label + ' PDF'}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void read(file);
                }}
              />
            </label>
            <button
              className="flex w-full items-center gap-4 rounded-lg border border-line p-4 text-left font-semibold hover:bg-surface"
              type="button"
              onClick={() => start()}
            >
              <PenLine className="text-primary" size={22} />
              {invoice ? 'Registrar manualmente' : 'Crear manualmente'}
            </button>
          </div>
        )}
        {error && <ErrorMessage message={error} />}
        <div className="toolbar text-xs text-muted">
          <span>PDF de hasta 10 MiB</span>
          <button type="button" className="btn btn-secondary" disabled={reading} onClick={cancel}>
            Cancelar
          </button>
        </div>
      </div>
    </Dialog>
  );
}
