import { Plus, Trash2 } from 'lucide-react';
import { getPurchase, createPurchase, updatePurchase } from '../../api/materials';
import { useFormState } from '../../context/sessionDraft';
import {
  documentTypes,
  type DocumentType,
  type ProjectRef,
  type PurchaseDocument,
} from '../../types/finance.types';
import { integer } from '../../utils/values';
import { EntryInput } from '../ui/EntryInput';
import { money } from '../dashboard/format';
import type { Events } from '../finance/actions';
import { AmountFields, ProjectPicker } from '../finance/Fields';
import {
  changedFields,
  distributed,
  purchaseDraft,
  purchaseError,
  purchaseInput,
  type AllocationDraft,
  type PurchaseDraft,
} from '../finance/forms';
import { serverSummary } from '../finance/review';
import { RecordDialog } from '../finance/RecordDialog';
import { hasPendingEntry } from '../ui/entryForm';
import { Field } from '../ui/Field';

interface Props extends Events {
  project: ProjectRef;
  document?: PurchaseDocument;
}

export function PurchaseDialog({ project, document: doc, ...events }: Props) {
  const [original, setOriginal] = useFormState('original-purchase', doc);
  const [initial, setInitial] = useFormState('initial-purchase', () =>
    purchaseDraft(project, original),
  );
  const [draft, set] = useFormState('purchase', initial);
  const rows = draft.allocations;
  const allocated = distributed(draft);
  const left = integer(draft.net_amount) ? Number(draft.net_amount) - allocated : null;
  const dirty = JSON.stringify(initial) !== JSON.stringify(draft);
  async function save() {
    const input = purchaseInput(draft, !!original);
    if (!original) return createPurchase(input);
    const changes = changedFields(purchaseInput(initial, true), input);
    return Object.keys(changes).length ? updatePurchase(original, changes) : original;
  }
  const shared = original?.allocations.some((a) => a.project.id !== project.id);
  function change(patch: Partial<PurchaseDraft>) {
    set((old) => ({ ...old, ...patch }));
  }
  function edit(index: number, patch: Partial<AllocationDraft>) {
    change({ allocations: rows.map((row, i) => (i === index ? { ...row, ...patch } : row)) });
  }
  function remove(index: number) {
    if (window.confirm('¿Quitar esta asignación del documento de compra?'))
      change({ allocations: rows.filter((_, i) => i !== index) });
  }
  return (
    <RecordDialog
      remoteChange={!!doc && !!original && doc.version > original.version}
      {...events}
      title={doc ? 'Editar compra' : 'Registrar compra'}
      submitLabel={doc ? 'Guardar cambios' : 'Guardar compra'}
      success="Compra guardada."
      dirty={dirty}
      validate={() => purchaseError(draft)}
      attachment={{ folder: 'purchases', path: original?.receipt_path }}
      reload={async () => {
        const current = await getPurchase(original!.id);
        const updated = purchaseDraft(project, current);
        const local = changedFields(initial, draft);
        const bothChanged = local.allocations && changedFields(initial, updated).allocations;
        return {
          text:
            serverSummary(current) +
            (bothChanged
              ? '\nLa distribución cambió en ambas ventanas. Revisa las asignaciones antes de reemplazarlas.'
              : ''),
          apply: () => {
            setOriginal(current);
            setInitial(updated);
            if (
              bothChanged &&
              !window.confirm(
                '¿Conservar tu distribución completa? Al guardar reemplazará todas las asignaciones mostradas, incluidas las de otros folios. Cancela para usar la distribución del servidor.',
              )
            )
              delete local.allocations;
            set({ ...updated, ...local });
          },
        };
      }}
      save={save}
    >
      {shared && (
        <p className="notice">
          Compra compartida. Estás editando el documento completo y sus asignaciones a todos los
          folios.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="font-medium">
          Tipo de documento
          <select
            className="field mt-1.5"
            value={draft.document_type}
            onChange={(e) => change({ document_type: e.target.value as DocumentType })}
          >
            {Object.entries(documentTypes).map(([key, value]) => (
              <option value={key} key={key}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <Field
          label="Número de documento"
          required
          maxLength={30}
          value={draft.document_number}
          onChange={(e) => change({ document_number: e.target.value })}
        />
        <Field
          label="Fecha de compra"
          required
          type="date"
          value={draft.purchase_date}
          onChange={(e) => change({ purchase_date: e.target.value })}
        />
        <div className="sm:col-span-2">
          <Field
            label="Proveedor (opcional)"
            maxLength={100}
            value={draft.supplier}
            onChange={(e) => change({ supplier: e.target.value })}
          />
        </div>
        <Field
          required={draft.document_type === 'INVOICE'}
          label={
            draft.document_type === 'INVOICE' ? 'RUT del proveedor' : 'RUT del proveedor (opcional)'
          }
          value={draft.supplier_rut}
          kind="rut"
          name="supplier-rut"
          onValue={(supplier_rut) => change({ supplier_rut })}
        />
      </div>
      {draft.document_type !== 'INVOICE' && !draft.supplier_rut.trim() && (
        <p className="text-xs text-warning">
          Sin RUT del proveedor, el sistema no puede detectar automáticamente una compra duplicada.
        </p>
      )}
      <AmountFields value={draft} change={change} />
      <section className="space-y-2">
        <div className="toolbar">
          <div>
            <h3 className="section-title">Distribución entre proyectos</h3>
            <p className="text-xs text-muted">
              Distribuye solo el neto. El IVA se registra una vez en el documento.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              change({ allocations: [...rows, { project: null, description: '', net_amount: '' }] })
            }
          >
            <Plus size={15} />
            Agregar asignación
          </button>
        </div>
        <table
          className="budget-table w-full table-fixed text-left text-xs"
          aria-label="Asignaciones"
        >
          <thead className="table-head">
            <tr>
              <th>Proyecto</th>
              <th>Descripción</th>
              <th className="w-40">Neto (CLP)</th>
              <th className="w-12" aria-label="Acciones" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row, index) => (
              <tr key={index} className="[&>td]:p-1">
                <td className="col-span-2" data-label="Proyecto">
                  <ProjectPicker
                    label={'Proyecto ' + (index + 1)}
                    value={row.project}
                    select={(project) => edit(index, { project })}
                  />
                </td>
                <td className="col-span-2" data-label="Descripción">
                  <input
                    className="field"
                    aria-label={'Descripción ' + (index + 1)}
                    value={row.description}
                    onChange={(e) => edit(index, { description: e.target.value })}
                  />
                </td>
                <td data-label="Neto (CLP)">
                  <EntryInput
                    className="field text-right font-mono"
                    kind="positivePesos"
                    required
                    aria-label={'Neto asignado ' + (index + 1)}
                    value={row.net_amount}
                    onValue={(net_amount) => edit(index, { net_amount })}
                  />
                </td>
                <td className="self-end text-right">
                  <button
                    type="button"
                    className="icon-btn danger"
                    aria-label={'Quitar asignación ' + (index + 1)}
                    onClick={(event) => !hasPendingEntry(event.currentTarget.form) && remove(index)}
                  >
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="toolbar rounded bg-surface p-2 text-xs" aria-live="polite">
          <span>
            Distribuido <b className="font-mono">{money(allocated)}</b>
          </span>
          {left !== null && (
            <strong className={left === 0 ? 'text-primary' : 'text-warning'}>
              {left < 0 ? 'Exceso de asignación' : 'Por asignar'}{' '}
              <span className="font-mono">{money(Math.abs(left))}</span>
            </strong>
          )}
        </div>
      </section>
      <label className="block font-medium">
        Observaciones (opcional)
        <textarea
          rows={2}
          className="field mt-1.5 h-auto py-2"
          value={draft.notes}
          onChange={(e) => change({ notes: e.target.value })}
        />
      </label>
    </RecordDialog>
  );
}
