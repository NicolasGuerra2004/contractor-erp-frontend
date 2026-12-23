import { Link } from 'react-router-dom';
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
  onReview,
  refreshing,
  refreshError,
}: {
  project: ProjectRecord;
  onClose: () => void;
  onSuccess: () => void;
  onReview: () => void;
  refreshing: boolean;
  refreshError: unknown;
}) {
  const cache = useQueryClient();
  const [reason, setReason] = useState('');
  const revision = [project.version, project.billing_revision, project.progress.difference].join(
    '/',
  );
  const [approval, approve] = useState('');
  const confirmed = revision === approval;
  const difference = project.progress.difference;
  const ready =
    project.status === 'COMPLETED' &&
    (project.progress.can_close || project.progress.can_close_with_adjustment);
  const needsAdjustment = ready && difference !== 0;
  const mutation = useMutation({
    retry: false,
    networkMode: 'always',
    mutationFn: () =>
      updateProject(project, {
        status: 'PAID',
        work_completed_confirmation: true,
        billing_revision: project.billing_revision,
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
  const complete = useMutation({
    retry: false,
    networkMode: 'always',
    mutationFn: () => updateProject(project, { status: 'COMPLETED' }),
    onSuccess: () => {
      refreshProjects(cache);
      onReview();
    },
  });
  const busy = mutation.isPending || complete.isPending || refreshing;
  const error = mutation.error ?? complete.error;
  const canSubmit = !refreshError && ready && (!needsAdjustment || (confirmed && !!reason.trim()));
  const path = '/folios/detalle/' + project.id;
  const issued = project.invoices.filter((i) => i.sii_number != null && i.status !== 'CANCELLED');

  return (
    <Dialog
      label={needsAdjustment ? 'Cerrar folio con ajuste' : 'Cerrar folio'}
      className="dialog-panel max-w-lg"
      onDismiss={() => !busy && onClose()}
    >
      <form
        className="space-y-3 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit && !busy && !isVersionConflict(error)) mutation.mutate();
        }}
      >
        <h2 className="section-title">
          {!ready
            ? 'Pendientes para cerrar'
            : needsAdjustment
              ? 'Confirmar cierre con ajuste'
              : 'Confirmar cierre del folio'}
        </h2>
        <p className="text-sm text-muted">
          Folio {project.commercial_sheet} · {project.title}
        </p>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded bg-surface p-2">
            <dt className="text-muted">
              {project.commercial?.discount ? 'Precio acordado con IVA' : 'Presupuesto con IVA'}
            </dt>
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
            <dt className="text-muted">Diferencia precio vigente − cobrado</dt>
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
        {!ready && (
          <ul className="space-y-2 text-sm">
            {project.status === 'PENDING' && (
              <li>
                Trabajo pendiente.{' '}
                <button
                  type="button"
                  className="text-link"
                  disabled={busy}
                  onClick={() => complete.mutate()}
                >
                  Marcar como completado
                </button>
              </li>
            )}
            {project.status === 'CANCELLED' && (
              <li>El trabajo figura como no realizado. Revisa su estado antes del cierre.</li>
            )}
            {project.status === 'PAID' && <li>El folio ya está cerrado.</li>}
            {project.requires_order && !project.orders.length && (
              <li>
                <Link className="text-link" to={path} state={{ addOrder: true }} onClick={onClose}>
                  Registrar OC obligatoria
                </Link>
              </li>
            )}
            {!issued.length && (
              <li>
                <Link className="text-link" to={path} state={{ installment: 1 }} onClick={onClose}>
                  Registrar factura con número SII
                </Link>
              </li>
            )}
            {issued.map((i) => (
              <li key={i.id}>
                {i.status !== 'PAID' && (
                  <Link
                    className="text-link mr-2"
                    to={path}
                    state={{ pay: true, invoiceId: i.id }}
                    onClick={onClose}
                  >
                    Registrar pago N.º {i.sii_number}
                  </Link>
                )}
                {!/\.pdf$/i.test(i.pdf_path ?? '') && (
                  <Link
                    className="text-link"
                    to={path}
                    state={{ attachInvoice: true, invoiceId: i.id }}
                    onClick={onClose}
                  >
                    Adjuntar PDF N.º {i.sii_number}
                  </Link>
                )}
                {project.requires_order &&
                  !project.orders.some((o) => o.number === i.purchase_order_number) && (
                    <Link
                      className="text-link"
                      to={path}
                      state={{ invoiceId: i.id }}
                      onClick={onClose}
                    >
                      Vincular OC N.º {i.sii_number}
                    </Link>
                  )}
              </li>
            ))}
            {project.commercial?.action && (
              <li>
                <Link className="text-link" to={path} state={{ billing: true }} onClick={onClose}>
                  Revisar acuerdo comercial y saldo vigente
                </Link>
              </li>
            )}
            {Math.abs(project.progress.gross - project.progress.invoiced) > 1000 && (
              <li>
                La diferencia de facturación supera $1.000.{' '}
                <Link className="text-link" to={path} state={{ billing: true }} onClick={onClose}>
                  Revisar facturas
                </Link>
              </li>
            )}
          </ul>
        )}
        {ready && !needsAdjustment && (
          <p>
            Al cerrar confirmas que el trabajo está terminado y el folio queda Cancelado (pagado).
          </p>
        )}
        {needsAdjustment && (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1 accent-primary"
              checked={confirmed}
              onChange={(event) => approve(event.target.checked ? revision : '')}
            />
            <span>
              Confirmo que el trabajo está terminado.
              {needsAdjustment &&
                ` Acepto expresamente el ajuste de ${money(difference)} y el saldo administrativo final de $0.`}
            </span>
          </label>
        )}
        {refreshing && <Loading label="Consultando importes vigentes…" />}
        {!!(refreshError || error) && (
          <ErrorMessage message={getApiErrorMessage(refreshError || error)} />
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>
            {ready ? 'Ahora no' : 'Volver'}
          </button>
          {!!refreshError || isVersionConflict(error) ? (
            <button
              className="btn"
              type="button"
              onClick={() => {
                mutation.reset();
                complete.reset();
                approve('');
                onReview();
              }}
            >
              Recargar y revisar
            </button>
          ) : (
            ready && (
              <button className="btn" disabled={!canSubmit || busy}>
                {mutation.isPending ? (
                  <Loading label="Cerrando folio…" />
                ) : needsAdjustment ? (
                  'Cerrar con ajuste'
                ) : (
                  'Cerrar folio'
                )}
              </button>
            )
          )}
        </div>
      </form>
    </Dialog>
  );
}
