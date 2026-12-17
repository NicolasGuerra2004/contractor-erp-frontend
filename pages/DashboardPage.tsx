import { DailyTasks } from '../components/layout/Notifications';
import { useQuery } from '@tanstack/react-query';
import { CirclePlus, ReceiptText, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getDashboard } from '../api/reports';
import { CurrentSummary } from '../components/dashboard/CurrentSummary';
import { MonthlySummary } from '../components/dashboard/MonthlySummary';
import { PeriodSelector } from '../components/dashboard/PeriodSelector';
import { ReportDetail } from '../components/dashboard/ReportDetail';
import { ReportFeedback } from '../components/dashboard/ReportFeedback';
import { currentPeriod, updateTime } from '../components/dashboard/format';

export function DashboardPage() {
  const [period, setPeriod] = useState(currentPeriod);
  const [detail, setDetail] = useState<'tax' | 'collections' | null>(null);
  const { data, dataUpdatedAt, error, isFetching, refetch } = useQuery({
    queryKey: ['reports', 'dashboard', period],
    queryFn: ({ signal }) => getDashboard(period, signal),
    retry: false,
    networkMode: 'always',
  });

  return (
    <div className="page">
      <div className="toolbar">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight">Inicio</h1>
          <button
            className="inline-flex min-h-8 items-center gap-1.5 rounded px-2 text-xs text-muted hover:bg-selected disabled:opacity-70"
            disabled={isFetching}
            onClick={() => void refetch()}
            aria-label="Actualizar reporte"
            title="Actualizar reporte · Hora de Santiago"
          >
            <RefreshCw
              size={14}
              aria-hidden
              className={isFetching ? 'motion-safe:animate-spin' : ''}
            />
            <span className="hidden sm:inline" aria-live="polite">
              {isFetching
                ? 'Actualizando…'
                : data && !error
                  ? `Actualizado a las ${updateTime(dataUpdatedAt)}`
                  : 'Actualizar'}
            </span>
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Link to="/cobranzas?registrar=1" className="btn btn-secondary">
            <ReceiptText size={16} aria-hidden /> Registrar factura
          </Link>
          <Link to="/folios/nuevo" className="btn">
            <CirclePlus size={16} aria-hidden /> Nuevo folio
          </Link>
        </div>
      </div>

      {!data || error ? (
        <ReportFeedback error={isFetching ? null : error} retry={refetch} />
      ) : (
        <>
          <DailyTasks unbilled={data.budgets.unbilled_count} />
          <CurrentSummary
            report={data}
            updatedAt={dataUpdatedAt}
            onCollectionsDetail={() => setDetail('collections')}
          />
          <div className="toolbar border-t border-line pt-4">
            <strong className="text-base">Mes de consulta</strong>
            <PeriodSelector period={period} onChange={setPeriod} />
          </div>
          <MonthlySummary report={data} onTaxDetail={() => setDetail('tax')} />
          {detail && (
            <ReportDetail detail={detail} period={period} onDismiss={() => setDetail(null)} />
          )}
        </>
      )}
    </div>
  );
}
