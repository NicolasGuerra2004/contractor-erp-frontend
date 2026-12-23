import { useMutation, useQueryClient } from '@tanstack/react-query';
import { erpApi, getApiErrorMessage } from '../../api/erpApi';
import { documentError } from '../../api/files';
import { refreshProjects } from '../../api/projects';
import { useFormState } from '../../context/sessionDraft';
import { projectFolio, type ProjectRecord } from '../../types/project.types';
import { dueDate, money } from '../dashboard/format';
import { preventImplicitSubmit } from '../ui/entryForm';
import { Field } from '../ui/Field';
import { useImperativeHandle, type Ref } from 'react';
import { confirmDiscard, useFormGuard } from '../ui/useFormGuard';
import { DownloadButton } from './Documents';

function OrderGuard({ dirty, busy }: { dirty: boolean; busy: boolean }) {
  useFormGuard(dirty, busy);
  return null;
}

export function Orders({
  project,
  initialOpen,
  onSaved,
  onCancel,
  beforeLeave,
}: {
  project: ProjectRecord;
  initialOpen: boolean;
  onCancel?: () => void;
  onSaved?: (number: string) => void;
  beforeLeave: Ref<() => boolean>;
}) {
  const cache = useQueryClient();
  const [open, setOpen] = useFormState('order-open', initialOpen);
  const [number, setNumber] = useFormState('order-number', '');
  const [date, setDate] = useFormState('order-date', '');
  const [file, setFile] = useFormState<File | undefined>('order-file', undefined);
  const create = useMutation({
    retry: false,
    networkMode: 'always',
    mutationFn: async () => {
      const data = new FormData();
      data.append('number', number.trim());
      data.append('date', date);
      data.append('file', file!);
      await erpApi.post('/files/orders/' + project.id, data);
    },
    onSettled: () => refreshProjects(cache),
    onSuccess: () => {
      onSaved?.(number.trim());
      setFile(undefined);
      setDate('');
      setNumber('');
      setOpen(false);
    },
  });

  const dirty = !!(file || number || date);
  function cancel() {
    if (
      create.isPending ||
      (open &&
        dirty &&
        !confirmDiscard('La orden tiene cambios sin guardar. ¿Quieres descartarlos?'))
    )
      return false;
    setOpen(false);
    onCancel?.();
    setNumber('');
    setDate('');
    setFile(undefined);
    return true;
  }
  useImperativeHandle(beforeLeave, () => cancel);
  const error =
    file && (documentError(file) || (file.type !== 'application/pdf' ? 'Selecciona un PDF.' : ''));
  return (
    <section className="card space-y-3">
      <div className="toolbar">
        <h2 className="section-title">Órdenes de compra</h2>
        {!open && (
          <button
            className="btn btn-secondary"
            onClick={() => {
              create.reset();
              setOpen(true);
            }}
          >
            Agregar orden
          </button>
        )}
      </div>
      {!open && create.isSuccess && (
        <p role="status" className="text-primary">
          Orden de compra guardada.
        </p>
      )}
      {project.orders.map((o) => (
        <div className="toolbar border-t border-line pt-2" key={o.id}>
          <div>
            <b>OC {o.number}</b> · {dueDate(o.date)}
            {project.invoices
              .filter((i) => i.purchase_order_number === o.number && i.status !== 'CANCELLED')
              .map((i) => (
                <p key={i.id}>
                  Cuota {i.installment_number} ·{' '}
                  {i.sii_number ? 'Factura ' + i.sii_number : 'Borrador'} · {money(i.total_amount)}
                </p>
              ))}
          </div>
          <DownloadButton
            name={'Folio-' + projectFolio(project) + '_OC-' + o.number}
            folder="orders"
            path={o.pdf_path}
          />
        </div>
      ))}
      {open && (
        <form
          onKeyDown={preventImplicitSubmit}
          onSubmit={(e) => {
            e.stopPropagation();
            e.preventDefault();
            if (!error && number.trim() && file && !create.isPending) create.mutate();
          }}
        >
          {!onSaved && <OrderGuard dirty={dirty} busy={create.isPending} />}
          <fieldset disabled={create.isPending} className="grid items-end gap-3 sm:grid-cols-2">
            <p className="text-sm text-muted sm:col-span-2">Ingreso manual. Conserva el prefijo y los ceros. Comprueba la fecha de la orden, que puede diferir de la publicación o entrega.</p>
            <Field
              label="Número de orden"
              required
              maxLength={50}
              value={number}
              onChange={(e) => setNumber(e.target.value)}
            />
            <Field
              label="Fecha de orden"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <label>
              PDF de la orden · Hasta 10 MiB
              <input
                className="field"
                type="file"
                accept="application/pdf"
                onChange={(e) => setFile(e.target.files?.[0])}
              />
              {file?.name}
            </label>
            <div className="flex gap-2">
              <button className="btn" disabled={!file || !!error || !number.trim() || !date}>
                {create.isPending ? 'Guardando…' : 'Guardar orden'}
              </button>
              <button className="btn btn-secondary" type="button" onClick={cancel}>
                Cancelar
              </button>
            </div>
          </fieldset>
          {(error || create.error) && (
            <p className="notice">{error || getApiErrorMessage(create.error)}</p>
          )}
        </form>
      )}
      <p className="text-xs text-muted">
        Cada factura puede usar una OC del folio. Una OC puede respaldar varias facturas.
      </p>
    </section>
  );
}
