import type { ExcessCalculation } from '../../types/finance.types';
import { money } from '../dashboard/format';
import { Dialog } from '../ui/Dialog';

export function ExcessDialog({
  calculation,
  review,
  accept,
}: {
  calculation: ExcessCalculation;
  review: () => void;
  accept: () => void;
}) {
  const { budget, previous, total } = calculation;
  return (
    <Dialog label="Exceso de facturación" className="dialog-panel max-w-lg p-4" onDismiss={review}>
      <h3 className="section-title">El total supera el presupuesto con IVA</h3>
      <dl className="my-4 space-y-2">
        <div className="toolbar">
          <dt>Presupuesto</dt>
          <dd>{money(budget)}</dd>
        </div>
        <div className="toolbar">
          <dt>Facturado previo sin esta factura</dt>
          <dd>{money(previous)}</dd>
        </div>
        <div className="toolbar">
          <dt>Nuevo total</dt>
          <dd>{money(total)}</dd>
        </div>
        <div className="toolbar font-bold text-error">
          <dt>Exceso</dt>
          <dd>{money(total - budget)}</dd>
        </div>
      </dl>
      <p className="notice">Guardar conserva los importes y las condiciones de cierre.</p>
      <div className="toolbar mt-4">
        <button type="button" className="btn" onClick={review}>
          Revisar factura
        </button>
        <button type="button" className="btn btn-secondary" onClick={accept}>
          Guardar de todas formas
        </button>
      </div>
    </Dialog>
  );
}
