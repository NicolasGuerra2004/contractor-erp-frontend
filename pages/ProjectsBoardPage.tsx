import { useInfiniteQuery } from '@tanstack/react-query';
import { ChevronRight, CirclePlus, FolderKanban, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { getProjects } from '../api/projects';
import { ProjectCard } from '../components/projects/ProjectCard';
import { EmptyState, SearchField } from '../components/ui/ModuleParts';
import { QueryFeedback } from '../components/ui/QueryFeedback';
import type { ProjectStatus } from '../types/project.types';

const columns = [
  { status: 'PENDING', title: 'Pendientes', color: 'bg-warning' },
  { status: 'COMPLETED', title: 'Completados', color: 'bg-primary-hover' },
  { status: 'CANCELLED', title: 'Cancelados', color: 'bg-error' },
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

export function ProjectsBoardPage() {
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [filter, setFilter] = useState<ProjectStatus | ''>('');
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
      </header>
      <div
        className={`grid items-start gap-3 p-3 sm:p-4 ${filter ? 'max-w-2xl' : 'lg:grid-cols-3'}`}
      >
        {columns
          .filter((c) => !filter || filter === c.status)
          .map((column) => (
            <ProjectColumn key={column.status} column={column} search={term} />
          ))}
      </div>
      <Outlet />
    </>
  );
}
