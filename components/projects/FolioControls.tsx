import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Check,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Table2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { TableFilters } from '../../api/projects';
import { projectStatuses, type ProjectStatus } from '../../types/project.types';
import { months } from '../dashboard/format';
import { Dialog } from '../ui/Dialog';
import { ExcelExport } from './ExcelExport';

export type StatusFilter = ProjectStatus | '';
export function StatusPicker({
  status,
  counts,
  change,
}: {
  status: StatusFilter;
  counts?: Partial<Record<ProjectStatus, number>>;
  change: (value: StatusFilter) => void;
}) {
  return (
    <select
      className="folio-status-filter"
      value={status}
      aria-label="Filtrar por estado"
      onChange={(e) => change(e.target.value as StatusFilter)}
    >
      <option value="">Todos los estados</option>
      {Object.entries(projectStatuses).map(([key, title]) => (
        <option value={key} key={key}>
          {title}
          {counts ? ' · ' + (counts[key as ProjectStatus] ?? 0) : ''}
        </option>
      ))}
    </select>
  );
}

interface Controls {
  filters: TableFilters;
  status: StatusFilter;
  search: string;
  table: boolean;
  total?: number;
  onSearch: (term: string) => void;
  onFilter: (value: TableFilters, status: StatusFilter) => void;
  onSort: () => void;
  onTable: (table: boolean) => void;
}

function Filters({
  filters,
  status,
  onFilter,
  close,
}: Pick<Controls, 'filters' | 'status' | 'onFilter'> & { close: () => void }) {
  const [selected, setSelected] = useState(status);
  return (
    <Dialog label="Filtros de folios" className="dialog-panel max-w-sm" onDismiss={close}>
      <form
        className="space-y-4 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          onFilter(
            {
              order: filters.order,
              month: Number(data.get('month')) || undefined,
              year: Number(data.get('year')) || undefined,
            },
            selected,
          );
          close();
        }}
      >
        <div className="toolbar">
          <h2 className="section-title">Filtros de folios</h2>
          <button type="button" className="icon-btn" aria-label="Cerrar filtros" onClick={close}>
            <X size={17} />
          </button>
        </div>
        <label className="block font-semibold">
          Estado
          <StatusPicker status={selected} change={setSelected} />
        </label>
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="mb-1 font-semibold">Fecha comercial</legend>
          <select
            className="field"
            aria-label="Mes comercial"
            name="month"
            defaultValue={filters.month ?? ''}
          >
            <option value="">Todos los meses</option>
            {months.map((label, i) => (
              <option value={i + 1} key={label}>
                {label}
              </option>
            ))}
          </select>
          <input
            className="field"
            aria-label="Año comercial"
            name="year"
            inputMode="numeric"
            pattern="(?!0+$)[0-9]{1,4}"
            title="Ingresa un año entre 1 y 9999."
            placeholder="Todo año"
            defaultValue={filters.year ?? ''}
          />
        </fieldset>
        <div className="toolbar">
          <button
            type="button"
            className="text-link"
            onClick={() => {
              onFilter({ order: filters.order }, '');
              close();
            }}
          >
            Quitar filtros
          </button>
          <button className="btn">
            <Check size={16} />
            Aplicar filtros
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function FolioControls(props: Controls) {
  const { search, filters, status, table, total, onSearch, onSort, onTable } = props;
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const asc = filters.order === 'ASC';
  const Sort = asc ? ArrowUpNarrowWide : ArrowDownWideNarrow;
  const active = [
    status && projectStatuses[status],
    filters.month && months[filters.month - 1],
    filters.year,
  ].filter(Boolean);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        e.key !== '/' ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        document.querySelector('dialog[open]') ||
        (e.target instanceof Element &&
          e.target.closest('input, textarea, select, [contenteditable]'))
      )
        return;
      e.preventDefault();
      input.current?.focus();
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  return (
    <>
      <div className="toolbar folio-heading">
        <div className="flex items-center gap-2">
          <h1 className="font-bold tracking-tight">Folios</h1>
          <span className="folio-count" aria-live="polite">
            {total ?? '…'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <ExcelExport
            filters={filters}
            search={search.trim()}
            status={status || undefined}
            disabled={total == null}
          />
          <Link to="/folios/nuevo" state={{ fromBoard: true }} className="btn">
            <Plus size={16} />
            Nuevo folio
          </Link>
        </div>
      </div>
      <div className="folio-tools">
        <div className="folio-search">
          <Search size={17} />
          <input
            ref={input}
            type="search"
            autoComplete="off"
            maxLength={160}
            aria-label="Buscar por folio, título, cliente, RUT, lugar, OC o SII"
            placeholder="Buscar folio, cliente, RUT, lugar, OC o SII…"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
          />
          {search ? (
            <button
              className="icon-btn"
              aria-label="Borrar búsqueda"
              onClick={() => {
                onSearch('');
                input.current?.focus();
              }}
            >
              <X size={16} />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
        </div>
        <button
          className="btn btn-secondary"
          aria-haspopup="dialog"
          title={active.join(' · ') || 'Estado y fecha comercial'}
          aria-label={active.length ? 'Filtros · ' + active.join(' · ') : 'Filtros'}
          onClick={() => setOpen(true)}
        >
          <SlidersHorizontal size={16} />
          Filtros{active.length ? ' (' + active.length + ')' : ''}
        </button>
        <button
          className="btn btn-secondary"
          title="Invertir orden por número de folio"
          onClick={onSort}
        >
          <Sort size={17} />
          {asc ? 'Menor a mayor' : 'Mayor a menor'}
        </button>
        <div className="segmented" role="group" aria-label="Vista de folios">
          <button aria-label="Lista" aria-pressed={!table} onClick={() => onTable(false)}>
            <List size={16} />
            <span>Lista</span>
          </button>
          <button aria-label="Tabla" aria-pressed={table} onClick={() => onTable(true)}>
            <Table2 size={15} />
            <span>Tabla</span>
          </button>
        </div>
      </div>
      {open && <Filters {...props} close={() => setOpen(false)} />}
    </>
  );
}
