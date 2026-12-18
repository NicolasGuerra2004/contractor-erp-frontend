import { recurrences, serviceNames } from '../../types/debt.types';
import { money, dueDate, periodLabel } from '../dashboard/format';
import { useQuery } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { notificationQuery as options, type Alert } from '../../api/notifications';
import { Dialog } from '../ui/Dialog';

const invoiceGroups = [
  { kind: 'overdue', title: 'Facturas vencidas', color: 'text-error' },
  { kind: 'plan_overdue', title: 'Cuotas atrasadas sin facturar', color: 'text-error' },
  { kind: 'plan_soon', title: 'Cuotas por facturar en 7 días', color: 'text-warning' },
  { kind: 'plan_undated', title: 'Cuotas sin fecha', color: 'text-warning' },
  { kind: 'partial', title: 'Facturación parcial', color: 'text-warning' },
  { kind: 'missing_pdf', title: 'Facturas sin PDF', color: 'text-warning' },
  { kind: 'missing_order', title: 'Revisar orden de compra', color: 'text-warning' },
  { kind: 'adjustable', title: 'Cierre con ajuste', color: 'text-primary' },
  { kind: 'today', title: 'Vencen hoy', color: 'text-warning' },
  { kind: 'soon', title: 'Próximos 7 días', color: 'text-primary' },
  { kind: 'unbilled', title: 'Completados sin factura', color: 'text-warning' },
  { kind: 'settled', title: 'Revisar para cierre', color: 'text-primary' },
] as const;

const accountGroups = [
  { kind: 'account_overdue', title: 'Cuentas vencidas', color: 'text-error' },
  { kind: 'account_today', title: 'Cuentas para hoy', color: 'text-warning' },
  { kind: 'account_soon', title: 'Cuentas de los próximos 7 días', color: 'text-primary' },
  { kind: 'account_missing', title: 'Cuentas mensuales por registrar', color: 'text-warning' },
] as const;

function AlertsDialog({ close, kind }: { close: () => void; kind?: Alert['kind'] }) {
  const alerts = useQuery(options);
  return (
    <Dialog label="Notificaciones" className="dialog-panel max-w-lg" onDismiss={close}>
      <div className="toolbar sticky top-0 bg-card border-b border-line p-4">
        <h2 className="section-title">Notificaciones</h2>
        <button className="btn btn-secondary" onClick={close}>
          Cerrar
        </button>
      </div>
      <div className="space-y-4 p-4">
        {alerts.isPending && <p role="status">Consultando avisos…</p>}
        {alerts.error && (
          <button className="text-link" onClick={() => void alerts.refetch()}>
            No se pudieron actualizar. Reintentar
          </button>
        )}
        {alerts.data && !alerts.data.some((a) => !kind || kind === a.kind) && (
          <p>Sin recordatorios pendientes.</p>
        )}
        {[...invoiceGroups, ...accountGroups].map((group) => {
          const rows = alerts.data?.filter((a) => a.kind === group.kind);
          if (!rows?.length || (kind && kind !== group.kind)) return null;
          return (
            <section key={group.kind}>
              <h3 className={'font-bold ' + group.color}>
                {group.title} · {rows.length}
              </h3>
              {rows.map((a) =>
                a.account ? (
                  <Link
                    key={a.id}
                    to="/gastos"
                    onClick={close}
                    state={
                      a.kind === 'account_missing'
                        ? undefined
                        : { period: a.account.period, accountId: a.id }
                    }
                    className="block border-b border-line/60 py-2 hover:text-primary"
                  >
                    <strong>
                      {[
                        serviceNames[a.account.service_type],
                        a.account.provider,
                        a.account.account_number,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </strong>
                    <p className="text-sm">
                      {a.kind === 'account_missing'
                        ? 'Usar datos de ' + periodLabel(a.account.period).toLowerCase()
                        : recurrences[a.account.recurrence] +
                          ' · ' +
                          money(a.account.amount) +
                          (a.kind === 'account_overdue' ? ' · Venció ' : ' · Vence ') +
                          dueDate(a.account.due_date)}
                    </p>
                  </Link>
                ) : (
                  <Link
                    key={[a.id, a.invoice_id, a.installment].join('-')}
                    to={'/folios/detalle/' + a.id}
                    state={{
                      invoiceId: a.invoice_id,
                      installment: a.installment,
                      addOrder: a.kind === 'missing_order',
                      attachInvoice: a.kind === 'missing_pdf',
                      billing: ['unbilled', 'partial'].includes(a.kind),
                    }}
                    onClick={close}
                    className="block border-b border-line/60 py-2 hover:text-primary"
                  >
                    <strong>
                      Folio {a.commercial_sheet ?? a.sheet}
                      {a.installment ? ' · Cuota ' + a.installment : ''}
                      {a.amount != null && a.kind !== 'settled' ? ' · ' + money(a.amount) : ''}
                      {a.expected_date ? ' · ' + dueDate(a.expected_date) : ''}
                      {a.sii_number ? ' · Factura ' + a.sii_number : ''}
                    </strong>
                    <p className="text-sm">
                      {
                        {
                          missing_pdf: 'Adjuntar PDF de factura',
                          missing_order: 'Sin orden registrada. Adjunta una si corresponde.',
                          adjustable: 'Revisar y confirmar el ajuste de cierre',
                          partial: 'Revisar el saldo por facturar',
                          plan_overdue: 'Fecha prevista superada. Revisar facturación.',
                          plan_soon: 'Preparar la factura de esta cuota',
                          plan_undated: 'Revisar cuota sin fecha prevista',
                          today: 'Vence hoy',
                          soon: 'Vence en ' + a.days + (a.days === 1 ? ' día' : ' días'),
                          overdue:
                            'Vencida hace ' +
                            Math.abs(a.days ?? 0) +
                            (a.days === -1 ? ' día' : ' días'),
                          unbilled: 'Completado sin factura',
                          settled: 'Facturas pagadas. Revisa los PDF y el cierre del folio.',
                        }[a.kind]
                      }
                    </p>
                  </Link>
                ),
              )}
            </section>
          );
        })}
      </div>
    </Dialog>
  );
}

export function DailyTasks({ unbilled }: { unbilled: number }) {
  const alerts = useQuery(options);
  const [kind, setKind] = useState<Alert['kind']>();
  return (
    <section aria-label="Pendientes de hoy" className="card">
      <h2 className="section-title mb-3">Para atender hoy</h2>
      {alerts.error ? (
        <button className="text-link" onClick={() => void alerts.refetch()}>
          No se pudieron consultar los avisos. Reintentar
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {invoiceGroups.map((group) => {
            const total =
              group.kind === 'unbilled'
                ? unbilled
                : alerts.data?.filter((a) => a.kind === group.kind).length;
            if (!total && !['soon', 'today', 'overdue', 'unbilled', 'settled'].includes(group.kind))
              return null;
            const body = (
              <>
                <span
                  className={
                    'text-xl font-bold tabular-nums ' + (total ? group.color : 'text-muted')
                  }
                >
                  {total ?? '…'}
                </span>
                {group.title}
              </>
            );
            const style =
              'flex items-center gap-2 rounded-md bg-surface p-2.5 text-left text-sm font-semibold hover:bg-selected';
            return ['soon', 'today', 'overdue'].includes(group.kind) ? (
              <Link className={style} key={group.kind} to={'/cobranzas?vencimiento=' + group.kind}>
                {body}
              </Link>
            ) : (
              <button
                key={group.kind}
                className={style}
                disabled={!total}
                onClick={() => setKind(group.kind)}
              >
                {body}
              </button>
            );
          })}
        </div>
      )}
      {!alerts.error && (
        <div className="flex flex-wrap gap-x-4">
          {accountGroups.map((group) => {
            const total = alerts.data?.filter((a) => a.kind === group.kind).length;
            return total ? (
              <button
                key={group.kind}
                className={'mt-3 text-sm font-semibold hover:underline ' + group.color}
                onClick={() => setKind(group.kind)}
              >
                {group.title} · {total}
              </button>
            ) : null;
          })}
        </div>
      )}
      {kind && <AlertsDialog kind={kind} close={() => setKind(undefined)} />}
    </section>
  );
}

export function Notifications() {
  const [open, setOpen] = useState(false);
  const alerts = useQuery({ ...options, refetchInterval: 30 * 60000 });
  return (
    <>
      <button
        className="flex items-center gap-1 p-1"
        aria-label="Notificaciones"
        onClick={() => setOpen(true)}
      >
        <Bell size={18} />
        <span className="rounded-full bg-primary px-1.5 text-xs font-bold text-card">
          {alerts.error ? '!' : (alerts.data?.length ?? '…')}
        </span>
      </button>
      {open && <AlertsDialog close={() => setOpen(false)} />}
    </>
  );
}
