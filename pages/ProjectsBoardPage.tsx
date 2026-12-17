import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ChevronRight, CirclePlus, FolderKanban, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Outlet, useSearchParams } from 'react-router-dom';
import { getProjects } from '../api/projects';
import { money, dueDate } from '../components/dashboard/format';
import { Pager } from '../components/finance/Fields';
import { projectStatuses } from '../types/project.types';
import { ProjectCard, ProjectProgress } from '../components/projects/ProjectCard';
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

function ProjectTable({ filter, search }: { filter: ProjectStatus | ''; search: string }) {
  const [offset, move] = useState(0);
  const [order, sort] = useState('default');
  const query = useQuery({
    queryKey: ['projects', 'table', filter, search, offset],
    queryFn: ({ signal }) => getProjects(filter || undefined, search, offset, signal),
    staleTime: 15000,
    networkMode: 'always',
    retry: false,
  });
  if (!query.data || query.error)
    return <QueryFeedback error={query.error} retry={query.refetch} />;
  const rows = [...query.data.data];
  if (order !== 'default')
    rows.sort((a, b) =>
      order === 'sheet'
        ? b.sheet - a.sheet
        : order === 'net'
          ? b.total_net - a.total_net
          : order === 'date'
            ? b.date.localeCompare(a.date)
            : a.client.name.localeCompare(b.client.name, 'es'),
    );
  return (
    <section className="page">
      <div className="toolbar">
        <strong>{query.data.meta.total} folios</strong>
        <label className="flex flex-wrap items-center gap-2 text-sm">
          Orden de esta página
          <select className="field w-auto" value={order} onChange={(e) => sort(e.target.value)}>
            <option value="default">Original</option>
            <option value="sheet">Folio mayor</option>
            <option value="date">Más recientes</option>
            <option value="client">Cliente A–Z</option>
            <option value="net">Mayor presupuesto</option>
          </select>
        </label>
      </div>
      {!rows.length ? (
        <EmptyState message="No hay folios en esta página." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-card">
          <table
            className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-3"
            aria-label="Listado de folios"
          >
            <thead className="table-head">
              <tr>
                <th>Folio</th>
                <th>Trabajo</th>
                <th>Cliente</th>
                <th>Fecha</th>
                <th>Estado</th>
                <th className="text-right">Presupuesto neto</th>
                <th>Seguimiento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr className="hover:bg-soft" key={row.id}>
                  <td>
                    <Link className="text-link font-mono" to={'/folios/detalle/' + row.id}>
                      #{row.sheet}
                    </Link>
                  </td>
                  <td className="min-w-40">{row.title}</td>
                  <td>{row.client.name}</td>
                  <td className="whitespace-nowrap">{dueDate(row.date)}</td>
                  <td>{projectStatuses[row.status]}</td>
                  <td className="text-right font-mono">{money(row.total_net)}</td>
                  <td>
                    <ProjectProgress project={row} />
                    <Link className="text-link whitespace-nowrap" to={'/folios/detalle/' + row.id}>
                      Ver ficha y saldo
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager {...query.data.meta} move={move} />
    </section>
  );
}

export function ProjectsBoardPage() {
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [params, change] = useSearchParams();
  const filter = columns.find((c) => c.status === params.get('estado'))?.status ?? '';
  const table = params.get('vista') === 'tabla';
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    change(next, { replace: true });
  }
  const setFilter = (value: string) => update('estado', value);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim().replace(/^#(?=\d+$)/, '')), 300);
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
          <div className="segmented sm:ml-auto" role="group" aria-label="Vista de folios">
            <button aria-pressed={!table} onClick={() => update('vista', '')}>
              Tablero
            </button>
            <button aria-pressed={table} onClick={() => update('vista', 'tabla')}>
              Tabla
            </button>
          </div>
          {(search || filter) && (
            <button
              className="text-link"
              onClick={() => {
                setSearch('');
                setFilter('');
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
        <ProjectTable key={JSON.stringify([filter, term])} search={term} filter={filter} />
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
