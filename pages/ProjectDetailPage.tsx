import { Boxes, ChartNoAxesCombined, ReceiptText, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyTable } from '../components/ui/ModuleParts';

export function ProjectDetailPage() {
  return (
    <article className="min-h-[calc(100dvh-2rem)] bg-card">
      <header className="space-y-3 bg-sidebar px-4 py-3 shadow-xs">
        <div className="toolbar">
          <div>
            <span className="eyebrow">Folios · Detalle financiero y operativo</span>
            <h1 className="text-xl font-semibold tracking-tight">Ficha de proyecto</h1>
          </div>
          <Link to="/folios" aria-label="Cerrar ficha" className="rounded p-1.5 hover:bg-selected">
            <X size={18} aria-hidden />
          </Link>
        </div>
        <dl className="grid gap-3 rounded bg-card p-3 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
          {['Presupuesto neto (CLP)', 'Cliente mandante', 'Responsable', 'Lugar de trabajo'].map(
            (label) => (
              <div key={label}>
                <dt className="eyebrow">{label}</dt>
                <dd className="mt-1 font-mono">—</dd>
              </div>
            ),
          )}
        </dl>
      </header>
      <div className="page">
        <section className="space-y-2 rounded-lg bg-sidebar/70 p-3">
          <h2 className="section-title">
            <ReceiptText size={18} className="text-primary" aria-hidden /> Modalidad de cobro y
            facturación
          </h2>
          <dl className="grid gap-2 lg:grid-cols-3">
            {['Total facturado', 'Pagos recibidos', 'Pendiente de cobro'].map((label) => (
              <div key={label} className="card">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="mt-1 font-mono">— CLP</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="card space-y-2">
          <h2 className="section-title">
            <ChartNoAxesCombined size={18} className="text-primary" aria-hidden /> Balance del folio
          </h2>
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {[
              'Neto cotizado',
              'Materiales reales (neto)',
              'Gastos generales',
              'Margen tras materiales',
            ].map((label) => (
              <div key={label} className="rounded bg-surface p-2 last:bg-primary last:text-card">
                <dt className="text-xs">{label}</dt>
                <dd className="mt-1 font-mono">— CLP</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="space-y-2">
          <h2 className="section-title">
            <Boxes size={18} className="text-primary" aria-hidden /> Materiales y costos reales
          </h2>
          <EmptyTable
            title="Compras asignadas al proyecto"
            columns={['Descripción', 'Proveedor', 'Documento', 'Neto asignado (CLP)']}
            message="El detalle de compras asignadas aún no está disponible."
          />
        </section>
      </div>
      <footer className="toolbar bg-sidebar px-4 py-2">
        <p className="text-xs text-muted">Vista previa sin un proyecto vinculado.</p>
        <Link to="/folios" className="btn btn-secondary">
          Volver al tablero
        </Link>
      </footer>
    </article>
  );
}
