import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { updateProject, refreshProjects } from '../../api/projects';
import { getApiErrorMessage, isVersionConflict } from '../../api/erpApi';
import type { ProjectRecord } from '../../types/project.types';
import { money } from '../dashboard/format';
import { Dialog } from '../ui/Dialog';
import { ErrorMessage, Loading } from '../ui/Feedback';

export function ClosureAdjustmentDialog({
  project,
  onClose,
  onSuccess,
}: {
  project: ProjectRecord;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const cache = useQueryClient();
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const difference = project.progress.difference;
  const needsAdjustment = difference !== 0;
  const mutation = useMutation({
    retry: false,
    networkMode: 'always',
    mutationFn: () =>
      updateProject(project, {
        status: 'PAID',
        work_completed_confirmation: confirmed,
        ...(needsAdjustment
          ? {
              adjustment_confirmation: {
                amount: difference,
                reason: reason.trim(),
              },
            }
          : {}),
      }),
    onError: (error) => {
      if (isVersionConflict(error)) refreshProjects(cache);
    },
    onSuccess: () => {
      refreshProjects(cache);
      onSuccess();
    },
  });
  const canSubmit =
    project.status === 'COMPLETED' &&
    (project.progress.can_close || project.progress.can_close_with_adjustment) &&
    confirmed &&
    (!needsAdjustment || (project.progress.can_close_with_adjustment && !!reason.trim()));

  return (
    <Dialog
      label={needsAdjustment ? 'Cerrar folio con ajuste' : 'Cerrar folio'}
      className="dialog-panel max-w-lg"
      onDismiss={() => !mutation.isPending && onClose()}
    >
      <form
        className="space-y-3 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) mutation.mutate();
        }}
      >
        <h2 className="section-title">
          {needsAdjustment ? 'Confirmar cierre con ajuste' : 'Confirmar cierre del folio'}
        </h2>
        <p className="text-sm text-muted">
          Folio {project.commercial_sheet} · {project.title}
        </p>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded bg-surface p-2">
            <dt className="text-muted">Presupuesto con IVA</dt>
            <dd className="font-mono font-semibold">{money(project.progress.gross)}</dd>
          </div>
          <div className="rounded bg-surface p-2">
            <dt className="text-muted">Total facturado</dt>
            <dd className="font-mono font-semibold">{money(project.progress.invoiced)}</dd>
          </div>
          <div className="rounded bg-surface p-2">
            <dt className="text-muted">Total cobrado</dt>
            <dd className="font-mono font-semibold">{money(project.progress.paid)}</dd>
          </div>
          <div className="rounded bg-surface p-2">
            <dt className="text-muted">Diferencia presupuesto − cobrado</dt>
            <dd className="font-mono font-semibold">{money(difference)}</dd>
          </div>
        </dl>
        {needsAdjustment && (
          <label className="block text-sm font-medium">
            Motivo del ajuste
            <textarea
              className="field mt-1.5 min-h-20"
              maxLength={500}
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <span className="text-caption text-muted">
              El ajuste conserva el signo y no modifica los importes contables.
            </span>
          </label>
        )}
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1 accent-primary"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          <span>
            Confirmo que el trabajo está terminado.
            {needsAdjustment &&
              ` Acepto expresamente el ajuste de ${money(difference)} y el saldo administrativo final de $0.`}
          </span>
        </label>
        {mutation.error && <ErrorMessage message={getApiErrorMessage(mutation.error)} />}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Volver
          </button>
          <button className="btn" disabled={!canSubmit || mutation.isPending}>
            {mutation.isPending ? (
              <Loading label="Cerrando folio…" />
            ) : needsAdjustment ? (
              'Cerrar con ajuste'
            ) : (
              'Cerrar como pagado'
            )}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
