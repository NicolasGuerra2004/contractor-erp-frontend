import { ExcelExport } from '../components/projects/ExcelExport';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ChevronRight, CirclePlus, FolderKanban, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { getProjects, type TableFilters } from '../api/projects';
import { money, dueDate } from '../components/dashboard/format';
import { Pager } from '../components/finance/Fields';
import { projectFolio } from '../types/project.types';
import { ProjectCard, ProjectState } from '../components/projects/ProjectCard';
import { EmptyState, SearchField } from '../components/ui/ModuleParts';
import { QueryFeedback } from '../components/ui/QueryFeedback';
import type { ProjectStatus } from '../types/project.types';

const columns = [
  { status: 'PENDING', title: 'Pendientes', color: 'bg-warning' },
  { status: 'COMPLETED', title: 'Completados', color: 'bg-primary-hover' },
  { status: 'PAID', title: 'Cancelados (pagados)', color: 'bg-primary' },
  { status: 'CANCELLED', title: 'No realizados', color: 'bg-error' },
] as const;

function ProjectColumn({ column, search }: { column: (typeof columns)[number]; search: string }) {
  const query = useInfiniteQuery({
    queryKey: ['projects', 'board', column.status, search],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => getProjects(column.status, search, pageParam, signal),
    getNextPageParam: ({ data, meta }) => {
      const next = meta.offset + data.length;
      return data.length && next < meta.total ? next : undefined;
    },
    networkMode: 'always',
    retry: false,
    staleTime: 15000,
  });
  const total = query.data?.pages[0].meta.total;
  const projects = query.data?.pages.flatMap((page) => page.data) ?? [];
  return (
    <section
      className="flex min-w-0 flex-col gap-2 rounded-lg bg-sidebar p-2"
      aria-label={column.title}
    >
      <h2 className="section-title p-1">
        <span className={`size-2.5 rounded-full ${column.color}`} />
        {column.title}
        {total != null && (
          <span className="rounded-full bg-selected px-2 font-mono text-caption text-muted">
            {total}
          </span>
        )}
      </h2>
      {projects.map((project) => (
        <ProjectCard key={project.id} project={project} />
      ))}
      {query.isPending || query.error ? (
        <QueryFeedback
          error={query.error}
          retry={query.isFetchNextPageError ? query.fetchNextPage : query.refetch}
        />
      ) : !projects.length ? (
        <div className="card">
          <EmptyState
            icon={FolderKanban}
            message={search ? 'Sin coincidencias.' : 'Sin folios en este estado.'}
          />
        </div>
      ) : (
        query.hasNextPage && (
          <button
            className="btn btn-secondary"
            disabled={query.isFetching}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage ? 'Cargando…' : `Cargar más · ${projects.length} de ${total}`}
          </button>
        )
      )}
    </section>
  );
}

function ProjectTable({
  filter,
  search,
  setFilter,
  filters,
}: {
  filter: ProjectStatus | '';
  search: string;
  setFilter: (status: string) => void;
  filters: TableFilters;
}) {
  const { state } = useLocation();
  const [params, change] = useSearchParams();
  const offset = state?.offset ?? 0;
  const move = (offset: number) =>
    change(params, { replace: true, state: { ...state, offset }, preventScrollReset: true });
  const query = useQuery({
    queryKey: ['projects', 'table', filter, search, offset, filters],
    queryFn: ({ signal }) => getProjects(filter || undefined, search, offset, signal, filters),
    staleTime: 15000,
    networkMode: 'always',
    retry: false,
  });
  if (!query.data || query.error)
    return <QueryFeedback error={query.error} retry={query.refetch} />;
  const { data: rows, counts, meta } = query.data;
  const all = counts && Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <section className="page">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Estados de folios">
        {[{ status: '', title: 'Todos' }, ...columns].map((c) => (
          <button
            key={c.status}
            aria-pressed={filter === c.status}
            onClick={() => setFilter(c.status)}
            className="rounded border border-line px-3 py-2 text-xs font-semibold text-primary aria-pressed:bg-primary aria-pressed:text-white"
          >
            {c.title} ·{' '}
            {c.status ? (counts?.[c.status as ProjectStatus] ?? 0) : (all ?? meta.total)}
          </button>
        ))}
      </div>
      {!rows.length ? (
        <EmptyState message="No hay folios en esta página." />
      ) : (
        <div className="overflow-auto max-h-[66vh] rounded-lg border border-line bg-card">
          <table
            className="w-full text-left text-xs tabular-nums [&_td]:px-2 [&_td]:py-1.5 [&_th]:px-2 [&_th]:py-2"
            aria-label="Listado de folios"
          >
            <thead className="table-head sticky top-0 z-10 bg-sidebar">
              <tr>
                <th>Folio</th>
                <th>Fecha comercial</th>
                <th>Cliente</th>
                <th>Descripción</th>
                {['Neto', 'Con IVA', 'Facturado', 'Cobrado'].map((label) => (
                  <th key={label} className="text-right">
                    {label}
                  </th>
                ))}
                <th>Estado</th>
                <th>Facturas SII</th>
                <th>Ficha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr className="even:bg-surface hover:bg-soft" key={row.id}>
                  <td>
                    <Link
                      className="text-link whitespace-nowrap"
                      state={{ fromBoard: true }}
                      to={'/folios/detalle/' + row.id}
                    >
                      #{projectFolio(row)}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap">{dueDate(row.date)}</td>
                  <td>{row.client.name}</td>
                  <td className="min-w-40 max-w-72 wrap-anywhere">{row.title}</td>
                  {[
                    row.total_net,
                    row.billing?.gross,
                    row.billing?.invoiced,
                    row.billing?.paid,
                  ].map((n, i) => (
                    <td key={i} className="text-right whitespace-nowrap">
                      {n == null ? '—' : money(n)}
                    </td>
                  ))}
                  <td className="min-w-44">
                    <ProjectState project={row} detail />
                  </td>
                  <td>{row.billing?.numbers.join(', ') || '—'}</td>
                  <td>
                    <Link
                      className="text-link"
                      state={{ fromBoard: true }}
                      to={'/folios/detalle/' + row.id}
                    >
                      Ver
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager {...meta} move={move} />
    </section>
  );
}

export function ProjectsBoardPage() {
  const { state } = useLocation();
  const search: string = state?.search ?? '';
  const [term, setTerm] = useState(search.trim().replace(/^#(?=\d+(?:-\d+)?$)/, ''));
  const setSearch = (value: string) =>
    change(params, {
      replace: true,
      state: { ...state, search: value, offset: 0 },
      preventScrollReset: true,
    });
  const [params, change] = useSearchParams();
  const filter = columns.find((c) => c.status === params.get('estado'))?.status ?? '';
  const filters: TableFilters = state?.filters ?? { order: 'DESC' };
  const setFilters = (value: TableFilters) =>
    change(params, {
      replace: true,
      state: { ...state, filters: value, offset: 0 },
      preventScrollReset: true,
    });
  const table = params.get('vista') === 'tabla';
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    change(next, { replace: true, state: { ...state, offset: 0 }, preventScrollReset: true });
  }
  const setFilter = (value: string) => update('estado', value);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim().replace(/^#(?=\d+(?:-\d+)?$)/, '')), 300);
    return () => clearTimeout(timer);
  }, [search]);

  return (
    <>
      <header className="space-y-3 border-b border-line/60 bg-sidebar px-4 py-3">
        <div className="toolbar">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-caption text-muted">
              Operaciones <ChevronRight size={12} aria-hidden /> Proyectos
            </span>
            <h1 className="text-xl font-semibold tracking-tight">Tablero de folios</h1>
          </div>
          <div className="flex gap-2">
            <Link className="btn btn-secondary" to="/clients">
              <Users size={16} /> Clientes
            </Link>
            <Link className="btn" to="/folios/nuevo">
              <CirclePlus size={16} aria-hidden /> Nuevo folio
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchField
            label="Buscar por folio, título o cliente"
            value={search}
            onChange={setSearch}
          />
          {!table && (
            <select
              className="field h-8 w-auto text-xs"
              aria-label="Filtrar por estado"
              value={filter}
              onChange={(e) => setFilter(e.target.value as ProjectStatus | '')}
            >
              <option value="">Todos los estados</option>
              {columns.map((c) => (
                <option key={c.status} value={c.status}>
                  {c.title}
                </option>
              ))}
            </select>
          )}
          {table && (
            <>
              <select
                className="field w-auto text-xs"
                aria-label="Orden de folio"
                value={filters.order}
                onChange={(e) =>
                  setFilters({ ...filters, order: e.target.value === 'ASC' ? 'ASC' : 'DESC' })
                }
              >
                <option value="DESC">Folio mayor primero</option>
                <option value="ASC">Folio menor primero</option>
              </select>
              <select
                className="field w-auto text-xs"
                aria-label="Mes comercial"
                value={filters.month ?? ''}
                onChange={(e) =>
                  setFilters({ ...filters, month: Number(e.target.value) || undefined })
                }
              >
                <option value="">Todos los meses</option>
                {Array.from({ length: 12 }, (_, i) => (
                  <option value={i + 1} key={i}>
                    {new Date(2000, i, 1).toLocaleString('es-CL', { month: 'long' })}
                  </option>
                ))}
              </select>
              <input
                aria-label="Año comercial"
                type="number"
                min={1}
                max={9999}
                className="field w-28 text-xs"
                placeholder="Todo año"
                value={filters.year ?? ''}
                onChange={(e) => {
                  const year = Number(e.target.value);
                  if (Number.isInteger(year) && year >= 0 && year <= 9999)
                    setFilters({ ...filters, year: year || undefined });
                }}
              />
            </>
          )}
          <ExcelExport
            filters={table ? filters : { order: 'DESC' }}
            search={term}
            status={filter || undefined}
          />
          <div className="segmented sm:ml-auto" role="group" aria-label="Vista de folios">
            <button aria-pressed={!table} onClick={() => update('vista', '')}>
              Tablero
            </button>
            <button aria-pressed={table} onClick={() => update('vista', 'tabla')}>
              Tabla
            </button>
          </div>
          {(search || filter || (table && (filters.month || filters.year))) && (
            <button
              className="text-link"
              onClick={() => {
                const next = new URLSearchParams(params);
                next.delete('estado');
                change(next, { replace: true, state: null });
              }}
            >
              Limpiar
            </button>
          )}
        </div>
        <p className="text-caption text-muted">
          Cancelado (pagado) indica pago completo. No realizado corresponde a un trabajo que no se
          ejecutó.
        </p>
      </header>
      {table ? (
        <ProjectTable
          key={JSON.stringify([filter, term, filters])}
          filters={filters}
          setFilter={setFilter}
          search={term}
          filter={filter}
        />
      ) : (
        <div
          className={`grid items-start gap-3 p-3 sm:p-4 ${filter ? 'max-w-2xl' : 'md:grid-cols-2 xl:grid-cols-4'}`}
        >
          {columns
            .filter((c) => !filter || filter === c.status)
            .map((column) => (
              <ProjectColumn key={column.status} column={column} search={term} />
            ))}
        </div>
      )}
      <Outlet />
    </>
  );
}
