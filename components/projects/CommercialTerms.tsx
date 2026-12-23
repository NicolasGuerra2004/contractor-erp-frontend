import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { decide, history, type Action, type Agreement } from '../../api/operations';
import { getApiErrorMessage, isVersionConflict } from '../../api/erpApi';
import { documentError } from '../../api/files';
import type { ProjectRecord } from '../../types/project.types';
import { money } from '../dashboard/format';
import { DownloadButton } from './Documents';
import { Field } from '../ui/Field';
import { hasPendingEntry, preventImplicitSubmit } from '../ui/entryForm';
import { useFormState } from '../../context/sessionDraft';

import { ErrorMessage } from '../ui/Feedback';

const labels = {
  COLLECT_LATER: 'Cobrar diferencia después',
  DISCOUNT: 'Aceptar rebaja',
  REVIEW: 'Dejar en revisión',
  REVERT: 'Revertir acuerdo',
};
const descriptions = {
  COLLECT_LATER: 'Mantiene el saldo pendiente y exige cobrarlo antes del cierre.',
  REVIEW: 'Conserva el precio y bloquea el cierre hasta resolver la revisión.',
  REVERT: 'Recupera el presupuesto original y conserva el historial.',
  DISCOUNT: 'El nuevo precio incluye IVA. La rebaja no registra pagos ni cambia las facturas.',
};
const agreements = { VERBAL: 'Verbal', WRITTEN: 'Escrito', OTHER: 'Otro' };
export function CommercialTerms({ project: p }: { project: ProjectRecord }) {
  const cache = useQueryClient();
  const terms = p.commercial!;
  const { invoiced, paid, missing } = p.progress;
  const [action, choose] = useFormState<Action | undefined>('decision', undefined);
  const [reason, setReason] = useFormState('decision-reason', '');
  const [total, setTotal] = useFormState('decision-total', '');
  const [agreement, setAgreement] = useFormState<Agreement | ''>('decision-type', '');
  const [file, setFile] = useFormState<File | undefined>('decision-file', undefined);
  const [approval, approve] = useState('');
  const [notice, notify] = useState('');
  const [expanded, expand] = useState(false);
  const revision = [p.id, p.version, p.billing_revision, terms.final_total, invoiced, paid].join(
    '/',
  );
  const [base, setBase] = useFormState('decision-version', revision);
  const discount = action === 'DISCOUNT';
  const next = discount
    ? Number(total)
    : action === 'REVERT'
      ? terms.original_total
      : terms.final_total;
  const valid =
    !discount || (next > 0 && next < terms.original_total && next >= invoiced && !!agreement);
  const open = p.status === 'COMPLETED' || p.status === 'PENDING';
  const rows = useQuery({
    queryKey: ['projects', 'commercial', p.id],
    queryFn: ({ signal }) => history(p.id, signal),
    enabled: expanded,
    retry: false,
  });
  const refresh = () => {
    for (const key of ['projects', 'reports', 'invoices', 'clients'])
      void cache.invalidateQueries({ queryKey: [key] });
  };
  function reset() {
    choose(undefined);
    setTotal('');
    setReason('');
    setFile(undefined);
    setAgreement('');
    approve('');
  }
  const save = useMutation({
    retry: false,
    networkMode: 'always',
    mutationFn: () =>
      decide(
        p.id,
        {
          expected_version: p.version,
          billing_revision: p.billing_revision!,
          reason: reason.trim(),
          action: action!,
          confirmed: true,
          ...(discount && agreement ? { final_total: next, agreement_type: agreement } : {}),
        },
        file,
      ),
    onSuccess: (saved) => {
      cache.setQueriesData<ProjectRecord>({ queryKey: ['projects', 'detail'] }, (current) =>
        current?.id === saved.id && current.version < saved.version ? saved : current,
      );
      reset();
      expand(true);
      notify(
        'Folio ' +
          saved.commercial_sheet +
          ' · Decisión guardada. Precio vigente ' +
          money(saved.progress.gross) +
          (file ? ' · PDF adjunto.' : '.'),
      );
      refresh();
    },
    onError: () => {
      approve('');
      refresh();
      expand(true);
    },
  });

  const conflict = base !== revision || isVersionConflict(save.error);
  const missingOrder =
    p.requires_order &&
    p.invoices.some(
      (i) =>
        i.sii_number &&
        i.status !== 'CANCELLED' &&
        !p.orders.some((o) => o.number === i.purchase_order_number),
    );
  const canClose =
    p.status === 'COMPLETED' &&
    next === invoiced &&
    invoiced === paid &&
    p.progress.settled &&
    !missing &&
    !missingOrder;
  return (
    <section className="card space-y-3 [overflow-wrap:anywhere]" id="acuerdo">
      <div className="toolbar">
        <h2 className="section-title">Acuerdo comercial</h2>
        <button
          type="button"
          className="text-link"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          Historial de acuerdos
        </button>
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        {(
          [
            ['Presupuesto original', terms.original_total],
            ['Rebaja comercial', terms.discount],
            ['Precio vigente con IVA', terms.final_total],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="text-lg font-bold">{money(value)}</dd>
          </div>
        ))}
      </dl>
      {terms.action && (
        <p className="notice">
          {terms.action === 'REVIEW'
            ? 'Diferencia en revisión'
            : terms.action === 'DISCOUNT'
              ? 'Rebaja aceptada'
              : 'Cobro diferido'}{' '}
          · {descriptions[terms.action]}
        </p>
      )}
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      {open && !action && (
        <div className="flex flex-wrap gap-2">
          {(Object.keys(labels) as Action[])
            .filter((a) =>
              a === 'REVERT'
                ? terms.action
                : a === 'DISCOUNT'
                  ? invoiced < terms.original_total
                  : a === 'COLLECT_LATER'
                    ? invoiced < terms.final_total
                    : invoiced !== terms.final_total,
            )
            .map((a) => (
              <button
                type="button"
                className="btn btn-secondary"
                key={a}
                disabled={save.isPending}
                onClick={() => {
                  choose(a);
                  setBase(revision);
                  notify('');
                  save.reset();
                }}
              >
                {labels[a]}
              </button>
            ))}
        </div>
      )}
      {action && (
        <form
          noValidate
          onKeyDown={preventImplicitSubmit}
          onChangeCapture={() => approve('')}
          onSubmit={(e) => {
            e.preventDefault();
            if (
              !save.isPending &&
              valid &&
              action &&
              approval === revision &&
              !conflict &&
              reason.trim() &&
              !hasPendingEntry(e.currentTarget) &&
              (!file || !documentError(file))
            )
              save.mutate();
          }}
        >
          <fieldset className="space-y-3 border-t border-line pt-3" disabled={save.isPending}>
            <h3 className="font-bold">{labels[action]}</h3>
            <p className="text-sm">{descriptions[action]}</p>
            {discount && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label="Nuevo precio final con IVA"
                    kind="payment"
                    required
                    value={total}
                    onValue={setTotal}
                  />
                  <label>
                    Tipo de acuerdo
                    <select
                      className="field"
                      required
                      value={agreement}
                      onChange={(e) => setAgreement(e.target.value as Agreement)}
                    >
                      <option value="">Seleccionar acuerdo</option>
                      {Object.entries(agreements).map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {total && (next < invoiced || next <= 0 || next >= terms.original_total) ? (
                  <p role="alert" className="text-error">
                    El precio debe ser positivo, inferior al presupuesto y al menos igual a lo
                    facturado ({money(invoiced)}). Corrige las facturas si corresponde.
                  </p>
                ) : (
                  total && (
                    <p className="notice" role="status">
                      De {money(terms.final_total)} a {money(next)} · Rebaja total{' '}
                      {money(terms.original_total - next)} · Por facturar {money(next - invoiced)} ·
                      Por cobrar {money(invoiced - paid)}.{' '}
                      {canClose
                        ? 'Podrás solicitar el cierre tras verificar los respaldos.'
                        : 'Quedan requisitos para el cierre. Revisa la facturación y los respaldos.'}
                    </p>
                  )
                )}
              </>
            )}
            <label className="block">
              Justificación
              <textarea
                required
                className="field"
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <label className="block">
              Respaldo PDF opcional · hasta 10 MiB
              <input
                type="file"
                className="field"
                accept="application/pdf"
                onChange={(e) => setFile(e.target.files?.[0])}
              />
            </label>
            {file && (
              <p>
                {file.name} {documentError(file)}
              </p>
            )}
            {conflict ? (
              <div role="alert" className="notice">
                El folio o las facturas cambiaron. Precio actual {money(terms.final_total)},
                facturado {money(invoiced)}, cobrado {money(paid)}. Conservamos tu propuesta.{' '}
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    approve('');
                    setBase(revision);
                    save.reset();
                  }}
                >
                  Revisé los importes actuales
                </button>
              </div>
            ) : (
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  disabled={!valid || !reason.trim()}
                  checked={approval === revision}
                  onChange={(e) => approve(e.target.checked ? revision : '')}
                />
                Confirmo la decisión y el precio final de {money(next)} con IVA.
              </label>
            )}
            {save.error && !conflict && (
              <ErrorMessage
                message={
                  getApiErrorMessage(save.error) + ' Revisa el historial antes de reintentar.'
                }
              />
            )}
            <div className="flex flex-wrap gap-2">
              <button
                className="btn"
                disabled={
                  save.isPending ||
                  conflict ||
                  !valid ||
                  !reason.trim() ||
                  approval !== revision ||
                  !!(file && documentError(file))
                }
              >
                {save.isPending ? 'Guardando…' : 'Guardar decisión'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={reset}>
                Cancelar edición
              </button>
            </div>
          </fieldset>
        </form>
      )}
      {expanded && (
        <div className="space-y-2">
          {rows.isFetching && <p>Consultando historial…</p>}
          {rows.error && <ErrorMessage message={getApiErrorMessage(rows.error)} />}
          {rows.data?.length === 0 && <p>Sin decisiones registradas.</p>}
          {rows.data?.map((r) => (
            <article key={r.project_version} className="border-t border-line py-2 text-sm">
              <strong>
                {labels[r.action]} · {money(r.previous_total)} → {money(r.final_total)}
              </strong>{' '}
              {r.agreement_type && agreements[r.agreement_type]}
              <p>
                Rebaja {money(r.discount)} · {r.reason}
              </p>
              <p className="text-muted">
                {new Date(r.recorded_at).toLocaleString('es-CL', { timeZone: 'America/Santiago' })}{' '}
                · Usuario {r.actor_name || r.actor_id}
              </p>
              {r.pdf_path && <DownloadButton path={r.pdf_path} label="Descargar acuerdo" />}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
