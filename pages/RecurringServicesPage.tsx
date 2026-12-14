import { CalendarClock, CircleCheck, ReceiptText, Wallet } from 'lucide-react';
import { DebtDialog } from '../components/DebtDialog';
import { EmptyTable, Period, SummaryCard } from '../components/ui/ModuleParts';

export function RecurringServicesPage() {
  return (
    <div className="page">
      <header className="toolbar">
        <div>
          <p className="eyebrow mb-1 flex items-center gap-1 text-primary">
            <Wallet size={15} aria-hidden /> Deudas y servicios básicos
          </p>
          <h1 className="text-[1.75rem] leading-9 font-semibold tracking-tight">
            Control de servicios recurrentes
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Period />
          <DebtDialog label="Nueva deuda" />
        </div>
      </header>
      <section
        aria-label="Resumen de servicios"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <SummaryCard title="Comprometido en el mes" icon={Wallet} />
        <SummaryCard title="Pendiente de pago" icon={CalendarClock} tone="warning" />
        <SummaryCard title="Pagado en el mes" icon={CircleCheck} />
        <SummaryCard title="Servicios registrados" icon={ReceiptText} unit="servicios" />
      </section>
      <section className="card space-y-3">
        <h2 className="section-title">Servicios registrados</h2>
        <EmptyTable
          title="Servicios del período"
          columns={['Proveedor / Cuenta', 'Categoría', 'Monto (CLP)', 'Vencimiento', 'Estado']}
          message="El listado de servicios aún no está disponible."
        />
      </section>
    </div>
  );
}
