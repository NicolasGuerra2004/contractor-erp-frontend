import { santiagoToday } from '../../utils/values';
import { ArrowUpRight, Eye, MailPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CollectionItem } from '../../api/reports';
import { formatRut } from '../clients/rut';
import { money, dueDate, quantity } from '../dashboard/format';
import { Contact, type Open } from './FollowUp';
import { paymentName, type ClientBalance } from './portfolio';
import { projectFolio } from '../../types/project.types';

function Amount({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <td
      data-label={label}
      className={'text-right font-mono tabular-nums ' + (highlight ? 'font-bold text-primary' : '')}
    >
      {money(value)}
    </td>
  );
}

export function InvoiceTable({ items, open }: { items: CollectionItem[]; open: Open }) {
  return (
    <table className="collection-table" aria-label="Facturas por cobrar">
      <thead className="table-head">
        <tr>
          <th scope="col">Cliente y folio</th>
          <th scope="col" className="w-[11%]">
            Factura y OC
          </th>
          <th scope="col" className="w-[10%]">
            Emisión
            <br />
            Vencimiento
          </th>
          <th scope="col" className="w-[10%] text-right">
            Neto
          </th>
          <th scope="col" className="w-[9%] text-right">
            IVA
          </th>
          <th scope="col" className="w-[11%] text-right">
            Total
          </th>
          <th scope="col" className="w-[12%] text-center">
            Situación
          </th>
          <th scope="col" className="w-44 text-right">
            Acciones
          </th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.invoice_id}>
            <td className="col-span-3">
              <div className="flex flex-wrap items-center gap-x-1.5">
                <strong className="text-body">{item.client.name}</strong>
                <Link
                  className="text-link"
                  to={'/folios/detalle/' + item.project.id}
                  title={item.project.title}
                >
                  {projectFolio(item.project)}
                  <ArrowUpRight size={13} aria-hidden />
                </Link>
              </div>
              <Contact email={item.client.email} />
            </td>
            <td>
              <button
                type="button"
                className="text-link text-left"
                onClick={() => open('detail', item)}
              >
                {item.sii_number == null ? 'Sin número SII' : 'N.º ' + item.sii_number}
              </button>
              <p className="text-caption text-muted">
                {item.purchase_order_number ? 'Orden ' + item.purchase_order_number : 'Sin OC'}
              </p>
              <span className="text-caption text-muted">{paymentName(item)}</span>
            </td>
            <td data-label="Emisión / vence" className="font-mono text-caption">
              <p className="text-muted">{dueDate(item.issue_date)}</p>
              <strong>{dueDate(item.due_date)}</strong>
            </td>
            <Amount label="Neto" value={item.net_amount} />
            <Amount label="IVA" value={item.iva_amount} />
            <Amount label="Total con IVA" value={item.total_amount} highlight />
            <td className="col-start-3 row-start-2 text-center">
              {item.is_overdue ? (
                <span
                  className={
                    'inline-block rounded px-1 py-1 text-caption font-semibold ' +
                    (item.days_overdue <= 30
                      ? 'bg-warning-bg text-warning'
                      : 'bg-error-bg text-error')
                  }
                >
                  Vencida
                  <span className="block">{quantity(item.days_overdue, 'día')} de atraso</span>
                </span>
              ) : (
                <span className="inline-block rounded bg-soft px-2 py-1 text-caption font-semibold text-primary">
                  {item.due_date.slice(0, 10) === santiagoToday() ? 'Vence hoy' : 'En plazo'}
                </span>
              )}
            </td>
            <td className="col-span-3">
              <div className="flex items-center justify-end gap-1 max-xl:flex-wrap max-xl:justify-between">
                <button
                  className="icon-btn text-primary xl:size-7 max-xl:flex max-xl:w-auto max-xl:gap-1"
                  title="Ver factura y documento"
                  aria-label="Ver factura y documento"
                  onClick={() => open('detail', item)}
                >
                  <Eye size={16} />
                  <span className="xl:hidden">Detalle</span>
                </button>
                <button
                  className="icon-btn text-primary xl:size-7 max-xl:flex max-xl:w-auto max-xl:gap-1"
                  aria-label="Preparar recordatorio"
                  title="Preparar recordatorio"
                  onClick={() => open('reminder', item)}
                >
                  <MailPlus size={16} />
                  <span className="xl:hidden">Recordatorio</span>
                </button>
                <button
                  className="btn whitespace-nowrap px-1.5 text-xs"
                  aria-label="Registrar pago"
                  onClick={() => open('pay', item)}
                >
                  <span className="hidden min-[380px]:inline">Registrar pago</span>
                  <span className="min-[380px]:hidden">Pago</span>
                </button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ClientTable({
  clients,
  choose,
}: {
  clients: ClientBalance[];
  choose: (id: string) => void;
}) {
  return (
    <table className="collection-table" aria-label="Cobranzas por cliente">
      <thead className="table-head">
        <tr>
          <th scope="col">Cliente y RUT</th>
          <th scope="col" className="w-[22%]">
            Correo
          </th>
          <th scope="col" className="w-[10%] text-right">
            Pendientes
          </th>
          <th scope="col" className="w-[9%] text-right">
            Vencidas
          </th>
          <th scope="col" className="w-[12%] text-right">
            Total pendiente
          </th>
          <th scope="col" className="w-[12%] text-right">
            Total vencido
          </th>
          <th scope="col" className="w-[10%] text-right">
            Mayor atraso
          </th>
          <th scope="col" className="w-28 text-right">
            Acciones
          </th>
        </tr>
      </thead>
      <tbody>
        {clients.map(({ client, pending, overdue, total, overdueTotal, maxDays }) => (
          <tr key={client.id}>
            <td className="col-span-3">
              <strong className="text-body">{client.name}</strong>
              <p className="font-mono text-muted">{formatRut(client.rut)}</p>
            </td>
            <td className="col-span-3">
              <Contact email={client.email} />
            </td>
            <td className="text-right font-mono" data-label="Pendientes">
              {pending}
            </td>
            <td className="text-right font-mono" data-label="Vencidas">
              {overdue}
            </td>
            <Amount label="Pendiente" value={total} highlight />
            <td
              className={'text-right font-mono ' + (overdueTotal ? 'text-error' : '')}
              data-label="Vencido"
            >
              {money(overdueTotal)}
            </td>
            <td className="text-right" data-label="Mayor atraso">
              {quantity(maxDays, 'día')}
            </td>
            <td className="text-right">
              <button className="text-link" onClick={() => choose(client.id)}>
                Ver facturas <ArrowUpRight size={14} />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
