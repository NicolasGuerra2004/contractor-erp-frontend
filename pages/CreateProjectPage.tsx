import { Boxes, Building2, FilePlus2, ReceiptText, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog } from '../components/ui/Dialog';
import { Field } from '../components/ui/Field';
import { EmptyTable } from '../components/ui/ModuleParts';

const sections = [
  { title: 'Cliente y obra', icon: Building2 },
  { title: 'Presupuesto y finanzas', icon: ReceiptText },
  { title: 'Insumos estimados', icon: Boxes },
];

export function CreateProjectPage() {
  const navigate = useNavigate();
  const [active, setActive] = useState(0);
  const close = () => navigate('/folios', { replace: true });

  return (
    <Dialog
      label="Crear nuevo folio de proyecto"
      onDismiss={close}
      className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[1040px] rounded-lg bg-card shadow-lg md:top-8 md:left-64 md:w-[calc(100%-17.5rem)]"
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-soft px-3 py-2">
        <h1 className="section-title">
          <span className="rounded bg-primary p-1 text-card">
            <FilePlus2 size={16} aria-hidden />
          </span>
          Crear nuevo folio de proyecto
        </h1>
        <button aria-label="Cerrar" className="rounded p-1 hover:bg-selected" onClick={close}>
          <X size={18} aria-hidden />
        </button>
      </header>
      <div
        className="flex flex-wrap gap-x-2 bg-sidebar px-3 pt-1"
        role="group"
        aria-label="Secciones del folio"
      >
        {sections.map(({ title, icon: Icon }, index) => (
          <button
            key={title}
            aria-pressed={active === index}
            className="flex items-center gap-1.5 border-b-2 border-transparent px-2 py-2 text-xs font-semibold text-muted hover:bg-soft aria-pressed:border-primary aria-pressed:text-primary"
            onClick={() => setActive(index)}
          >
            <Icon size={16} aria-hidden /> {index + 1}. {title}
          </button>
        ))}
      </div>
      <fieldset disabled className="min-h-60 min-w-0 space-y-4 p-4">
        {active === 0 && (
          <>
            <section className="space-y-2">
              <h2 className="section-title">Información del cliente mandante</h2>
              <div className="grid gap-3 lg:grid-cols-3">
                <Field label="Nombre o razón social" />
                <Field label="RUT" />
                <Field label="Correo electrónico" />
              </div>
            </section>
            <section className="space-y-2">
              <h2 className="section-title">Datos de la obra</h2>
              <div className="grid gap-3 lg:grid-cols-2">
                <Field label="N.º de folio" />
                <Field label="Título del proyecto" />
                <Field label="Lugar de trabajo" />
                <Field label="Responsable" />
                <Field label="Fecha" placeholder="AAAA-MM-DD" />
              </div>
            </section>
          </>
        )}
        {active === 1 && (
          <div className="grid gap-3 lg:grid-cols-12">
            <section className="card space-y-3 lg:col-span-7">
              <h2 className="section-title">Presupuesto del proyecto</h2>
              <Field label="Monto neto presupuestado (CLP)" />
              <label className="block font-medium">
                Modalidad de pago
                <select className="field mt-1.5">
                  <option>Seleccionar modalidad</option>
                  <option>Pago único</option>
                  <option>Anticipo</option>
                  <option>Cuotas</option>
                </select>
              </label>
            </section>
            <section className="space-y-2 rounded-lg bg-sidebar p-3 lg:col-span-5">
              <h2 className="section-title">Costos y utilidad estimada</h2>
              <Field label="Costo presupuestado (CLP)" />
              <Field label="Gastos generales (CLP)" />
              <Field label="Utilidad esperada (CLP)" />
            </section>
          </div>
        )}
        {active === 2 && (
          <EmptyTable
            title="Detalle del presupuesto"
            columns={[
              'Ítem',
              'Descripción',
              'Unidad',
              'Cantidad',
              'Precio unitario (CLP)',
              'Total (CLP)',
            ]}
            message="Las partidas del presupuesto aún no están disponibles."
          />
        )}
      </fieldset>
      <footer className="toolbar sticky bottom-0 border-t border-line/60 bg-sidebar p-3">
        <p className="text-xs text-muted">
          Vista previa. La creación de folios aún no está habilitada.
        </p>
        <div className="flex gap-2">
          <button className="btn btn-secondary" onClick={close}>
            Cerrar
          </button>
          <button className="btn" disabled>
            Crear folio
          </button>
        </div>
      </footer>
    </Dialog>
  );
}
