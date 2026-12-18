import { useState } from 'react';
import { getProjects, type TableFilters } from '../../api/projects';
import { saveBlob } from '../../api/files';
import { santiagoToday } from '../../utils/values';
import type { ProjectStatus } from '../../types/project.types';

export function ExcelExport({
  filters,
  search,
  status,
}: {
  filters: TableFilters;
  search: string;
  status?: ProjectStatus;
}) {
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
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap gap-2 items-center text-xs">
      <select
        aria-label="Alcance de exportación"
        className="field w-auto"
        value={active ? 'filtered' : 'all'}
        onChange={(e) => setActive(e.target.value === 'filtered')}
      >
        <option value="all">Todos los folios</option>
        <option value="filtered">Filtros activos</option>
      </select>
      <button className="btn btn-secondary" disabled={busy} onClick={download}>
        {busy ? 'Preparando…' : 'Exportar Excel'}
      </button>
      {error && (
        <span role="alert" className="text-error">
          No se pudo exportar. Revisa la conexión, actualiza la lista y reintenta.
        </span>
      )}
    </div>
  );
}
