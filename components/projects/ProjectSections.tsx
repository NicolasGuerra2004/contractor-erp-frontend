import { useQuery } from '@tanstack/react-query';
import { erpApi } from '../../api/erpApi';
import { Building2, CalendarDays, CreditCard, Search, UserPlus, Wallet } from 'lucide-react';
import { useState } from 'react';
import {
  paymentModes,
  projectStatuses,
  type PaymentMode,
  type ProjectStatus,
} from '../../types/project.types';
import { ClientList } from '../clients/ClientList';
import { formatRut } from '../clients/rut';
import { dueDate, money } from '../dashboard/format';
import { hasPendingEntry } from '../ui/entryForm';
import { Field } from '../ui/Field';
import { Pesos } from '../ui/Pesos';
import {
  paymentRows,
  paymentLabel,
  editPayment,
  paymentIssue,
  withVat,
  type ProjectDraft,
} from './budget';

interface Props {
  draft: ProjectDraft;
  change: (patch: Partial<ProjectDraft>) => void;
  locked: boolean;
}

export function ProjectGeneral({
  draft,
  change,
  locked,
  editing,
  isAdditional = false,
  onCreateClient,
}: Props & { editing: boolean; isAdditional?: boolean; onCreateClient: () => void }) {
  const contacts = useQuery({
    queryKey: ['projects', 'contacts', draft.client?.id],
    enabled: !!draft.client,
    queryFn: async ({ signal }) =>
      (
        await erpApi.get<{ assignee: string; assignee_email: string | null }[]>(
          '/projects/contacts/' + draft.client?.id,
          { signal },
        )
      ).data,
  });
  const [changingClient, setChangingClient] = useState<string>();
  const choosing = !draft.client || changingClient === draft.client.id;
  return (
    <>
      <section className="space-y-3">
        <div className="toolbar">
          <h2 className="section-title">
            <Building2 size={17} className="text-primary" />
            Cliente mandante
          </h2>
          {!locked && !isAdditional && (
            <div className="flex flex-wrap gap-2">
              {draft.client && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setChangingClient(choosing ? undefined : draft.client?.id)}
                >
                  <Search size={14} />
                  {choosing ? 'Cerrar búsqueda' : 'Cambiar cliente'}
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={onCreateClient}>
                <UserPlus size={15} />
                Nuevo cliente
              </button>
            </div>
          )}
        </div>
        {draft.client && (
          <div className="toolbar rounded border border-line bg-sidebar p-3 wrap-anywhere">
            <div>
              <strong className="text-primary">{draft.client.name}</strong>
              <p className="font-mono text-xs">{formatRut(draft.client.rut)}</p>
            </div>
            <div className="text-xs text-muted">
              <p>{draft.client.email}</p>
              <p>{draft.client.phone}</p>
            </div>
          </div>
        )}
        <label className="block">
          ¿Se requiere orden de compra para facturar?
          <select
            className="field mt-1.5"
            value={
              draft.requires_order == null && editing ? '' : draft.requires_order ? 'yes' : 'no'
            }
            onChange={(e) => change({ requires_order: e.target.value === 'yes' })}
          >
            {editing && draft.requires_order == null && (
              <option value="" disabled>
                Sin definir · folio histórico
              </option>
            )}
            <option value="yes">Sí</option>
            <option value="no">No</option>
          </select>
        </label>
        {draft.requires_order && (
          <p className="notice">
            Puedes guardar el folio sin OC. Antes de guardar una factura con número SII, registra la
            OC con su PDF y selecciónala en la factura. Puedes usarla en varias facturas.
          </p>
        )}
        {locked && (
          <p className="notice">
            El cliente y la modalidad de pago están bloqueados porque hay facturas activas.
          </p>
        )}
        {choosing && !locked && !isAdditional && (
          <ClientList
            onSelect={(client) => {
              change({ client });
              setChangingClient(undefined);
            }}
          />
        )}
      </section>
      <section className="space-y-3 border-t border-line/60 pt-3">
        <h2 className="section-title">Datos de la obra</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field
            label="N.º de folio"
            required
            kind="identifier"
            disabled={editing || isAdditional}
            value={draft.sheet}
            onValue={(sheet) => change({ sheet })}
          />
          {!!draft.additional_number && (
            <Field label="Número adicional" disabled value={draft.additional_number} />
          )}
          <Field
            label="Fecha comercial"
            type="date"
            required
            value={draft.date}
            onChange={(e) => change({ date: e.target.value })}
          />
          <label className="font-medium">
            Estado
            <select
              className="field mt-1.5"
              value={draft.status}
              onChange={(e) => change({ status: e.target.value as ProjectStatus })}
            >
              {Object.entries(projectStatuses).map(([id, name]) => (
                <option key={id} value={id} disabled={id === 'PAID'}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {editing && draft.status !== 'PAID' && (
            <p className="text-caption text-muted sm:col-span-2 lg:col-span-3">
              Para cerrar el folio como pagado, usa el selector de estado del tablero, la tabla o la
              ficha.
            </p>
          )}
          <div className="sm:col-span-2 lg:col-span-3">
            <Field
              label="Título del proyecto"
              required
              value={draft.title}
              onChange={(e) => change({ title: e.target.value })}
            />
          </div>
          <div className="lg:col-span-2">
            <Field
              label="Lugar de trabajo (opcional)"
              value={draft.work_place}
              onChange={(e) => change({ work_place: e.target.value })}
            />
          </div>
          <Field
            label="Presupuesto realizado por"
            maxLength={200}
            value={draft.prepared_by}
            onChange={(e) => change({ prepared_by: e.target.value })}
          />
          {!!contacts.data?.length && (
            <label>
              Responsables anteriores
              <select
                className="field mt-1.5"
                value=""
                onChange={(e) => {
                  const person = contacts.data[Number(e.target.value)];
                  if (person)
                    change({
                      assignee: person.assignee,
                      assignee_email: person.assignee_email ?? '',
                    });
                }}
              >
                <option value="" disabled>
                  Elegir o ingresar uno nuevo
                </option>
                {contacts.data.map((p, i) => (
                  <option value={i} key={i}>
                    {p.assignee} · {p.assignee_email || 'Sin correo'}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Field
            label="Correo del responsable"
            type="email"
            maxLength={254}
            value={draft.assignee_email}
            onChange={(e) => change({ assignee_email: e.target.value })}
          />
          <Field
            label="Responsable del cliente (opcional)"
            value={draft.assignee}
            onChange={(e) => change({ assignee: e.target.value })}
          />
        </div>
      </section>
    </>
  );
}

export function PaymentSection({
  draft,
  change,
  locked,
  historicalThird,
}: Props & { historicalThird: boolean }) {
  const rows = paymentRows(draft);
  const gross = withVat(Number(draft.total_net));
  const mode = draft.payment_modality;
  const percentage = draft.advanceRate !== undefined;
  const issue = paymentIssue(draft);
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="section-title">
        <CreditCard size={18} className="text-primary" />
        Modalidad de pago
      </legend>
      {locked && (
        <p className="notice">Hay facturas activas. No se puede modificar la modalidad de pago.</p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        {Object.entries(paymentModes).map(([id, name]) => (
          <label
            key={id}
            className="card flex cursor-pointer items-center gap-2 p-4 font-semibold has-checked:border-primary has-checked:bg-sidebar has-disabled:cursor-not-allowed"
          >
            <input
              type="radio"
              name="payment"
              disabled={locked}
              value={id}
              className="accent-primary"
              checked={draft.payment_modality === id}
              onChange={(event) =>
                !hasPendingEntry(event.currentTarget.form) &&
                change({
                  payment_modality: id as PaymentMode,
                  payment_plan: undefined,
                  adjustSecond: false,
                  advanceRate: id === 'DOWN_PAYMENT' ? '50' : undefined,
                })
              }
            />
            {name}
          </label>
        ))}
      </div>
      <div className="toolbar rounded bg-sidebar p-3">
        <strong>Presupuesto con IVA</strong>
        <strong className="font-mono text-base text-primary">{money(gross)}</strong>
      </div>
      {draft.payment_plan === null ? (
        <div className="toolbar">
          <p>
            Folio histórico sin plan de pagos.
            {historicalThird && ' Se conserva la tercera cuota ya registrada.'}
          </p>
          {!historicalThird && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() =>
                change({
                  payment_plan: undefined,
                  advanceRate: mode === 'DOWN_PAYMENT' ? '50' : undefined,
                })
              }
            >
              Definir plan
            </button>
          )}
        </div>
      ) : (
        <>
          {mode === 'DOWN_PAYMENT' && (
            <div className="flex flex-wrap items-end gap-3">
              <label className="block font-medium">
                Definir el anticipo por
                <select
                  className="field mt-1"
                  value={percentage ? 'rate' : 'amount'}
                  onChange={(e) =>
                    !hasPendingEntry(e.currentTarget.form) &&
                    change({
                      payment_plan: rows,
                      advanceRate:
                        e.target.value === 'rate'
                          ? String(
                              gross
                                ? Math.round((Number(rows[0].amount) * 10000) / gross) / 100
                                : 50,
                            )
                          : undefined,
                    })
                  }
                >
                  <option value="rate">Porcentaje del total</option>
                  <option value="amount">Monto en pesos</option>
                </select>
              </label>
              {percentage && (
                <Field
                  label="Anticipo (%)"
                  kind="advance"
                  required
                  value={draft.advanceRate ?? ''}
                  onValue={(advanceRate) => change({ advanceRate })}
                />
              )}
            </div>
          )}
          {mode === 'INSTALLMENTS' && (
            <div className="toolbar">
              <p className="text-xs text-muted">
                Al editar una cuota se ajusta la última. Si editas la última se ajusta la segunda.
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  change({ payment_plan: paymentRows(draft, true), adjustSecond: false })
                }
              >
                Repartir por igual
              </button>
            </div>
          )}
          {rows.map((row, i) => {
            const label = paymentLabel(mode, i + 1);
            return (
              <div
                key={label}
                className="grid items-center gap-3 border-b border-line pb-3 sm:grid-cols-[1fr_1fr_1.3fr]"
              >
                <h3 className="font-semibold">{label}</h3>
                {mode === 'INSTALLMENTS' || (mode === 'DOWN_PAYMENT' && !i && !percentage) ? (
                  <label className="text-xs text-muted">
                    Monto ($)
                    <Pesos
                      kind="payment"
                      value={row.amount}
                      label={'Monto de ' + label}
                      change={(amount) => change(editPayment(draft, i, amount))}
                    />
                  </label>
                ) : (
                  <strong className="font-mono text-base">
                    {row.amount && Number.isFinite(Number(row.amount))
                      ? money(Number(row.amount))
                      : '—'}
                  </strong>
                )}
                <Field
                  type="date"
                  label="Fecha prevista (opcional)"
                  aria-label={'Fecha prevista de ' + label}
                  value={row.expected_date}
                  onChange={(e) =>
                    change({
                      payment_plan: rows.map((r, j) =>
                        j === i ? { ...r, expected_date: e.target.value } : r,
                      ),
                    })
                  }
                />
              </div>
            );
          })}
          {issue && (
            <p role="alert" className="text-error">
              {issue}
            </p>
          )}
        </>
      )}
      <p className="text-xs text-muted">
        El plan es una previsión. Guardar el folio no genera facturas ni registra cobros.
      </p>
    </fieldset>
  );
}

export function ProjectReview({ draft }: { draft: ProjectDraft }) {
  return (
    <section className="card space-y-3 bg-surface">
      <h2 className="section-title">
        <CalendarDays size={16} className="text-primary" />
        Revisión del folio{' '}
        {draft.additional_number ? `${draft.sheet}-${draft.additional_number}` : draft.sheet}
      </h2>
      <div className="wrap-anywhere">
        <strong>{draft.title}</strong>
        <p>{draft.client?.name}</p>
      </div>
      <dl className="grid grid-cols-2 gap-3">
        {[
          ['Fecha', dueDate(draft.date)],
          ['Estado', projectStatuses[draft.status]],
          ['Modalidad', paymentModes[draft.payment_modality]],
          ['Partidas', draft.details.filter((row) => !row.heading).length],
          ['Lugar', draft.work_place || '—'],
          ['Responsable', draft.assignee || '—'],
          ['Correo', draft.assignee_email || '—'],
          ['Presupuesto realizado por', draft.prepared_by || '—'],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="eyebrow">{label}</dt>
            <dd className="wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      {paymentRows(draft).map((row, i) => (
        <div key={i} className="toolbar text-xs">
          <span>
            {paymentLabel(draft.payment_modality, i + 1)} ·{' '}
            {row.expected_date ? dueDate(row.expected_date) : 'Sin fecha prevista'}
          </span>
          <strong className="font-mono">{money(Number(row.amount))}</strong>
        </div>
      ))}
      <div className="toolbar border-t border-line pt-3 font-semibold text-primary">
        <span className="inline-flex items-center gap-1">
          <Wallet size={16} />
          Total neto sin IVA
        </span>
        <span className="font-mono text-base">{money(Number(draft.total_net))}</span>
      </div>
      <div className="toolbar font-semibold text-primary">
        <span>Total con IVA</span>
        <span className="font-mono text-base">{money(withVat(Number(draft.total_net)))}</span>
      </div>
    </section>
  );
}
