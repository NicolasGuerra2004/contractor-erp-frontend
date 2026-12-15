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
import { Field } from '../ui/Field';
import type { ProjectDraft } from './budget';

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
  onCreateClient,
}: Props & { editing: boolean; onCreateClient: () => void }) {
  const [choosing, setChoosing] = useState(!draft.client);
  return (
    <>
      <section className="space-y-3">
        <div className="toolbar">
          <h2 className="section-title">
            <Building2 size={17} className="text-primary" />
            Cliente mandante
          </h2>
          {!locked && (
            <div className="flex flex-wrap gap-2">
              {draft.client && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setChoosing(!choosing)}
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
        {locked && (
          <p className="notice">
            El cliente y la modalidad de pago están bloqueados porque hay facturas activas.
          </p>
        )}
        {choosing && !locked && (
          <ClientList
            onSelect={(client) => {
              change({ client });
              setChoosing(false);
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
            inputMode="numeric"
            disabled={editing}
            value={draft.sheet}
            onChange={(e) => change({ sheet: e.target.value })}
          />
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
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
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
            label="Responsable (opcional)"
            value={draft.assignee}
            onChange={(e) => change({ assignee: e.target.value })}
          />
        </div>
      </section>
    </>
  );
}

export function PaymentSection({ draft, change, locked }: Props) {
  return (
    <fieldset className="min-w-0 space-y-3" disabled={locked}>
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
              value={id}
              className="accent-primary"
              checked={draft.payment_modality === id}
              onChange={() => change({ payment_modality: id as PaymentMode })}
            />
            {name}
          </label>
        ))}
      </div>
      <p className="text-xs text-muted">
        La modalidad queda registrada en el folio. Guardar el proyecto no genera facturas ni
        programa cuotas.
      </p>
      <div className="toolbar rounded bg-sidebar p-3">
        <span>Neto presupuestado</span>
        <strong className="font-mono text-base">{money(Number(draft.total_net))}</strong>
      </div>
    </fieldset>
  );
}

export function ProjectReview({ draft }: { draft: ProjectDraft }) {
  return (
    <section className="card space-y-3 bg-surface">
      <h2 className="section-title">
        <CalendarDays size={16} className="text-primary" />
        Revisión del folio #{draft.sheet}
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
          ['Partidas', draft.details.length],
          ['Lugar', draft.work_place || '—'],
          ['Responsable', draft.assignee || '—'],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="eyebrow">{label}</dt>
            <dd className="wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="toolbar border-t border-line pt-3 font-semibold text-primary">
        <span className="inline-flex items-center gap-1">
          <Wallet size={16} />
          Total neto
        </span>
        <span className="font-mono text-base">{money(Number(draft.total_net))}</span>
      </div>
    </section>
  );
}
