import { ChevronRight, CirclePlus, FolderKanban } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';
import { EmptyState, SearchField } from '../components/ui/ModuleParts';

const columns = [
  { title: 'Pendientes', color: 'bg-warning' },
  { title: 'Completados', color: 'bg-primary-hover' },
  { title: 'Cancelados', color: 'bg-error' },
];

export function ProjectsBoardPage() {
  return (
    <>
      <header className="space-y-2 bg-sidebar px-4 py-2">
        <div className="toolbar">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-caption text-muted">
              Operaciones <ChevronRight size={12} aria-hidden /> Proyectos
            </span>
            <h1 className="text-xl font-semibold tracking-tight">Tablero de folios</h1>
          </div>
          <Link className="btn" to="/folios/nuevo">
            <CirclePlus size={16} aria-hidden /> Nuevo folio
          </Link>
        </div>
        <SearchField label="Buscar por folio, proyecto o cliente" />
      </header>
      <div className="grid gap-4 p-4 lg:grid-cols-3">
        {columns.map(({ title, color }) => (
          <section key={title} className="min-w-0 rounded-lg bg-sidebar p-2">
            <h2 className="section-title px-1 pb-2">
              <span className={`size-2.5 rounded-full ${color}`} />
              {title}
            </h2>
            <div className="card">
              <EmptyState icon={FolderKanban} message="Tablero pendiente de integración." />
            </div>
          </section>
        ))}
      </div>
      <Outlet />
    </>
  );
}
