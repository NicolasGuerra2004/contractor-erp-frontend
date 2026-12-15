import { useQuery, useQueryClient } from '@tanstack/react-query';
import { checkInvoice, deleteInvoice, getInvoice, updateInvoice } from '../../api/invoices';
import { checkPurchase, deletePurchase, getPurchase } from '../../api/materials';
import type { ProjectRef } from '../../types/finance.types';
import { money, dueDate } from '../dashboard/format';
import { CreditDialog, InvoiceDialog, PaymentDialog } from '../invoices/InvoiceDialogs';
import { PurchaseDialog } from '../materials/PurchaseDialog';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Dialog } from '../ui/Dialog';
import { QueryFeedback } from '../ui/QueryFeedback';
import { refreshFinance, type Operation, type Events } from './actions';
import { canDelete } from './forms';
import { RecordDialog } from './RecordDialog';

export function FinanceDialog({
  operation,
  project,
  ...events
}: Events & { operation: Operation; project: ProjectRef }) {
  const cache = useQueryClient();
  const { kind, id } = operation;
  const purchase = kind === 'purchase' || kind === 'deletePurchase';
  const query = useQuery({
    queryKey: ['finance-editor', purchase ? 'purchase' : 'invoice', id],
    queryFn: async ({ signal }) => (purchase ? getPurchase(id!, signal) : getInvoice(id!, signal)),
    enabled: !!id && kind !== 'attach',
    gcTime: 0,
    retry: false,
    networkMode: 'always',
  });
  function finish(message: string) {
    refreshFinance(cache);
    events.done(message);
  }
  if (operation.kind === 'attach') {
    return (
      <RecordDialog
        {...events}
        title={operation.label}
        compact
        submitLabel="Guardar archivo"
        success="Archivo actualizado."
        dirty={false}
        attachment={{ folder: operation.folder, path: operation.path, onlyFile: true }}
        save={async () => ({ id: operation.id })}
      >
        <p>
          Folio #{project.sheet} · {project.title}
        </p>
      </RecordDialog>
    );
  }
  if (!id && kind === 'purchase') return <PurchaseDialog project={project} {...events} />;
  if (!id && kind === 'invoice') return <InvoiceDialog project={project} {...events} />;
  const record = query.data;
  if (!record)
    return (
      <Dialog label="Consultar registro" className="dialog-panel max-w-md" onDismiss={events.close}>
        <div className="p-4">
          <QueryFeedback error={query.error} retry={query.refetch} />
          <button className="btn btn-secondary" onClick={events.close}>
            Cerrar
          </button>
        </div>
      </Dialog>
    );
  if ('allocations' in record) {
    if (kind === 'deletePurchase')
      return (
        <ConfirmDialog
          title="Eliminar compra"
          danger
          confirm="Eliminar compra"
          onClose={events.close}
          action={async () => {
            await checkPurchase(record);
            return deletePurchase(record.id);
          }}
          onSuccess={() => finish('Compra eliminada.')}
        >
          <p>
            Se eliminará el documento N.º {record.document_number} por {money(record.total_amount)}{' '}
            y <strong>todas sus asignaciones</strong>, incluidas las de otros proyectos. Esta acción
            es permanente.
          </p>
          <ul className="mt-3 max-h-48 overflow-auto">
            {record.allocations.map((a) => (
              <li className="toolbar py-1" key={a.id}>
                <span>
                  Folio #{a.project.sheet} · {a.description}
                </span>
                <strong className="font-mono">{money(a.net_amount)}</strong>
              </li>
            ))}
          </ul>
        </ConfirmDialog>
      );
    return <PurchaseDialog project={project} document={record} {...events} />;
  }
  if (kind === 'invoice') return <InvoiceDialog project={project} invoice={record} {...events} />;
  if (record.project.id === project.id) {
    if (kind === 'pay' && record.status === 'PENDING')
      return <PaymentDialog invoice={record} beforePay={() => checkInvoice(record)} {...events} />;
    if (kind === 'cancel' && record.status !== 'CANCELLED')
      return <CreditDialog invoice={record} {...events} />;
    if (kind === 'reverse' && record.status === 'PAID')
      return (
        <ConfirmDialog
          title="Corregir pago"
          confirm="Volver a pendiente"
          onClose={events.close}
          action={async () => {
            await checkInvoice(record);
            return updateInvoice(record.id, { status: 'PENDING' });
          }}
          onSuccess={() => finish('Factura devuelta a pendiente.')}
        >
          <p>
            Se quitará el pago de {money(record.total_amount)}{' '}
            {record.paid_at && 'del ' + dueDate(record.paid_at)} de la cuota{' '}
            {record.installment_number}. El monto volverá a figurar por cobrar y se actualizarán los
            reportes.
          </p>
        </ConfirmDialog>
      );
    if (kind === 'deleteInvoice' && canDelete(record))
      return (
        <ConfirmDialog
          danger
          title="Eliminar factura"
          confirm="Eliminar factura"
          onClose={events.close}
          action={async () => {
            await checkInvoice(record);
            return deleteInvoice(record.id);
          }}
          onSuccess={() => finish('Factura eliminada.')}
        >
          Se eliminará definitivamente la factura pendiente sin número SII de la cuota{' '}
          {record.installment_number} por {money(record.total_amount)}. Se actualizarán los saldos
          del proyecto.
        </ConfirmDialog>
      );
  }
  return (
    <Dialog
      label="Registro actualizado"
      className="dialog-panel max-w-sm"
      onDismiss={() => finish('Ficha actualizada.')}
    >
      <div className="space-y-3 p-4">
        <p>La factura cambió. Revisa su estado antes de continuar.</p>
        <button className="btn" onClick={() => finish('Ficha actualizada.')}>
          Actualizar ficha
        </button>
      </div>
    </Dialog>
  );
}
