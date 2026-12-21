import { Download, X } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { useState } from 'react';
import { getProjects, type TableFilters } from '../../api/projects';
import { saveBlob } from '../../api/files';
import { santiagoToday } from '../../utils/values';
import type { ProjectStatus } from '../../types/project.types';

export function ExcelExport({
  filters,
  search,
  status,
  disabled,
}: {
  filters: TableFilters;
  search: string;
  status?: ProjectStatus;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function download() {
    setBusy(true);
    setError(false);
    try {
      const { collectPages, workbook } = await import('../../utils/folioExcel');
      const rows = await collectPages((offset) =>
        getProjects(
          active ? status : undefined,
          active ? search : '',
          offset,
          new AbortController().signal,
          active ? filters : { order: filters.order },
          100,
        ),
      );
      const bytes = workbook(rows, import.meta.env.VITE_WEB_URL || location.origin);
      await saveBlob(
        new Blob([new Uint8Array(bytes)], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        'Folios-' + santiagoToday() + '.xlsx',
      );
      setOpen(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        disabled={disabled || busy}
        className="btn btn-secondary"
        onClick={() => {
          setError(false);
          setOpen(true);
        }}
        aria-haspopup="dialog"
      >
        <Download size={16} />
        Exportar
      </button>
      {open && (
        <Dialog
          label="Exportar folios"
          className="dialog-panel max-w-sm"
          onDismiss={() => {
            if (!busy) setOpen(false);
          }}
        >
          <div className="space-y-4 p-5">
            <div className="toolbar">
              <h2 className="section-title">Exportar folios</h2>
              <button
                aria-label="Cerrar exportación"
                disabled={busy}
                className="icon-btn"
                onClick={() => setOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <label className="block">
              Alcance de exportación
              <select
                aria-label="Alcance de exportación"
                className="field mt-1"
                disabled={busy}
                value={active ? 'filtered' : 'all'}
                onChange={(e) => setActive(e.target.value === 'filtered')}
              >
                <option value="all">Todos los folios</option>
                <option value="filtered">Filtros activos</option>
              </select>
            </label>
            <button className="btn btn-secondary" disabled={busy} onClick={download}>
              {busy ? 'Preparando…' : 'Exportar Excel'}
            </button>
            {error && (
              <span role="alert" className="text-error">
                No se pudo exportar. Revisa la conexión, actualiza la lista y reintenta.
              </span>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
