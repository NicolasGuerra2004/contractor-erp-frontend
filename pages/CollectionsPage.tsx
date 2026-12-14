import { CalendarClock, ClipboardList, HandCoins, ReceiptText } from 'lucide-react';
import { EmptyState, EmptyTable, SearchField, SummaryCard } from '../components/ui/ModuleParts';

export function CollectionsPage() {
  return (
    <div className="page">
      <header className="card flex items-center gap-2">
        <div className="rounded bg-soft p-2 text-primary">
          <HandCoins size={24} aria-hidden />
        </div>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Cobranzas y gestión de cartera</h1>
          <p className="text-xs text-muted">Facturas por cobrar y seguimiento de vencimientos.</p>
        </div>
      </header>

      <section aria-label="Resumen de cobranzas" className="grid gap-2 lg:grid-cols-12">
        <div className="card space-y-2 border-primary bg-primary text-card lg:col-span-5">
          <h2 className="section-title">Deuda pendiente de recaudación</h2>
          <p className="text-caption tracking-wider uppercase">Total bruto por cobrar</p>
          <p>
            <span className="font-mono text-2xl">—</span> CLP
          </p>
          <div className="toolbar border-t border-card/30 pt-2 text-xs">
            <span>
              Neto por cobrar <span className="font-mono">— CLP</span>
            </span>
            <span>
              IVA <span className="font-mono">— CLP</span>
            </span>
          </div>
        </div>
        <SummaryCard
          className="lg:col-span-4"
          title="Cartera vencida"
          icon={CalendarClock}
          tone="error"
          caption="Monto pendiente fuera de plazo"
        />
        <SummaryCard
          className="lg:col-span-3"
          title="Facturas pendientes"
          icon={ReceiptText}
          unit="documentos"
          caption="Incluye facturas vencidas"
        />
      </section>

      <section className="card space-y-3">
        <div className="toolbar">
          <h2 className="section-title">Detalle de facturas</h2>
          <SearchField label="Buscar por folio, cliente o factura" />
        </div>
        <EmptyTable
          title="Facturas por cobrar"
          columns={[
            'Proyecto / Folio',
            'N.º factura',
            'Contacto',
            'Neto (CLP)',
            'IVA (CLP)',
            'Bruto (CLP)',
            'Vencimiento',
            'Mora',
          ]}
          message="El listado de facturas pendientes aún no está disponible."
        />
      </section>

      <div className="grid gap-2 lg:grid-cols-12">
        <section className="card lg:col-span-7">
          <h2 className="section-title">Recordatorios y notas de seguimiento</h2>
          <EmptyState icon={ClipboardList} message="Los recordatorios no están disponibles." />
        </section>
        <section className="card lg:col-span-5">
          <h2 className="section-title">Recordatorio rápido</h2>
          <p className="mt-2 text-xs text-muted">
            La programación de avisos de cobranza aún no está habilitada.
          </p>
        </section>
      </div>
    </div>
  );
}
