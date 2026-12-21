import { notificationQuery } from '../../api/notifications';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Building2, CalendarDays, MapPin, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useClosure } from './closure';
import { Link } from 'react-router-dom';
import { deleteProject, refreshProjects, updateProject } from '../../api/projects';
import {
  paymentModes,
  projectStatuses,
  type Project,
  type ProjectStatus,
  projectFolio,
  projectBalances,
} from '../../types/project.types';
import { money, dueDate } from '../dashboard/format';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const tones = {
  PENDING: 'bg-warning-bg text-warning',
  COMPLETED: 'bg-soft text-primary',
  PAID: 'bg-selected text-primary',
  CANCELLED: 'bg-error-bg text-error',
};

export function ProjectProgress({ project }: { project: Project }) {
  const notices = useQuery({ ...notificationQuery, enabled: false });
  const p = project.billing;
  const balances = projectBalances(project);
  const alerts = notices.error ? [] : (notices.data?.filter((a) => a.id === project.id) ?? []);
  const late = alerts.some((a) => a.kind === 'overdue');
  const note = late
    ? 'Cuota vencida'
    : alerts.some((a) => a.kind === 'today')
      ? 'Vence hoy'
      : alerts.some((a) => a.kind === 'soon')
        ? 'Próximo vencimiento'
        : alerts.some((a) => a.kind === 'missing_order')
          ? 'Solicitar OC'
          : alerts.some((a) => a.kind === 'unbilled')
            ? 'Sin factura'
            : alerts.some((a) => a.kind === 'settled')
              ? 'Revisar cierre'
              : '';
  return (
    <div className="text-caption text-muted">
      {balances && (
        <p>
          Por facturar {money(balances.toInvoice)} · Por cobrar {money(balances.toCollect)} con IVA
        </p>
      )}
      {!!p?.missing && <p className="text-warning">PDF pendientes · {p.missing}</p>}
      {note && <strong className={late ? 'text-error' : 'text-warning'}>{note}</strong>}
    </div>
  );
}

export function ProjectState({
  project,
  detail = false,
  completeOnly = false,
  onChanged,
}: {
  project: Project;
  detail?: boolean;
  completeOnly?: boolean;
  onChanged?: () => void;
}) {
  const requestClosure = useClosure();
  const cache = useQueryClient();
  const [action, setAction] = useState<{ next: ProjectStatus | 'delete'; original: Project }>();
  const next = action?.next;
  const setNext = (next: ProjectStatus | 'delete') => setAction({ next, original: project });
  const deleting = next === 'delete';
  const close = () => {
    setAction(undefined);
  };

  return (
    <div className="flex max-w-full flex-wrap items-center gap-1">
      {completeOnly ? (
        <button className="text-link" onClick={() => setNext('COMPLETED')}>
          Marcar como completado
        </button>
      ) : (
        <select
          className={`min-w-0 max-w-full cursor-pointer rounded px-1.5 py-1 text-caption font-semibold ${tones[project.status]}`}
          value={project.status}
          aria-label={`Estado del folio ${projectFolio(project)}`}
          onChange={(e) => {
            const status = e.target.value as ProjectStatus;
            if (status === 'PAID') {
              requestClosure({ id: project.id });
              return;
            }
            setNext(status);
          }}
        >
          {Object.entries(projectStatuses).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      )}
      {!detail && (
        <details className="relative">
          <summary
            title="Más acciones"
            aria-label={'Más acciones del folio ' + projectFolio(project)}
            className="cursor-pointer list-none p-1 font-bold"
          >
            •••
          </summary>
          <div className="absolute right-0 z-10 w-44 rounded-md border border-line bg-card p-1 shadow-md">
            <button
              className="text-error flex items-center gap-2 p-2"
              aria-label={`Eliminar folio ${projectFolio(project)}`}
              title="Eliminar folio"
              onClick={() => setNext('delete')}
            >
              <Trash2 size={15} /> Eliminar folio
            </button>
          </div>
        </details>
      )}
      {action && next && (
        <ConfirmDialog
          title={deleting ? 'Eliminar folio' : 'Cambiar estado'}
          danger={deleting}
          confirm={deleting ? 'Eliminar folio' : 'Confirmar cambio'}
          action={async () => {
            if (next === 'delete') return deleteProject(action.original);
            const record = await updateProject(action.original, { status: next });
            if (
              next === 'COMPLETED' &&
              (record.progress?.can_close || record.progress?.can_close_with_adjustment)
            )
              requestClosure({ id: record.id, record, offer: true });
          }}
          onClose={close}
          reload={() => {
            close();
            refreshProjects(cache);
          }}
          onSuccess={() => {
            onChanged?.();
            close();
            refreshProjects(cache);
          }}
        >
          <p className="mb-2 font-semibold text-ink">
            Folio {projectFolio(action.original)} · {action.original.title}
          </p>
          {next === 'delete' ? (
            '¿Eliminar el proyecto y sus partidas? Esta acción es permanente.'
          ) : (
            <>
              ¿Cambiar de <strong>{projectStatuses[action.original.status]}</strong> a{' '}
              <strong>{projectStatuses[next]}</strong>?
              {next === 'CANCELLED' && (
                <p className="notice">
                  No realizado indica que el trabajo no se ejecutó. Para un cobro completo
                  selecciona Cancelado (pagado).
                </p>
              )}
            </>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}

export function ProjectCard({ project }: { project: Project }) {
  return (
    <article
      className="card space-y-2 p-2.5 text-xs wrap-anywhere"
      aria-label={`Folio ${projectFolio(project)}`}
    >
      <div className="toolbar">
        <span className="font-mono font-bold text-primary">FOLIO {projectFolio(project)}</span>
        <ProjectState project={project} />
      </div>
      <div className="space-y-1">
        <h3 className="text-body font-semibold">
          <Link
            className="hover:underline"
            state={{ fromBoard: true }}
            to={`/folios/detalle/${project.id}`}
          >
            {project.title}
          </Link>
        </h3>
        <p className="flex items-center gap-1 text-muted">
          <Building2 size={14} className="shrink-0" />
          {project.client.name}
        </p>
        {project.work_place && (
          <p className="flex items-center gap-1 text-muted">
            <MapPin size={14} className="shrink-0" />
            {project.work_place}
          </p>
        )}
      </div>
      <div className="toolbar border-y border-line/60 py-2">
        <div className="space-y-1 text-muted">
          <span className="flex items-center gap-1">
            <CalendarDays size={13} />
            {dueDate(project.date)}
          </span>
          <p>{paymentModes[project.payment_modality]}</p>
        </div>
        <div className="text-right">
          <p className="text-caption text-muted">Neto presupuestado</p>
          <strong className="font-mono text-body">{money(project.total_net)}</strong>
        </div>
      </div>
      <ProjectProgress project={project} />
      <div className="toolbar">
        <div className="flex items-center">
          <Link className="text-link min-h-8 px-1" to={`/folios/editar/${project.id}`}>
            <Pencil size={14} />
            Editar
          </Link>
        </div>
        <Link
          className="text-link min-h-8"
          state={{ fromBoard: true }}
          to={`/folios/detalle/${project.id}`}
        >
          Ver ficha <ArrowRight size={14} />
        </Link>
      </div>
    </article>
  );
}
