import type { Alert } from '../../api/notifications';
import { serviceNames } from '../../types/debt.types.ts';

export const labels: Record<Alert['kind'], string> = {
  overdue: 'Factura vencida',
  today: 'Factura vence hoy',
  soon: 'Próximo vencimiento',
  link_order: 'Vincular OC',
  missing_order: 'Solicitar OC',
  partial: 'Saldo por facturar',
  unbilled: 'Por facturar',
  missing_pdf: 'Adjuntar PDF',
  excess: 'Revisar exceso de facturación',
  plan_overdue: 'Fecha prevista superada',
  plan_soon: 'Preparar factura',
  plan_undated: 'Por facturar · Cuota sin fecha prevista',
  settled: 'Cerrar folio',
  adjustable: 'Cerrar con ajuste',
  account_overdue: 'Cuenta vencida',
  account_today: 'Cuenta para hoy',
  account_soon: 'Próxima cuenta por pagar',
  account_missing: 'Registrar cuenta mensual',
};
export function priority(a: Alert) {
  if (['overdue', 'today', 'account_overdue', 'account_today', 'excess'].includes(a.kind)) return 0;
  if (['missing_order', 'plan_overdue', 'account_missing', 'soon', 'account_soon'].includes(a.kind))
    return 1;
  return 2;
}
export function identity(a: Alert) {
  if (a.account)
    return [
      'Cuenta por pagar',
      serviceNames[a.account.service_type],
      a.account.provider,
      a.account.account_number,
      a.account.period,
    ]
      .filter(Boolean)
      .join(' · ');
  return 'Folio ' + (a.commercial_sheet ?? a.sheet);
}
export function subject(a: Alert) {
  return [
    identity(a),
    a.sii_number && 'Factura N.º ' + a.sii_number,
    a.installment && 'Cuota ' + a.installment,
    labels[a.kind],
  ]
    .filter(Boolean)
    .join(' · ');
}
export function groupAlerts(rows: Alert[]) {
  const groups = new Map<string, Alert[]>();
  for (const a of [...rows].sort(
    (a, b) =>
      priority(a) - priority(b) ||
      (a.days ?? Infinity) - (b.days ?? Infinity) ||
      (a.sheet ?? 0) - (b.sheet ?? 0),
  )) {
    const group = groups.get(a.id);
    if (group) group.push(a);
    else groups.set(a.id, [a]);
  }
  return [...groups.values()];
}
