import { paymentLabel } from '../projects/budget.ts';
import { santiagoToday } from '../../utils/values.ts';
import type { CollectionItem } from '../../api/reports';
import type { InvoiceDetail } from '../../api/invoices';
import type { Amounts } from '../../types/finance.types';
import { compactRut, formatRut } from '../clients/rut.ts';
import { dueDate, money, quantity } from '../dashboard/format.ts';
import { projectFolio } from '../../types/project.types.ts';

export const ages = [
  { label: 'Dentro del plazo', max: 0, color: 'bg-primary' },
  { label: '1 a 30 días', max: 30, color: 'bg-amber-600' },
  { label: '31 a 60 días', max: 60, color: 'bg-red-500' },
  { label: '61 a 90 días', max: 90, color: 'bg-error' },
  { label: 'Más de 90 días', max: Infinity, color: 'bg-red-900' },
];

export const orders = {
  due: 'Vencimiento más próximo',
  latest: 'Vencimiento más lejano',
  oldest: 'Mayor atraso',
  recent: 'Menor atraso',
  largest: 'Mayor monto',
  smallest: 'Menor monto',
};
export type Filters = {
  search: string;
  client: string;
  status: 'all' | 'overdue' | 'current' | 'today' | 'soon';
  order: keyof typeof orders;
  age?: number;
};
export const defaults: Filters = { search: '', client: '', status: 'all', order: 'due' };

function normalize(value: string) {
  return value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function matchClient(client: CollectionItem['client'], search: string) {
  const term = normalize(search);
  const rut = compactRut(term);
  return (
    normalize(client.name).includes(term) ||
    (!!rut && compactRut(client.rut).includes(rut)) ||
    normalize(client.email ?? '').includes(term)
  );
}

function bucket(days: number) {
  return ages.findIndex((group) => days <= group.max);
}

export function byAge(items: CollectionItem[]) {
  const result = ages.map((group) => ({ ...group, count: 0, total: 0 }));
  for (const item of items) {
    const group = result[bucket(item.days_overdue)];
    group.count++;
    group.total += item.total_amount;
  }
  return result;
}

export function filterInvoices(items: CollectionItem[], filters: Filters, today = santiagoToday()) {
  const term = normalize(filters.search);
  const day = Date.parse(today);
  const matches = items.filter((i) => {
    const days = (Date.parse(i.due_date.slice(0, 10)) - day) / 86400000;
    if (filters.status === 'today' && days !== 0) return false;
    if (filters.status === 'soon' && !(days >= 1 && days <= 7)) return false;
    if (
      (filters.status === 'overdue' && !i.is_overdue) ||
      (filters.status === 'current' && i.is_overdue)
    )
      return false;
    if (filters.client && filters.client !== i.client.id) return false;
    if (filters.age !== undefined && bucket(i.days_overdue) !== filters.age) return false;
    if (/^#\d+(?:-\d+)?$/.test(term))
      return projectFolio(i.project).includes(term.slice(1));
    return (
      !term ||
      matchClient(i.client, term) ||
      projectFolio(i.project).toLocaleLowerCase().includes(term) ||
      normalize(i.project.title).includes(term) ||
      String(i.sii_number ?? '').includes(term) ||
      normalize(i.purchase_order_number ?? '').includes(term)
    );
  });
  return matches.sort((a, b) => {
    const due = a.due_date.localeCompare(b.due_date);
    switch (filters.order) {
      case 'latest':
        return -due;
      case 'oldest':
        return b.days_overdue - a.days_overdue || due;
      case 'recent':
        return a.days_overdue - b.days_overdue || due;
      case 'largest':
        return b.total_amount - a.total_amount || due;
      case 'smallest':
        return a.total_amount - b.total_amount || due;
      default:
        return due;
    }
  });
}

export function totals(items: Amounts[]) {
  return items.reduce(
    (sum, i) => ({
      net: sum.net + i.net_amount,
      iva: sum.iva + i.iva_amount,
      total: sum.total + i.total_amount,
    }),
    { net: 0, iva: 0, total: 0 },
  );
}

export interface ClientBalance {
  client: CollectionItem['client'];
  pending: number;
  overdue: number;
  total: number;
  overdueTotal: number;
  maxDays: number;
}
export function byClient(items: CollectionItem[]) {
  const clients = new Map<string, ClientBalance>();
  for (const i of items) {
    const entry = clients.get(i.client.id) ?? {
      client: i.client,
      pending: 0,
      overdue: 0,
      total: 0,
      overdueTotal: 0,
      maxDays: 0,
    };
    entry.pending++;
    entry.total += i.total_amount;
    if (i.is_overdue) {
      entry.overdue++;
      entry.overdueTotal += i.total_amount;
      entry.maxDays = Math.max(entry.maxDays, i.days_overdue);
    }
    clients.set(i.client.id, entry);
  }
  return [...clients.values()].sort((a, b) => b.overdueTotal - a.overdueTotal || b.total - a.total);
}

export function sameInvoice(item: CollectionItem, invoice: InvoiceDetail) {
  return (
    invoice.status === 'PENDING' &&
    !invoice.is_draft &&
    item.version === invoice.version &&
    item.invoice_id === invoice.id &&
    item.project.id === invoice.project.id &&
    item.client.id === invoice.project.client.id &&
    item.sii_number === invoice.sii_number &&
    item.installment_number === invoice.installment_number &&
    item.purchase_order_number === invoice.purchase_order_number &&
    item.net_amount === invoice.net_amount &&
    item.iva_amount === invoice.iva_amount &&
    item.total_amount === invoice.total_amount &&
    item.issue_date.slice(0, 10) === invoice.issue_date.slice(0, 10) &&
    item.due_date.slice(0, 10) === invoice.due_date.slice(0, 10)
  );
}

export function paymentName(item: CollectionItem) {
  return paymentLabel(item.project.payment_modality, item.installment_number);
}

export function invoiceName(item: CollectionItem) {
  return item.sii_number == null ? 'Factura sin número SII' : 'Factura N.º ' + item.sii_number;
}
export function invoiceText(item: CollectionItem) {
  return [
    item.client.name + ' · RUT ' + formatRut(item.client.rut),
    'Folio ' + projectFolio(item.project) + ' · ' + item.project.title,
    invoiceName(item) + ' · ' + paymentName(item),
    item.purchase_order_number && 'Orden de compra ' + item.purchase_order_number,
    'Emisión ' + dueDate(item.issue_date) + ' · Vencimiento ' + dueDate(item.due_date),
    'Neto ' +
      money(item.net_amount) +
      ' · IVA ' +
      money(item.iva_amount) +
      ' · Total ' +
      money(item.total_amount) +
      ' CLP',
    item.is_overdue ? quantity(item.days_overdue, 'día') + ' de atraso' : 'Dentro del plazo',
  ]
    .filter(Boolean)
    .join('\n');
}

export function makeReminder(item: CollectionItem) {
  const reference =
    item.sii_number == null
      ? 'la factura de la cuota ' + item.installment_number
      : 'la factura N.º ' + item.sii_number;
  const project = 'folio ' + projectFolio(item.project) + ' · ' + item.project.title;
  const order = item.purchase_order_number
    ? ' (orden de compra ' + item.purchase_order_number + ')'
    : '';
  const date = dueDate(item.due_date);
  const timing = item.is_overdue
    ? 'La factura venció el ' +
      date +
      ' y registra ' +
      quantity(item.days_overdue, 'día') +
      ' de atraso.'
    : 'La fecha de vencimiento es el ' + date + '.';
  return {
    subject:
      'Seguimiento de ' +
      (item.sii_number == null ? 'pago' : 'factura N.º ' + item.sii_number) +
      ' · Folio #' +
      projectFolio(item.project),
    body: [
      'Estimado equipo de ' + item.client.name + ',',
      'Junto con saludar, quisiera consultar por ' +
        reference +
        ' correspondiente al ' +
        project +
        order +
        ', por un total de ' +
        money(item.total_amount) +
        ' CLP. ' +
        timing,
      item.is_overdue
        ? 'Agradecería que pudieran confirmar el estado del pago y la fecha prevista de regularización.'
        : 'Agradecería que pudieran confirmar la recepción de la factura y la fecha prevista de pago.',
      'Saludos cordiales.',
    ].join('\n\n'),
  };
}

export function mailto(email: string | null | undefined, subject: string, body: string) {
  if (!email?.trim() || /[\r\n]/.test(email)) return undefined;
  const address = encodeURIComponent(email.trim()).replace('%40', '@');
  return (
    'mailto:' +
    address +
    '?subject=' +
    encodeURIComponent(subject.replace(/[\r\n]+/g, ' ')) +
    '&body=' +
    encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))
  );
}
