import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Building2, CalendarDays, MapPin, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { deleteProject, refreshProjects, updateProject } from '../../api/projects';
import {
  paymentModes,
  projectStatuses,
  type Project,
  type ProjectStatus,
} from '../../types/project.types';
import { money, dueDate } from '../dashboard/format';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const tones = {
  PENDING: 'bg-warning-bg text-warning',
  COMPLETED: 'bg-soft text-primary',
  CANCELLED: 'bg-error-bg text-error',
};

export function ProjectCard({ project }: { project: Project }) {
  const cache = useQueryClient();
  const [action, setAction] = useState<{ next: ProjectStatus | 'delete'; original: Project }>();
  const next = action?.next;
  const setNext = (next: ProjectStatus | 'delete') => setAction({ next, original: project });
  const deleting = next === 'delete';
  const close = () => setAction(undefined);
  return (
    <article
      className="card space-y-2 p-2.5 text-xs wrap-anywhere"
      aria-label={`Folio ${project.sheet}`}
    >
      <div className="toolbar">
        <span className="font-mono font-bold text-primary">FOLIO #{project.sheet}</span>
        <select
          className={`max-w-full cursor-pointer rounded px-1.5 py-1 text-caption font-semibold ${tones[project.status]}`}
          value={project.status}
          aria-label={`Estado del folio ${project.sheet}`}
          onChange={(e) => setNext(e.target.value as ProjectStatus)}
        >
          {Object.entries(projectStatuses).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <h3 className="text-body font-semibold">{project.title}</h3>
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
      <div className="toolbar">
        <div className="flex items-center">
          <Link className="text-link min-h-8 px-1" to={`/folios/editar/${project.id}`}>
            <Pencil size={14} />
            Editar
          </Link>
          <button
            className="icon-btn danger"
            aria-label={`Eliminar folio ${project.sheet}`}
            title="Eliminar folio"
            onClick={() => setNext('delete')}
          >
            <Trash2 size={15} />
          </button>
        </div>
        <Link className="text-link min-h-8" to={`/folios/detalle/${project.id}`}>
          Ver ficha <ArrowRight size={14} />
        </Link>
      </div>
      {action && next && (
        <ConfirmDialog
          title={deleting ? 'Eliminar folio' : 'Cambiar estado'}
          danger={deleting}
          confirm={deleting ? 'Eliminar folio' : 'Confirmar cambio'}
          action={() =>
            next === 'delete'
              ? deleteProject(action.original)
              : updateProject(action.original, { status: next })
          }
          onClose={close}
          reload={() => {
            close();
            refreshProjects(cache);
          }}
          onSuccess={() => {
            close();
            refreshProjects(cache);
          }}
        >
          <p className="mb-2 font-semibold text-ink">
            Folio #{action.original.sheet} · {action.original.title}
          </p>
          {next === 'delete' ? (
            '¿Eliminar el proyecto y sus partidas? Esta acción es permanente.'
          ) : (
            <>
              ¿Cambiar de <strong>{projectStatuses[action.original.status]}</strong> a{' '}
              <strong>{projectStatuses[next]}</strong>?
            </>
          )}
        </ConfirmDialog>
      )}
    </article>
  );
}
