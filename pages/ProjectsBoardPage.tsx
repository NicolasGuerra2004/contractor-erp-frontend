import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { getProjects, type TableFilters } from '../api/projects';
import {
  FolioControls,
  StatusPicker,
  type StatusFilter,
} from '../components/projects/FolioControls';
import { FolioList, FolioTable } from '../components/projects/FolioResults';
import { FolioSummary } from '../components/projects/FolioSummary';
import { QueryFeedback } from '../components/ui/QueryFeedback';
import { projectStatuses } from '../types/project.types';
import '../components/projects/folios.css';

const compact = window.matchMedia('(max-width: 1100px)');
function subscribe(change: () => void) {
  compact.addEventListener('change', change);
  return () => compact.removeEventListener('change', change);
}

type Position = [number, number];
type Memory = { lista?: Position; tabla?: Position; selected?: string };
const positions = new Map<string, Memory>();

// Each history entry keeps its own two scroll areas. No search text is persisted to disk.
function remember(key: string, memory: Memory) {
  positions.set(key, memory);
  if (positions.size > 30) positions.delete(positions.keys().next().value!);
}

export function ProjectsBoardPage() {
  const { state, key, pathname } = useLocation();
  const [params, change] = useSearchParams();
  const small = useSyncExternalStore(subscribe, () => compact.matches);
  const table = params.get('vista') === 'tabla';
  const view = table ? 'tabla' : 'lista';
  const status = (Object.keys(projectStatuses).find((s) => s === params.get('estado')) ??
    '') as StatusFilter;
  const filters: TableFilters = state?.filters ?? { order: 'DESC' };
  const search: string = state?.search ?? '';
  const offset: number = state?.offset ?? 0;
  const memory: Memory = positions.get(key) ?? state?.position ?? {};
  const cleaned = search.trim().replace(/^#(?=\d+(?:-\d+)?$)/, '');
  const [term, setTerm] = useState(cleaned);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(cleaned), 300);
    return () => clearTimeout(timer);
  }, [cleaned]);
  const waiting = term !== cleaned;
  const onBoard = pathname.replace(/\/$/, '') === '/folios';
  const query = useQuery({
    queryKey: ['projects', 'table', status, term, offset, filters],
    queryFn: ({ signal }) => getProjects(status || undefined, term, offset, signal, filters),
    enabled: onBoard && !waiting,
    staleTime: 15000,
    networkMode: 'always',
    retry: false,
  });
  const result = waiting ? undefined : query.data;
  const rows = result?.data ?? [];
  const selected = rows.find((row) => row.id === memory.selected) ?? rows[0];
  const reading = small && !!state?.reading && !!selected && !table;
  const filtered = !!(status || filters.year || filters.month);
  const meta = result?.meta;
  const save = (position: Memory, patch: object = {}, next = params) =>
    change(next, {
      replace: true,
      state: { ...state, ...patch, position },
      preventScrollReset: true,
    });
  const move = (offset: number) => save({}, { offset, reading: false });
  function criteria(search: string, filters: TableFilters, status: StatusFilter) {
    const next = new URLSearchParams(params);
    if (status) next.set('estado', status);
    else next.delete('estado');
    save({}, { search, filters, offset: 0, reading: false }, next);
  }
  function sort() {
    criteria(search, { ...filters, order: filters.order === 'ASC' ? 'DESC' : 'ASC' }, status);
  }
  const scroll = useRef<HTMLDivElement>(null);
  // A click or Enter may arrive before the browser dispatches its scroll event.
  function position(): Memory {
    const node = scroll.current;
    return node ? { ...memory, [view]: [node.scrollLeft, node.scrollTop] } : memory;
  }
  function switchView(showTable: boolean) {
    if (showTable === table) return;
    const next = new URLSearchParams(params);
    if (showTable) next.set('vista', 'tabla');
    else next.delete('vista');
    save({ ...position(), selected: selected?.id }, { reading: false }, next);
  }
  const restore = useCallback(
    (node: HTMLDivElement | null) => {
      scroll.current = node;
      const saved: Memory = positions.get(key) ?? state?.position ?? {};
      if (node) node.scrollTo(...(saved[view] ?? ([0, 0] as Position)));
    },
    [key, state, view],
  );
  const preview = selected && !table && (!small || reading) && onBoard;
  return (
    <>
      <div className="folio-workspace">
        {!reading && (
          <FolioControls
            search={search}
            table={table}
            filters={filters}
            status={status}
            total={meta?.total}
            onSearch={(text) => criteria(text, filters, status)}
            onSort={sort}
            onFilter={(options, s) => criteria(search, options, s)}
            onTable={switchView}
          />
        )}
        <div className={'folio-panes' + (table || small ? ' single' : '')}>
          {!reading && (
            <section className="folio-pane folio-results" aria-label="Resultados de folios">
              <div className="toolbar folio-results-head">
                <StatusPicker
                  status={status}
                  counts={result?.counts}
                  change={(s) => criteria(search, filters, s)}
                />
                {meta && (
                  <span>
                    {rows.length
                      ? offset + 1 + '–' + (offset + rows.length) + ' de ' + meta.total
                      : '0 resultados'}
                  </span>
                )}
              </div>
              {!result || query.error ? (
                <div className="p-4">
                  {waiting ? (
                    'Buscando…'
                  ) : (
                    <QueryFeedback error={query.error} retry={query.refetch} />
                  )}
                </div>
              ) : !rows.length ? (
                <div className="folio-empty">
                  <strong>Sin resultados</strong>
                  {filtered && (
                    <button
                      className="text-link"
                      onClick={() => criteria(search, { order: filters.order }, '')}
                    >
                      Buscar sin filtros
                    </button>
                  )}
                  {search && (
                    <button
                      className="text-link"
                      onClick={() => criteria('', { order: filters.order }, '')}
                    >
                      Limpiar búsqueda y filtros
                    </button>
                  )}
                  {!!offset && (
                    <button className="text-link" onClick={() => move(0)}>
                      Primera página
                    </button>
                  )}
                </div>
              ) : (
                <div
                  className="folio-scroll"
                  ref={restore}
                  onScroll={() => remember(key, position())}
                >
                  {table ? (
                    <FolioTable
                      rows={rows}
                      selected={selected.id}
                      order={filters.order}
                      sort={sort}
                      more={!!state?.more}
                      toggleColumns={() => save(position(), { more: !state?.more })}
                      select={(id) => remember(key, { ...position(), selected: id })}
                    />
                  ) : (
                    <FolioList
                      rows={rows}
                      selected={selected.id}
                      select={(id) => save({ ...position(), selected: id }, { reading: small })}
                    />
                  )}
                </div>
              )}
              {meta && (
                <footer className="toolbar folio-pages">
                  <span>
                    Página {Math.floor(offset / meta.limit) + 1} de{' '}
                    {Math.max(1, Math.ceil(meta.total / meta.limit))}
                  </span>
                  <div className="flex gap-2">
                    <button
                      className="icon-btn"
                      aria-label="Página anterior"
                      disabled={!offset}
                      onClick={() => move(Math.max(0, offset - meta.limit))}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      className="icon-btn"
                      aria-label="Página siguiente"
                      disabled={offset + meta.limit >= meta.total}
                      onClick={() => move(offset + meta.limit)}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </footer>
              )}
            </section>
          )}
          {preview ? (
            <FolioSummary
              key={selected.id}
              id={selected.id}
              back={reading ? () => save(memory, { reading: false }) : undefined}
            />
          ) : (
            !table &&
            !small && (
              <div className="folio-pane folio-empty">
                {waiting || query.isPending
                  ? 'Buscando…'
                  : 'Selecciona un folio para ver su ficha.'}
              </div>
            )
          )}
        </div>
      </div>
      <Outlet />
    </>
  );
}
