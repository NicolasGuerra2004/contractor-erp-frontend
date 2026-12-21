// Kept for the local operator trial. Not mounted by the list or table.
import { useInfiniteQuery } from '@tanstack/react-query';
import { FolderKanban } from 'lucide-react';
import { getProjects } from '../../api/projects';
import { EmptyState } from '../ui/ModuleParts';
import { QueryFeedback } from '../ui/QueryFeedback';
import { ProjectCard } from './ProjectCard';
import type { ProjectStatus } from '../../types/project.types';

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

export function ProjectKanban({ filter, term }: { filter: ProjectStatus | ''; term: string }) {
  return (
    <div
      className={`grid items-start gap-3 p-3 sm:p-4 ${filter ? 'max-w-2xl' : 'md:grid-cols-2 xl:grid-cols-4'}`}
    >
      {columns
        .filter((c) => !filter || filter === c.status)
        .map((column) => (
          <ProjectColumn key={column.status} column={column} search={term} />
        ))}
    </div>
  );
}
