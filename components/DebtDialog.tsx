import { useQuery } from '@tanstack/react-query';
import { debtsQuery } from '../api/debts';
import { changedFields } from './finance/forms';
import { serviceIcons } from './debts/serviceIcons';
import { createDebt, updateDebt, deleteDebt } from '../api/debts';
import { useFormState } from '../context/sessionDraft';
import { Pesos } from './ui/Pesos';
import { recurrences, type Recurrence, serviceNames, type Debt } from '../types/debt.types';
import { civilDate, santiagoToday } from '../utils/values';
import { PeriodSelector } from './dashboard/PeriodSelector';
import { money, periodLabel, dueDate } from './dashboard/format';
import {
  debtError,
  debtInput,
  debtPatch,
  draftFor,
  paymentFields,
  types,
  validPeriod,
  type DebtAction,
  type DebtDraft,
} from './debts/model';
import { RecordDialog } from './finance/RecordDialog';
import type { Events } from './finance/actions';
import { Field } from './ui/Field';

function Details({ debt }: { debt: Debt }) {
  return (
    <div className="toolbar rounded-lg bg-sidebar p-3 wrap-anywhere">
      <div>
        <p className="font-semibold">
          {serviceNames[debt.service_type]} · {periodLabel(debt.period)}
        </p>
        <p className="text-xs text-muted">
          {[debt.provider, debt.account_number].filter(Boolean).join(' · ') ||
            'Sin datos de suministro'}
        </p>
        <p className="mt-1 text-xs">Vencimiento {dueDate(debt.due_date)}</p>
      </div>
      <strong className="font-mono text-lg text-primary">{money(debt.amount)}</strong>
    </div>
  );
}

function useCurrentDebt(original?: Debt) {
  const { data } = useQuery({ ...debtsQuery(), enabled: false });
  return data?.find((row) => row.id === original?.id);
}
function debtSummary(debt: Debt) {
  return [
    serviceNames[debt.service_type],
    debt.provider,
    debt.account_number,
    debt.period,
    money(debt.amount),
    dueDate(debt.due_date),
    debt.is_paid ? 'Pagada' : 'Pendiente',
    debt.description,
  ]
    .filter(Boolean)
    .join(' · ');
}

function Payment({ debt: opened, ...events }: Events & { debt: Debt }) {
  const [debt, setDebt] = useFormState('payment-debt-original', opened);
  const current = useCurrentDebt(debt);
  const [paid, setPaid] = useFormState('debt-paid', true);
  const [date, setDate] = useFormState('debt-paid-date', () =>
    debt.is_paid && debt.paid_at ? debt.paid_at : santiagoToday(),
  );
  const title = debt.is_paid ? 'Corregir pago' : 'Registrar pago';
  const reverse = !paid;
  return (
    <RecordDialog
      {...events}
      compact
      remoteChange={!!current && current.updated_at !== debt.updated_at}
      reload={
        current
          ? async () => ({
              text: debtSummary(current),
              apply: current.is_paid === debt.is_paid ? () => setDebt(current) : undefined,
            })
          : undefined
      }
      title={title}
      submitLabel={
        reverse ? 'Volver a pendiente' : debt.is_paid ? 'Guardar corrección' : 'Confirmar pago'
      }
      success={
        reverse
          ? 'La cuenta volvió a quedar pendiente.'
          : debt.is_paid
            ? 'Pago corregido.'
            : 'Pago registrado.'
      }
      dirty={paid !== debt.is_paid || date !== debt.paid_at}
      confirm={
        reverse
          ? '¿Volver a pendiente y borrar la fecha de pago?'
          : debt.is_paid
            ? '¿Confirmas la corrección del pago?'
            : undefined
      }
      danger={reverse}
      validate={() =>
        paid && !!date && !civilDate(date) ? 'Indica la fecha efectiva de pago.' : undefined
      }
      save={() => updateDebt(debt, paymentFields(paid, date))}
      attachment={{ folder: 'debts', path: debt.receipt_path }}
    >
      <Details debt={debt} />
      {debt.is_paid && (
        <label className="flex items-center gap-2 font-medium">
          <input
            type="checkbox"
            className="accent-primary"
            checked={reverse}
            onChange={(e) => setPaid(!e.target.checked)}
          />
          Volver a marcar como pendiente
        </label>
      )}
      {paid ? (
        <>
          <Field
            label="Fecha efectiva de pago"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <p className="text-xs text-muted">
            Si omites la fecha, se usa el día de Santiago o se conserva la fecha ya registrada. El
            gasto seguirá correspondiendo a {periodLabel(debt.period).toLowerCase()}.
          </p>
        </>
      ) : (
        <p className="notice">
          Se eliminará la fecha de pago. El comprobante se conserva salvo que elijas reemplazarlo.
        </p>
      )}
    </RecordDialog>
  );
}

function Editor({ action, ...events }: Events & { action: DebtAction }) {
  const [original, setOriginal] = useFormState(
    'debt-original',
    action.kind === 'edit' ? action.debt : undefined,
  );
  const current = useCurrentDebt(original);
  const initial = draftFor(original ? { kind: 'edit', debt: original } : action);
  const [draft, setDraft] = useFormState<DebtDraft>('debt-form', initial);
  const change = (patch: Partial<DebtDraft>) => setDraft((prev) => ({ ...prev, ...patch }));
  const staleDate = original && !original.is_paid && !!original.paid_at;
  const changed = JSON.stringify(initial) !== JSON.stringify(draft);
  const confirmation =
    original?.is_paid && !draft.is_paid
      ? '¿Confirmas que el gasto vuelve a quedar pendiente? Se borrará la fecha de pago.'
      : original?.is_paid
        ? '¿Confirmas los cambios en esta cuenta pagada?'
        : draft.is_paid
          ? '¿Confirmas que se pagó el monto completo?'
          : undefined;
  return (
    <RecordDialog
      {...events}
      title={
        original
          ? 'Editar cuenta'
          : action.kind === 'copy'
            ? 'Registrar cuenta mensual'
            : 'Nueva cuenta'
      }
      submitLabel={original ? 'Guardar cambios' : 'Guardar cuenta'}
      success={
        (original ? 'Cuenta actualizada.' : 'Cuenta registrada.') +
        (validPeriod(draft.period)
          ? ' Período de ' + periodLabel(draft.period).toLowerCase() + '.'
          : '')
      }
      dirty={changed || !!staleDate}
      remoteChange={!!current && current.updated_at !== original?.updated_at}
      reload={
        current
          ? async () => ({
              text: debtSummary(current),
              apply: () => {
                setDraft({
                  ...draftFor({ kind: 'edit', debt: current }),
                  ...changedFields(initial, draft),
                });
                setOriginal(current);
              },
            })
          : undefined
      }
      confirm={confirmation}
      validate={() => debtError(draft)}
      attachment={{ folder: 'debts', path: original?.receipt_path }}
      save={() => {
        const input = debtInput(draft);
        return original ? updateDebt(original, debtPatch(original, input)) : createDebt(input);
      }}
    >
      <fieldset className="space-y-1">
        <legend className="eyebrow">Tipo de cuenta</legend>
        <div className="flex gap-2">
          {(Object.keys(recurrences) as Recurrence[]).map((recurrence) => (
            <label
              key={recurrence}
              className="flex flex-1 cursor-pointer items-center gap-2 rounded border border-line p-2 font-semibold has-checked:border-primary has-checked:bg-soft"
            >
              <input
                type="radio"
                className="accent-primary"
                name="recurrence"
                checked={draft.recurrence === recurrence}
                onChange={() =>
                  change({
                    recurrence,
                    service_type: draft.service_type || (recurrence === 'ONE_TIME' ? 'OTRO' : ''),
                  })
                }
              />
              {recurrences[recurrence]}
            </label>
          ))}
        </div>
        <p className="text-xs text-muted">
          {draft.recurrence === 'MONTHLY'
            ? 'Recibirás un aviso para ingresar el monto y el vencimiento del próximo mes.'
            : 'Se recordará el vencimiento solo mientras esta cuenta siga impaga.'}
        </p>
      </fieldset>
      {action.kind === 'copy' && (
        <p className="rounded bg-soft p-2 text-xs text-primary">
          Referencia de {periodLabel(action.debt.period).toLowerCase()}. Completa el nuevo período,
          el monto y el vencimiento.
        </p>
      )}
      {staleDate && (
        <p className="notice">
          Este registro figura pendiente con una fecha de pago anterior. Si lo guardas como
          pendiente se limpiará esa fecha.
        </p>
      )}
      <fieldset>
        <legend className="eyebrow mb-2">Tipo de servicio</legend>
        <div className="grid grid-cols-4 gap-1 md:grid-cols-8">
          {types.map((type) => {
            const Icon = serviceIcons[type];
            return (
              <label
                key={type}
                className="grid cursor-pointer justify-items-center gap-1 rounded-md border border-line bg-surface px-1 py-2 text-xs font-semibold text-muted wrap-anywhere has-checked:border-primary has-checked:bg-soft has-checked:text-primary focus-within:outline-2 focus-within:outline-primary"
              >
                <input
                  type="radio"
                  className="sr-only"
                  required
                  name="service"
                  checked={draft.service_type === type}
                  value={type}
                  onChange={() => change({ service_type: type })}
                />
                <Icon size={18} aria-hidden />
                {serviceNames[type]}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <section className="card space-y-2">
          <h3 className="section-title">Proveedor y suministro</h3>
          <Field
            label="Empresa proveedora"
            maxLength={100}
            value={draft.provider}
            onChange={(e) => change({ provider: e.target.value })}
            placeholder="Opcional"
          />
          <Field
            label="N.º de cuenta o suministro"
            maxLength={50}
            value={draft.account_number}
            onChange={(e) => change({ account_number: e.target.value })}
            placeholder="Opcional, ej. 001234-5"
          />
          <label className="flex flex-col gap-1.5 font-medium">
            Descripción
            <textarea
              className="field py-2 font-normal"
              value={draft.description}
              onChange={(e) => change({ description: e.target.value })}
              placeholder="Observaciones opcionales"
            />
          </label>
        </section>
        <section className="card space-y-2">
          <h3 className="section-title">Monto y vencimiento</h3>
          <label className="block font-medium">
            Monto (CLP)
            <Pesos
              kind="positivePesos"
              label="Monto (CLP)"
              value={draft.amount}
              change={(amount) => change({ amount })}
            />
          </label>
          {draft.recurrence === 'MONTHLY' ? (
            <div className="space-y-1.5">
              <p className="font-medium">Período de la cuenta</p>
              <PeriodSelector
                label="Período de la cuenta"
                period={draft.period}
                onChange={(period) => change({ period })}
              />
            </div>
          ) : (
            <Field
              label="Período de la cuenta"
              required
              type="month"
              value={draft.period}
              onChange={(e) => change({ period: e.target.value })}
            />
          )}
          <Field
            label="Fecha de vencimiento"
            required
            type="date"
            value={draft.due_date}
            onChange={(e) => change({ due_date: e.target.value })}
          />
        </section>
      </div>
      <div className="toolbar rounded bg-sidebar p-3">
        <label className="flex items-center gap-2 font-semibold">
          <input
            type="checkbox"
            className="accent-primary"
            checked={draft.is_paid}
            onChange={(e) =>
              change({
                is_paid: e.target.checked,
                paid_at: e.target.checked ? draft.paid_at || santiagoToday() : draft.paid_at,
              })
            }
          />
          Esta cuenta ya está pagada
        </label>
        {draft.is_paid ? (
          <Field
            type="date"
            label="Fecha efectiva de pago"
            title="Si se omite, se usa el día de Santiago o se conserva el pago anterior."
            value={draft.paid_at}
            onChange={(e) => change({ paid_at: e.target.value })}
          />
        ) : (
          <span className="text-xs text-muted">Pendiente de pago</span>
        )}
      </div>
    </RecordDialog>
  );
}

export function DebtDialog({ action, ...events }: Events & { action: DebtAction }) {
  if (action.kind === 'pay') return <Payment debt={action.debt} {...events} />;
  if (action.kind === 'delete')
    return (
      <RecordDialog
        {...events}
        title="Eliminar cuenta"
        danger
        compact
        submitLabel="Eliminar definitivamente"
        success="Cuenta eliminada."
        dirty={false}
        save={() => deleteDebt(action.debt)}
      >
        <Details debt={action.debt} />
        <p className="notice">
          Se eliminará el registro{action.debt.is_paid ? ' pagado' : ''} de gastos y del historial
          del servicio. Esta acción es permanente.
          {action.debt.receipt_path &&
            ' El comprobante quedará almacenado en el servidor y dejará de estar vinculado al listado.'}
        </p>
      </RecordDialog>
    );
  return <Editor action={action} {...events} />;
}
