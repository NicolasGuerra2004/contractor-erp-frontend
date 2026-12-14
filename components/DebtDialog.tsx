import {
  Car,
  CirclePlus,
  Droplet,
  FileText,
  Landmark,
  Phone,
  ReceiptText,
  Wallet,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { Dialog } from './ui/Dialog';
import { Field } from './ui/Field';

const categories = [
  { label: 'Luz', icon: Zap },
  { label: 'Agua', icon: Droplet },
  { label: 'Internet', icon: Wifi },
  { label: 'Telefonía', icon: Phone },
  { label: 'TAG', icon: Car },
  { label: 'F29', icon: FileText },
  { label: 'Patente', icon: Landmark },
  { label: 'Otro', icon: Wallet },
];

export function DebtDialog({ label }: { label: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <button className="btn" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <CirclePlus size={16} aria-hidden /> {label}
      </button>
      {open && (
        <Dialog
          label="Registrar deuda o servicio mensual"
          className="m-auto w-[calc(100%-1.5rem)] max-w-[820px] rounded-lg bg-card shadow-lg"
          onDismiss={close}
        >
          <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-sidebar px-3 py-2">
            <h2 className="section-title">
              <ReceiptText size={18} className="text-primary" aria-hidden />
              Registrar deuda o servicio mensual
            </h2>
            <button className="rounded p-1 hover:bg-selected" onClick={close} aria-label="Cerrar">
              <X size={18} aria-hidden />
            </button>
          </header>
          <fieldset disabled className="min-w-0 space-y-3 p-3">
            <section>
              <h3 className="eyebrow mb-2">Categoría de servicio</h3>
              <div className="grid grid-cols-4 gap-1 md:grid-cols-8">
                {categories.map(({ label, icon: Icon }) => (
                  <button
                    key={label}
                    type="button"
                    className="grid justify-items-center gap-1 rounded border border-line bg-surface py-2 text-caption font-semibold text-muted"
                  >
                    <Icon size={18} aria-hidden /> {label}
                  </button>
                ))}
              </div>
            </section>
            <div className="grid gap-3 sm:grid-cols-2">
              <section className="card space-y-2">
                <h3 className="section-title">Proveedor y suministro</h3>
                <Field label="Empresa proveedora" />
                <Field label="N.º de cuenta o suministro" />
                <Field label="Descripción" />
              </section>
              <section className="card space-y-2">
                <h3 className="section-title">Monto y vencimiento</h3>
                <Field label="Monto a pagar (CLP)" />
                <Field label="Período" placeholder="AAAA-MM" />
                <Field label="Fecha de vencimiento" placeholder="AAAA-MM-DD" />
              </section>
            </div>
          </fieldset>
          <footer className="toolbar sticky bottom-0 border-t border-line/60 bg-sidebar p-3">
            <p className="text-xs text-muted">
              Vista previa. El registro de deudas aún no está habilitado.
            </p>
            <div className="flex gap-2">
              <button className="btn btn-secondary" onClick={close}>
                Cerrar
              </button>
              <button className="btn" disabled>
                Guardar deuda
              </button>
            </div>
          </footer>
        </Dialog>
      )}
    </>
  );
}
