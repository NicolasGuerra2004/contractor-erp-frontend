import { paymentLabel } from '../projects/budget';
import { extractInvoice } from '../../utils/extract';
import { projectFolio } from '../../types/project.types';
import { isAmbiguousBaseReference, isExactInvoiceProjectMatch } from './project-selection';
import { compactRut, validRut } from '../clients/rut';
import { dueFrom } from '../finance/forms';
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
  invoiceNetAmounts,
  planAmounts,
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
  installment,
  ...events
}: Events & { project: ProjectRef | null; invoice?: InvoiceRecord; installment?: number }) {
  const [original, setOriginal] = useFormState('original-invoice', invoice);
  const [initial, setInitial] = useFormState('initial-invoice', () => ({
    ...invoiceDraft(project, original),
    installment_number: original?.installment_number ?? installment ?? 1,
  }));
  const [entered, set] = useFormState('invoice', initial);
  const [term, setTerm] = useFormState('invoice-days', original ? 'custom' : '30');
  const [imported, setImported] = useFormState<
    | {
        rut: string;
        customer: string;
        warnings: string[];
        sheet: string;
        net_amount: string;
        iva_amount: string;
        total_amount: string;
      }
    | undefined
  >('invoice-import', undefined);
  const [confirmed, setConfirmed] = useFormState('invoice-confirm', '');
  const [amountSource, setAmountSource] = useFormState<'plan' | 'manual' | 'fixed'>(
    'invoice-source',
    original ? 'fixed' : 'plan',
  );
  const projectId = entered.project?.id;
  const selected = useQuery({
    ...projectQuery(projectId ?? ''),
    enabled: !!projectId,
    staleTime: 15000,
  });
  const plan = selected.data?.payment_plan;
  const planned =
    plan?.[entered.installment_number - 1] ??
    (selected.data?.payment_modality === 'SINGLE_PAYMENT' && entered.installment_number === 1
      ? {
          amount: selected.data.total_net + Math.round((selected.data.total_net * 19) / 100),
          expected_date: null,
        }
      : undefined);
  const suggestedAmounts =
    planned && planned.amount <= 2147483647 ? planAmounts(planned.amount) : undefined;
  const draft =
    amountSource === 'plan' && suggestedAmounts ? { ...entered, ...suggestedAmounts } : entered;
  const sameSheet = !!draft.project && projectFolio(draft.project) === imported?.sheet;
  const suggestion = useQuery({
    ...projectQuery(imported?.sheet ?? ''),
    enabled: !sameSheet && !!imported?.sheet && /^\d+(?:-\d+)?$/.test(imported.sheet),
    staleTime: 15000,
  });
  const suggested = sameSheet ? selected.data : suggestion.data;
  const ambiguousBase =
    !!imported?.sheet && !!suggested && isAmbiguousBaseReference(imported.sheet, suggested);
  const match =
    imported &&
    suggested &&
    isExactInvoiceProjectMatch(imported.sheet, suggested) &&
    validRut(imported.rut) &&
    compactRut(suggested.client.rut) === compactRut(imported.rut)
      ? suggested
      : undefined;
  const folio = selected;
  const different =
    !!imported &&
    !!folio.data &&
    ((!!imported.rut && compactRut(imported.rut) !== compactRut(folio.data.client.rut)) ||
      (!!imported.customer &&
        imported.customer.toLocaleLowerCase('es').trim() !==
          folio.data.client.name.toLocaleLowerCase('es').trim()));
  const otherSheet =
    !!imported?.sheet && !!folio.data && projectFolio(folio.data) !== imported.sheet;
  const occupied = (n: number) =>
    folio.data?.invoices.some(
      (i) => i.id !== original?.id && i.status !== 'CANCELLED' && i.installment_number === n,
    );
  const cancelled = draft.status === 'CANCELLED';
  const mode = folio.data?.payment_modality ?? draft.project?.payment_modality;
  const single = mode === 'SINGLE_PAYMENT';
  const historicalThird = original?.project.id === projectId && original?.installment_number === 3;
  const options = single ? [1] : mode === 'DOWN_PAYMENT' && !historicalThird ? [1, 2] : [1, 2, 3];
  const paymentChanged = !original && draft.status === 'PAID';
  function change(patch: Partial<InvoiceDraft>) {
    if (patch.project) setConfirmed('');
    if (patch.issue_date !== undefined && term !== 'custom')
      patch.due_date = dueFrom(patch.issue_date, Number(term));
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
      importInvoice={
        original
          ? undefined
          : (page) => {
              const { customer, rut, sheet, warnings, ...fields } = extractInvoice(page);
              if (!fields.sii_number && !fields.total_amount) throw Error();
              setAmountSource('fixed');
              setImported({
                customer,
                warnings,
                rut,
                sheet,
                net_amount: fields.net_amount,
                iva_amount: fields.iva_amount,
                total_amount: fields.total_amount,
              });
              setConfirmed('');
              change({
                ...fields,
                due_date: term === 'custom' ? '' : dueFrom(fields.issue_date, Number(term)),
              });
            }
      }
      title={original ? 'Editar factura' : 'Registrar factura'}
      submitLabel={original ? 'Guardar cambios' : 'Guardar factura'}
      success={
        projectId === project?.id
          ? 'Factura guardada.'
          : 'Factura guardada en el folio #' + (draft.project && projectFolio(draft.project)) + '.'
      }
      dirty={JSON.stringify(entered) !== JSON.stringify(initial)}
      reload={original ? reload : undefined}
      validate={() => {
        if (!draft.project || !mode) return 'Selecciona el folio de la factura.';
        if (imported && confirmed !== draft.project.id)
          return 'Confirma el folio y su cliente antes de guardar la factura.';
        if (term === 'custom' && !draft.due_date)
          return 'Indica la fecha personalizada de vencimiento.';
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
          <h3 className="section-title">Folio {mode && ' · ' + paymentModes[mode]}</h3>
          <span className="text-xs text-muted">
            Registro administrativo de facturas emitidas externamente.
          </span>
        </div>
        {imported && (
          <div className="card space-y-2">
            {!!imported.warnings?.length && (
              <p role="alert" className="notice">
                Lectura ambigua o inválida. Revisa {imported.warnings.join(', ')} en el original.
              </p>
            )}
            <p>
              Los campos leídos ayudan a buscar el folio. Al guardar se usa el cliente del folio
              confirmado y se conserva su ficha.
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              <Field
                label="Cliente leído"
                value={imported.customer}
                onChange={(e) => {
                  setImported({ ...imported, customer: e.target.value });
                  setConfirmed('');
                }}
              />
              <Field
                label="RUT leído"
                value={imported.rut}
                onChange={(e) => {
                  setImported({ ...imported, rut: e.target.value });
                  setConfirmed('');
                }}
              />
              <Field
                label="Folio mencionado"
                value={imported.sheet}
                onChange={(e) => {
                  setImported({ ...imported, sheet: e.target.value });
                  setConfirmed('');
                }}
              />
            </div>
            {different && (
              <p role="alert" className="notice">
                El nombre o RUT del receptor leído no coincide con el cliente seleccionado. Revisa
                el PDF y confirma el folio correcto.
              </p>
            )}
            {otherSheet && (
              <p role="alert" className="notice">
                El folio seleccionado no coincide con el número leído. Revisa la asociación antes de
                confirmar.
              </p>
            )}
            {ambiguousBase && (
              <p role="alert" className="notice">
                El número base {imported.sheet} tiene presupuestos adicionales. Selecciona y
                confirma el folio específico antes de asociar esta factura.
              </p>
            )}
            {suggestion.isFetching && !sameSheet ? (
              <p role="status">Buscando el folio…</p>
            ) : match ? (
              confirmed === match.id ? null : (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    change({
                      project: match,
                      installment_number:
                        match.payment_modality === 'SINGLE_PAYMENT' ||
                        (match.payment_modality === 'DOWN_PAYMENT' && draft.installment_number > 2)
                          ? 1
                          : draft.installment_number,
                    });
                    setConfirmed(match.id);
                  }}
                >
                  Confirmar sugerencia #{projectFolio(match)} · {match.client.name}
                </button>
              )
            ) : (
              <p className="notice">
                Sin coincidencia verificada por folio y RUT. Busca por folio, cliente o trabajo y
                confirma tu selección.
              </p>
            )}
            {folio.data && (
              <label className="block">
                <input
                  type="checkbox"
                  checked={confirmed === projectId}
                  onChange={(e) => setConfirmed(e.target.checked ? (projectId ?? '') : '')}
                />{' '}
                Confirmo el folio {projectFolio(folio.data)} de {folio.data.client.name} ·{' '}
                {folio.data.client.rut}
              </label>
            )}
          </div>
        )}
        <ProjectPicker
          label="Proyecto de la factura"
          value={draft.project}
          disabled={cancelled}
          select={(p) =>
            change({
              project: p,
              installment_number:
                p.payment_modality === 'SINGLE_PAYMENT' ||
                (p.payment_modality === 'DOWN_PAYMENT' && draft.installment_number > 2)
                  ? 1
                  : draft.installment_number,
            })
          }
        />
        {project && projectId && projectId !== project.id && (
          <p className="notice">
            La factura quedará asociada al folio {draft.project && projectFolio(draft.project)}. Sus
            importes se reflejarán en ese proyecto.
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
          list="orders"
          label="Orden de compra (opcional)"
          maxLength={50}
          value={draft.purchase_order_number}
          onChange={(e) => change({ purchase_order_number: e.target.value })}
        />
        <datalist id="orders">
          {folio.data?.orders.map((o) => (
            <option key={o.id} value={o.number} />
          ))}
        </datalist>
        <label className="font-medium">
          Pago asociado
          <select
            aria-label="Pago asociado"
            className="field mt-1.5"
            disabled={single && draft.installment_number === 1}
            value={draft.installment_number}
            onChange={(e) => change({ installment_number: Number(e.target.value) })}
          >
            {options.map((n) => (
              <option key={n} value={n} disabled={!cancelled && occupied(n)}>
                {mode ? paymentLabel(mode, n) : 'Cuota ' + n}
                {plan?.[n - 1] && ' · ' + money(plan[n - 1].amount)}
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
        <label>
          Plazo desde emisión
          <select
            className="field mt-1.5"
            value={term}
            onChange={(e) => {
              const days = e.target.value;
              setTerm(days);
              if (days !== 'custom') change({ due_date: dueFrom(draft.issue_date, Number(days)) });
            }}
          >
            {[30, 60, 90].map((d) => (
              <option value={d} key={d}>
                {d} días
              </option>
            ))}
            <option value="custom">Personalizado</option>
          </select>
        </label>
        <div>
          <Field
            label="Vencimiento"
            type="date"
            value={term === 'custom' ? draft.due_date : dueFrom(draft.issue_date, Number(term))}
            onChange={(e) => {
              setTerm('custom');
              change({ due_date: e.target.value });
            }}
          />
        </div>
        <Field
          label="Forma de pago"
          value={draft.payment_method}
          maxLength={150}
          onChange={(e) => change({ payment_method: e.target.value })}
        />
        <label className="sm:col-span-2">
          Referencias y HES
          <textarea
            className="field"
            value={draft.reference_text}
            maxLength={1000}
            onChange={(e) => change({ reference_text: e.target.value })}
          />
        </label>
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
      {planned && mode && (
        <div className="toolbar rounded bg-sidebar p-3 text-sm">
          <div>
            <strong>
              {paymentLabel(mode, draft.installment_number)} · Previsto con IVA{' '}
              {money(planned.amount)}
            </strong>
            <p>
              {planned.expected_date
                ? 'Fecha prevista de pago · ' + dueDate(planned.expected_date)
                : 'Sin fecha prevista'}
            </p>
            {draft.total_amount && Number(draft.total_amount) !== planned.amount && (
              <p className="text-warning">
                Diferencia con el plan · {money(Number(draft.total_amount) - planned.amount)}.
                Verifica el documento.
              </p>
            )}
          </div>
          {suggestedAmounts && !cancelled && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                if (
                  amountSource !== 'plan' &&
                  !window.confirm('¿Reemplazar neto, IVA y total por los importes del plan?')
                )
                  return;
                setAmountSource('plan');
                change(suggestedAmounts);
              }}
            >
              Restaurar importes del plan
            </button>
          )}
        </div>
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
      {imported && (
        <div className="rounded-lg bg-surface p-3 text-sm">
          <p className="font-semibold">Importes leídos de la primera página</p>
          {(
            [
              ['net_amount', 'Neto'],
              ['iva_amount', 'IVA'],
              ['total_amount', 'Total'],
            ] as const
          ).map(([key, label]) => (
            <p key={key} className="inline-block mr-4">
              {label} {imported[key] ? money(Number(imported[key])) : 'sin detectar'}{' '}
              {draft[key] !== imported[key] && (
                <strong className="text-warning"> · modificado</strong>
              )}
            </p>
          ))}
          {Number(imported.net_amount) + Number(imported.iva_amount) !==
            Number(imported.total_amount) && (
            <p className="text-warning">
              El neto más IVA leído difiere del total del PDF. Revisa los importes.
            </p>
          )}
          {(!draft.issue_date ||
            !draft.net_amount ||
            !draft.iva_amount ||
            !draft.total_amount ||
            !draft.sii_number) && (
            <p className="text-warning">
              Revisa los campos pendientes ·{' '}
              {[
                !draft.issue_date && 'emisión',
                !draft.sii_number && 'SII (sin número se guarda como borrador)',
                !draft.net_amount && 'neto',
                !draft.iva_amount && 'IVA',
                !draft.total_amount && 'total',
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
          )}
        </div>
      )}
      <AmountFields
        value={draft}
        disabled={cancelled}
        change={(amounts) => {
          const fixed = amountSource === 'fixed' || amounts.iva_amount !== undefined;
          setAmountSource(fixed ? 'fixed' : 'manual');
          const updated =
            amounts.net_amount !== undefined && !fixed
              ? invoiceNetAmounts(amounts.net_amount)
              : amounts;
          change({
            net_amount: draft.net_amount,
            iva_amount: draft.iva_amount,
            total_amount: draft.total_amount,
            ...updated,
          });
        }}
      />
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
    project: Pick<ProjectRef, 'sheet'> &
      Partial<Pick<ProjectRef, 'payment_modality'>> & { client?: { name: string } };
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
        {paymentLabel(
          invoice.project.payment_modality ?? 'INSTALLMENTS',
          invoice.installment_number,
        )}{' '}
        · {invoice.sii_number ? 'Factura N.º ' + invoice.sii_number : 'Sin número SII'} · Folio #
        {projectFolio(invoice.project)}
        {invoice.project.client?.name && ' · ' + invoice.project.client.name}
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
        Folio {projectFolio(invoice.project)} ·{' '}
        {paymentLabel(
          invoice.project.payment_modality ?? 'INSTALLMENTS',
          invoice.installment_number,
        )}{' '}
        · {invoice.sii_number ? 'Factura N.º ' + invoice.sii_number : 'Sin número SII'}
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
