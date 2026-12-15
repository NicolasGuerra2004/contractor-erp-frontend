import assert from 'node:assert/strict';
import test from 'node:test';
import {
  byAge,
  byClient,
  defaults,
  filterInvoices,
  invoiceText,
  mailto,
  makeReminder,
  sameInvoice,
  totals,
} from '../components/collections/portfolio.ts';

const client = {
  id: 'c1',
  name: 'Constructora Pacífico',
  rut: '76000006-K',
  email: 'pagos+obra@example.com',
};
const invoice = {
  invoice_id: 'i1',
  version: 3,
  sii_number: 1084,
  purchase_order_number: 'OC-1484',
  installment_number: 1,
  issue_date: '2026-10-01',
  due_date: '2026-10-31',
  is_overdue: true,
  days_overdue: 44,
  net_amount: 100000,
  iva_amount: 19000,
  total_amount: 119000,
  project: { id: 'p1', sheet: 101, title: 'Montaje eléctrico' },
  client,
};
const today = {
  ...invoice,
  invoice_id: 'i2',
  sii_number: null,
  purchase_order_number: null,
  project: { id: 'p2', sheet: 102, title: 'Red de agua' },
  is_overdue: false,
  days_overdue: 0,
  net_amount: 20000,
  iva_amount: 3800,
  total_amount: 23800,
  issue_date: '2026-11-14',
  due_date: '2026-12-14',
};
const other = {
  ...invoice,
  invoice_id: 'i3',
  sii_number: 1101,
  purchase_order_number: 'OC-2000',
  client: { id: 'c2', name: client.name, rut: '12345678-5', email: null },
  project: { id: 'p3', sheet: 103, title: 'Pintura' },
  due_date: '2026-12-13',
  days_overdue: 1,
  net_amount: 200000,
  iva_amount: 38000,
  total_amount: 238000,
};
const data = [other, today, invoice];
const filter = (patch) => filterInvoices(data, { ...defaults, ...patch });

test('antigüedad incluye cada extremo una sola vez y usa los días del reporte', () => {
  const items = [0, 1, 30, 31, 60, 61, 90, 91, 300].map((days_overdue) => ({
    ...invoice,
    days_overdue,
    is_overdue: days_overdue > 0,
  }));
  const bands = byAge(items);
  assert.deepEqual(
    bands.map((b) => b.count),
    [1, 2, 2, 2, 2],
  );
  for (const [age, group] of bands.entries()) {
    const matching = filterInvoices(items, { ...defaults, age });
    assert.equal(matching.length, group.count);
    assert.equal(totals(matching).total, group.total);
  }
  assert.deepEqual(filter({ status: 'current' }), [today]);
  assert.deepEqual(filter({ status: 'overdue' }), [invoice, other]);
});

test('agrupa por identificador de cliente en varios folios y separa homónimos', () => {
  const groups = byClient(data);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].client.id, 'c2');
  assert.deepEqual(groups[1], {
    client,
    pending: 2,
    overdue: 1,
    total: 142800,
    overdueTotal: 119000,
    maxDays: 44,
  });
  assert.equal(byClient([today])[0].maxDays, 0);
  assert.deepEqual(byClient([]), []);
});

test('búsqueda local por RUT, nombre, correo, folio, SII y OC combinada con otros filtros', () => {
  for (const search of ['76.000.006-k', '76000006K', 'pagos+obra'])
    assert.deepEqual(filter({ search }), [invoice, today]);
  assert.equal(filter({ search: '  PACIFICO ' }).length, 3);
  for (const search of ['#101', '1084', 'oc-1484', 'electrico'])
    assert.deepEqual(filter({ search }), [invoice]);
  assert.deepEqual(filter({ client: 'c1', status: 'overdue', search: 'pacifico' }), [invoice]);
  assert.deepEqual(filter({ client: 'c2', search: '1084' }), []);
  assert.deepEqual(filter({ search: 'null' }), []);
});

test('los seis órdenes son locales y mantienen intacta la colección', () => {
  const orders = {
    due: 'i1 i3 i2',
    latest: 'i2 i3 i1',
    oldest: 'i1 i3 i2',
    recent: 'i2 i3 i1',
    largest: 'i3 i1 i2',
    smallest: 'i2 i1 i3',
  };
  for (const [order, expected] of Object.entries(orders))
    assert.equal(
      filter({ order })
        .map((i) => i.invoice_id)
        .join(' '),
      expected,
    );
  assert.deepEqual(data, [other, today, invoice]);
});

test('suma neto, IVA y total de toda la selección, también sin SII', () => {
  assert.deepEqual(totals(filter({ client: 'c1' })), { net: 120000, iva: 22800, total: 142800 });
  assert.deepEqual(totals(data), { net: 320000, iva: 60800, total: 380800 });
  assert.deepEqual(totals([]), { net: 0, iva: 0, total: 0 });
});

test('un borrador distingue el vencimiento de hoy y omite los datos desconocidos', () => {
  const draft = makeReminder(today);
  assert.match(draft.body, /14-12-2026/);
  assert.match(draft.body, /cuota 1/);
  assert.doesNotMatch(
    draft.subject + draft.body,
    /atraso|venció|mora|regularización|N.º|orden de compra|null|undefined/i,
  );
  assert.match(invoiceText(today), /sin número SII/);
  assert.match(makeReminder(invoice).subject, /1084/);
  assert.match(makeReminder(invoice).body, /44 días de atraso/);
  assert.match(makeReminder(other).body, /1 día de atraso/);
  assert.match(invoiceText(invoice), /OC-1484/);
  assert.match(invoiceText(invoice), /\$119\.000/);
});

test('mailto conserva los caracteres especiales del texto editado sin añadir destinatarios', () => {
  const href = mailto(
    client.email,
    'Folio #101 & obra' + '\n' + 'CC: otro',
    '¿Recibido?\nGracias + saludos & #1',
  );
  const uri = new URL(href);
  assert.equal(uri.protocol, 'mailto:');
  assert.equal(decodeURIComponent(uri.pathname), client.email);
  assert.deepEqual([...uri.searchParams.keys()], ['subject', 'body']);
  assert.equal(uri.searchParams.get('subject'), 'Folio #101 & obra CC: otro');
  assert.equal(uri.searchParams.get('body'), '¿Recibido?\r\nGracias + saludos & #1');
  for (const email of [undefined, null, '  ', 'a@b.cl\ncc:b@b.cl'])
    assert.equal(mailto(email, 'a', 'b'), undefined);
});

test('antes de pagar se comprueban titular, estado, documento, fechas e importes vigentes', () => {
  const stored = {
    ...invoice,
    id: invoice.invoice_id,
    status: 'PENDING',
    project: { ...invoice.project, client },
  };
  assert.ok(sameInvoice(invoice, stored));
  for (const patch of [
    { id: 'otro' },
    { version: 4 },
    { is_draft: true },
    { status: 'PAID' },
    { status: 'CANCELLED' },
    { project: { ...stored.project, id: 'p2' } },
    { project: { ...stored.project, client: other.client } },
    { net_amount: 99999 },
    { iva_amount: 19001 },
    { total_amount: 120000 },
    { issue_date: '2026-09-30' },
    { due_date: '2026-11-01' },
    { installment_number: 2 },
    { sii_number: 1085 },
    { purchase_order_number: 'CAMBIO' },
  ])
    assert.equal(sameInvoice(invoice, { ...stored, ...patch }), false);
});
