import { useQuery } from '@tanstack/react-query';
import { projectQuery } from '../../api/projects';
import { correction, serverSummary } from '../finance/review';
import { getInvoice, createInvoice, updateInvoice } from '../../api/invoices';
import { useFormState } from '../../context/sessionDraft';
import type { InvoiceRecord, ProjectRef, Invoice } from '../../types/finance.types';
import { paymentModes } from '../../types/project.types';
import { civilDate, santiagoToday } from '../../utils/values';
import { money, dueDate } from '../dashboard/format';
import type { Events } from '../finance/actions';
import { AmountFields, ProjectPicker } from '../finance/Fields';
import {
  changedFields,
  creditDraft,
  creditError,
  creditInput,
  invoiceDraft,
  invoiceError,
  invoiceInput,
  type CreditDraft,
  type InvoiceDraft,
} from '../finance/forms';
import { RecordDialog } from '../finance/RecordDialog';
import { Field } from '../ui/Field';

function CreditFields({ value, change }: { value: CreditDraft; change: (v: CreditDraft) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field
        label="Número de nota de crédito"
        required
        inputMode="numeric"
        value={value.number}
        onChange={(e) => change({ ...value, number: e.target.value })}
      />
      <Field
        label="Fecha de nota de crédito"
        required
        type="date"
        value={value.date}
        onChange={(e) => change({ ...value, date: e.target.value })}
      />
      <div className="sm:col-span-2">
        <Field
          label="Motivo (opcional)"
          value={value.reason}
          onChange={(e) => change({ ...value, reason: e.target.value })}
        />
      </div>
    </div>
  );
}

export function InvoiceDialog({
  project,
  invoice,
  ...events
}: Events & { project: ProjectRef; invoice?: InvoiceRecord }) {
  const [original, setOriginal] = useFormState('original-invoice', invoice);
  const [initial, setInitial] = useFormState('initial-invoice', () =>
    invoiceDraft(project, original),
  );
  const [draft, set] = useFormState('invoice', initial);
  const folio = useQuery({ ...projectQuery(draft.project.id), staleTime: 15000 });
  const occupied = (n: number) =>
    folio.data?.invoices.some(
      (i) => i.id !== original?.id && i.status !== 'CANCELLED' && i.installment_number === n,
    );
  const cancelled = draft.status === 'CANCELLED';
  const mode = folio.data?.payment_modality ?? draft.project.payment_modality;
  const single = mode === 'SINGLE_PAYMENT';
  const paymentChanged = !original && draft.status === 'PAID';
  function change(patch: Partial<InvoiceDraft>) {
    set((old) => ({ ...old, ...patch }));
  }
  const input = invoiceInput(draft);
  const patch = changedFields(invoiceInput(initial), input);
  async function save() {
    if (!original) return createInvoice(input);
    return Object.keys(patch).length ? updateInvoice(original, patch) : original;
  }
  async function reload() {
    const current = await getInvoice(original!.id);
    const updated = invoiceDraft(project, current);
    const local = changedFields(initial, draft);
    if (local.credit) {
      local.credit = { ...updated.credit, ...changedFields(initial.credit, draft.credit) };
    }
    return {
      text: serverSummary(current),
      apply:
        current.status !== original!.status
          ? undefined
          : () => {
              setOriginal(current);
              setInitial(updated);
              set({ ...updated, ...local });
            },
    };
  }
  return (
    <RecordDialog
      {...events}
      title={original ? 'Editar factura' : 'Registrar factura'}
      submitLabel={original ? 'Guardar cambios' : 'Guardar factura'}
      success={
        draft.project.id === project.id
          ? 'Factura guardada.'
          : 'Factura guardada en el folio #' + draft.project.sheet + '.'
      }
      dirty={JSON.stringify(draft) !== JSON.stringify(initial)}
      reload={original ? reload : undefined}
      validate={() => {
        const error = invoiceError(
          { ...draft, project: { ...draft.project, payment_modality: mode } },
          original,
        );
        if (error || cancelled) return error;
        if (!folio.data || folio.error || folio.isFetching)
          return 'Espera a que se comprueben las cuotas del folio.';
        if (occupied(draft.installment_number))
          return 'Esta cuota ya tiene una factura activa o un borrador. Selecciona otra cuota.';
      }}
      save={save}
      confirm={
        original && Object.keys(patch).length
          ? correction(original, patch)
          : paymentChanged
            ? '¿Confirmas el pago total de ' +
              money(Number(draft.total_amount)) +
              ' el ' +
              dueDate(draft.paid_at) +
              '?'
            : undefined
      }
      attachment={{ folder: 'invoices', path: original?.pdf_path }}
    >
      <div className="space-y-2">
        <div className="toolbar">
          <h3 className="section-title">Proyecto · {paymentModes[mode]}</h3>
          <span className="text-xs text-muted">
            Registro administrativo de facturas emitidas externamente.
          </span>
        </div>
        <ProjectPicker
          label="Proyecto de la factura"
          value={draft.project}
          disabled={cancelled}
          select={(p) =>
            change({
              project: p,
              installment_number:
                p.payment_modality === 'SINGLE_PAYMENT' ? 1 : draft.installment_number,
            })
          }
        />
        {draft.project.id !== project.id && (
          <p className="notice">
            La factura quedará asociada al folio #{draft.project.sheet}. Sus importes se reflejarán
            en ese proyecto.
          </p>
        )}
      </div>
      {cancelled && (
        <p className="notice">
          Factura anulada. El proyecto, los montos y el estado están bloqueados.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field
          required={!!original?.sii_number}
          label={original?.sii_number ? 'Número SII' : 'Número SII (opcional)'}
          inputMode="numeric"
          value={draft.sii_number}
          onChange={(e) =>
            change({
              sii_number: e.target.value,
              ...(!original && !e.target.value ? { status: 'PENDING' } : {}),
            })
          }
        />
        <Field
          label="Orden de compra (opcional)"
          maxLength={50}
          value={draft.purchase_order_number}
          onChange={(e) => change({ purchase_order_number: e.target.value })}
        />
        <label className="font-medium">
          Cuota
          <select
            className="field mt-1.5"
            disabled={single && draft.installment_number === 1}
            value={draft.installment_number}
            onChange={(e) => change({ installment_number: Number(e.target.value) })}
          >
            {(single ? [1] : [1, 2, 3]).map((n) => (
              <option key={n} value={n} disabled={!cancelled && occupied(n)}>
                {n}
                {!cancelled && occupied(n) ? ' · Reservada' : ''}
              </option>
            ))}
          </select>
        </label>
        <Field
          label="Fecha de emisión"
          type="date"
          required
          value={draft.issue_date}
          onChange={(e) => change({ issue_date: e.target.value })}
        />
        <div>
          <Field
            label="Vencimiento"
            type="date"
            value={draft.due_date}
            onChange={(e) => change({ due_date: e.target.value })}
          />
          {!original && !draft.due_date && (
            <p className="mt-1 text-xs text-muted">
              Si lo dejas vacío, vence a 30 días de la emisión.
            </p>
          )}
        </div>
        {!original && (
          <label className="font-medium">
            Estado de pago
            <select
              className="field mt-1.5"
              disabled={!draft.sii_number}
              value={draft.status}
              onChange={(e) => change({ status: e.target.value === 'PAID' ? 'PAID' : 'PENDING' })}
            >
              <option value="PENDING">{draft.sii_number ? 'Pendiente de pago' : 'Borrador'}</option>
              <option value="PAID">Pagada</option>
            </select>
          </label>
        )}
        {draft.status === 'PAID' && (
          <Field
            label="Fecha de pago"
            required
            type="date"
            value={draft.paid_at}
            onChange={(e) => change({ paid_at: e.target.value })}
          />
        )}
      </div>
      {single && (
        <p className="text-xs text-muted">Los proyectos de pago único admiten solo la cuota 1.</p>
      )}
      {!original?.sii_number && (
        <p className="notice">
          Sin número SII, el borrador reserva la cuota y queda fuera de los indicadores. Al
          registrar el número SII se incorporará con sus fechas comerciales. Este registro no emite
          documentos ante el SII.
        </p>
      )}
      {!cancelled && occupied(draft.installment_number) && (
        <p className="notice">
          Cuota reservada. Edita la factura activa o selecciona otra cuota disponible.
        </p>
      )}
      {folio.error && (
        <button type="button" className="text-link" onClick={() => void folio.refetch()}>
          Reintentar consulta de cuotas
        </button>
      )}
      <AmountFields value={draft} change={change} disabled={cancelled} />
      {cancelled && <CreditFields value={draft.credit} change={(credit) => change({ credit })} />}
    </RecordDialog>
  );
}

type ActionProps = Events & { invoice: InvoiceRecord };
type PaymentProps = Events & {
  invoice: Pick<
    Invoice,
    | 'id'
    | 'version'
    | 'total_amount'
    | 'net_amount'
    | 'iva_amount'
    | 'issue_date'
    | 'due_date'
    | 'installment_number'
    | 'sii_number'
  > & {
    project: Pick<ProjectRef, 'sheet'>;
  };
};

export function PaymentDialog({ invoice: opened, ...events }: PaymentProps) {
  const [invoice, setInvoice] = useFormState('payment-original', opened);
  const [date, setDate] = useFormState('payment-date', santiagoToday);
  return (
    <RecordDialog
      {...events}
      compact
      title="Registrar pago"
      submitLabel="Confirmar pago"
      success="Pago registrado."
      dirty={date !== santiagoToday()}
      validate={() =>
        !invoice.sii_number
          ? 'Un borrador no admite pagos.'
          : civilDate(date)
            ? undefined
            : 'Selecciona la fecha de pago.'
      }
      confirm={correction({ ...invoice, status: 'PENDING' }, { status: 'PAID', paid_at: date })}
      reload={async () => {
        const latest = await getInvoice(invoice.id);
        return {
          text: serverSummary(latest),
          apply:
            latest.status === 'PENDING' && !latest.is_draft ? () => setInvoice(latest) : undefined,
        };
      }}
      save={() => updateInvoice(invoice, { status: 'PAID', paid_at: date })}
    >
      <p>
        Cuota {invoice.installment_number} ·{' '}
        {invoice.sii_number ? 'Factura N.º ' + invoice.sii_number : 'Sin número SII'} · Folio #
        {invoice.project.sheet}
      </p>
      <div className="toolbar rounded bg-sidebar p-3">
        <span>Pago total</span>
        <strong className="font-mono text-lg text-primary">{money(invoice.total_amount)}</strong>
      </div>
      <Field
        label="Fecha de pago"
        type="date"
        required
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
      <p className="text-xs text-muted">
        Al confirmar se registrará el pago completo de esta factura.
      </p>
    </RecordDialog>
  );
}

export function CreditDialog({ invoice: opened, ...events }: ActionProps) {
  const [invoice, setInvoice] = useFormState('credit-original', opened);
  const [note, setNote] = useFormState('credit-note', () => creditDraft(invoice));
  return (
    <RecordDialog
      {...events}
      compact
      danger
      title="Anular con nota de crédito"
      submitLabel="Confirmar anulación"
      success="Factura anulada con nota de crédito."
      dirty={!!note.number || !!note.reason || note.date !== santiagoToday()}
      validate={() => creditError(note, invoice.issue_date)}
      confirm={correction(invoice, { status: 'CANCELLED', ...creditInput(note) })}
      reload={async () => {
        const latest = await getInvoice(invoice.id);
        return {
          text: serverSummary(latest),
          apply:
            latest.status !== 'CANCELLED' && !latest.is_draft
              ? () => setInvoice(latest)
              : undefined,
        };
      }}
      save={() => updateInvoice(invoice, { status: 'CANCELLED', ...creditInput(note) })}
    >
      <p>
        Folio #{invoice.project.sheet} · Cuota {invoice.installment_number} ·{' '}
        {invoice.sii_number ? 'Factura N.º ' + invoice.sii_number : 'Sin número SII'}
      </p>
      <p className="notice">
        Se anulará la factura completa de <strong>{money(invoice.total_amount)}</strong>. La
        anulación es irreversible y modifica los saldos del proyecto. La nota de crédito no registra
        una devolución de dinero.
      </p>
      <CreditFields value={note} change={setNote} />
    </RecordDialog>
  );
}
