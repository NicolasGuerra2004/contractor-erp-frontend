import { CopyPlus, History, X } from 'lucide-react';
import { money, quantity } from '../dashboard/format';
import { DebtTable } from './DebtTable';
import { totalOf, type OpenDebt, type ServiceGroup } from './model';
import { Dialog } from '../ui/Dialog';
import { serviceNames } from '../../types/debt.types';

export function ServiceHistory({
  group,
  open,
  close,
  today,
}: {
  group: ServiceGroup;
  open: OpenDebt;
  close: () => void;
  today: string;
}) {
  const { latest, entries } = group;
  const pending = entries.filter((d) => !d.is_paid);
  return (
    <Dialog label="Historial del servicio" className="dialog-panel max-w-6xl" onDismiss={close}>
      <header className="form-bar sticky top-0 z-10 border-b">
        <h2 className="section-title">
          <History size={17} />
          Historial del servicio
        </h2>
        <button className="icon-btn" aria-label="Cerrar historial" onClick={close}>
          <X size={17} />
        </button>
      </header>
      <div className="space-y-3 p-3 wrap-anywhere">
        <div className="toolbar">
          <div>
            <h3 className="font-semibold">
              {[serviceNames[latest.service_type], latest.provider, latest.account_number]
                .filter(Boolean)
                .join(' · ')}
            </h3>
            <p className="text-xs text-muted">
              {quantity(entries.length, 'registro')} · Pendiente de pago {money(totalOf(pending))}
            </p>
          </div>
          <button className="btn" onClick={() => open({ kind: 'copy', debt: latest })}>
            <CopyPlus size={16} />
            Usar último como referencia
          </button>
        </div>
        <DebtTable title="Historial mensual" rows={entries} today={today} open={open} />
      </div>
    </Dialog>
  );
}
