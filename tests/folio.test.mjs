import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialDraft,
  equivalentPercent,
  recalculate,
  validateBudget,
  withVat,
} from '../components/projects/budget.ts';
import { defaults, filterInvoices } from '../components/collections/portfolio.ts';
import { downloadName } from '../api/files.ts';
import { dueFrom } from '../components/finance/forms.ts';
import { extractInvoice, extractBudget } from '../utils/extract.ts';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

test('presupuesto automático con partidas jerárquicas, ediciones, recargo fijo y 0%', () => {
  const line = {
    item_number: '1.1',
    unit: 'GL',
    quantity: '1',
    unit_price: '100',
    description: 'Trabajo',
  };
  const draft = recalculate({
    ...initialDraft(),
    details: [{ ...line, item_number: '1', heading: true }, line],
  });
  assert.equal(validateBudget(draft), undefined);
  assert.equal(draft.total_net, '120');
  const next = recalculate({
    ...draft,
    details: [line, { ...line, item_number: '1.10', quantity: '2' }],
  });
  assert.equal(next.total_net, '360');
  assert.equal(recalculate({ ...next, percent: '0' }).total_net, '300');
  assert.equal(recalculate({ ...next, percent: '12,5' }).total_net, '338');
  const fixed = { ...next, percent: null, general_expenses: '10', utilities: '0', details: [line] };
  assert.equal(recalculate(fixed).total_net, '110');
  assert.equal(recalculate({ ...fixed, general_expenses: '0' }).total_net, '100');
  assert.equal(withVat(110), 131);
  assert.ok(validateBudget({ ...draft, details: [] }));
});
test('vencimientos civiles a 30, 60 y 90 días', () => {
  assert.deepEqual(
    [30, 60, 90].map((n) => dueFrom('2026-12-14', n)),
    ['2027-01-13', '2027-02-12', '2027-03-14'],
  );
});
test('una HES no es una orden y el PDF puede informar ceros', () => {
  const rows = (values) => values.map((text, i) => ({ text, y: 500 - i * 14, x: 12 }));
  const data = extractInvoice(
    rows([
      'Factura electrónica N° 300',
      'HES N° 1234',
      'Orden de compra N° 4512',
      'Monto Neto $ 100',
      'IVA 19% $ 19',
      'Total $ 119',
    ]),
  );
  assert.equal(data.purchase_order_number, '4512');
  assert.equal(data.total_amount, '119');
  const budget = extractBudget([
    rows([
      'Total costos $ 100',
      'Gastos generales 0% $ 0',
      'Utilidades 0% $ 0',
      'Total neto $ 100',
    ]),
  ]);
  assert.equal(budget.utilities, '0');
  assert.equal(budget.general_expenses, '0');
});

const samples = process.env.ERP_SAMPLE_DIR;
test(
  'PDF reales externos con dos formatos y copia cedible sin duplicación',
  { skip: !samples },
  async () => {
    const formats = new Set();
    for (const file of readdirSync(samples).filter((f) => /\.pdf$/i.test(f))) {
      const task = getDocument({
        data: new Uint8Array(readFileSync(join(samples, file))),
        verbosity: 0,
        stopAtErrors: true,
      });
      try {
        const doc = await task.promise;
        const first = await doc.getPage(1);
        const page = (await first.getTextContent()).items
          .filter((i) => i.str?.trim())
          .map((i) => ({ text: i.str.trim(), x: i.transform[4], y: i.transform[5] }));
        if (doc.numPages === 2) {
          const i = extractInvoice(page);
          const copy = await (await doc.getPage(2)).getTextContent();
          assert.ok(
            copy.items.some((c) => c.str?.includes(Number(i.total_amount).toLocaleString('es-CL'))),
          );
          // Match the supplied values without storing the original financial data here.
          const hes = i.reference_text.match(/HES\s*N[º°]?\s*(\d+)/i)?.[1];
          const values = [
            i.sii_number,
            i.sheet,
            i.issue_date,
            i.net_amount,
            i.iva_amount,
            i.total_amount,
            hes,
          ];
          assert.equal(
            createHash('sha256').update(values.join('|')).digest('hex'),
            '148a22a4122437c424107c07274cf9e4ec5163c7b50d006d67767b3ce2cc15f9',
          );
          assert.ok(i.rut && i.customer && i.payment_method.toLowerCase() === 'crédito');
          assert.ok(!i.purchase_order_number);
          formats.add('SII');
        } else {
          const b = extractBudget([page]);
          assert.ok(b.sheet && b.title && b.date && b.prepared_by);
          const draft = recalculate({ ...initialDraft(), ...b, percent: null });
          assert.ok(!validateBudget(draft));
          assert.ok(draft.total_cost === b.total_cost && draft.total_net === b.total_net);
          assert.ok(
            b.details.every(
              (x) =>
                x.heading ||
                (x.description.length > 40 &&
                  Number(x.source_total) === Number(x.quantity) * Number(x.unit_price)),
            ),
          );
          formats.add(b.details.map((x) => x.item_number).join(','));
        }
      } finally {
        await task.destroy();
      }
    }
    assert.deepEqual(formats, new Set(['1,2,3,4', '1,1.1,1.2', 'SII']));
  },
);

test('informa si el PDF desapareció o si el almacenamiento no responde', async () => {
  const { getApiErrorMessage } = await import('../api/erpApi.ts');
  const message = (status, message) =>
    getApiErrorMessage({
      isAxiosError: true,
      config: { url: '/projects/id' },
      response: { status, data: { message } },
    });
  assert.match(message(400, 'Paid project invoice PDF unavailable'), /Falta un PDF/);
  assert.match(message(503, 'Document storage unavailable'), /comprobar el almacenamiento/);
});

test('el recargo inicial es 20 %, acepta 0 y conserva el desglose original en ambos modos', () => {
  const draft = initialDraft();
  assert.equal(draft.percent, '20');
  const row = {
    item_number: '1',
    quantity: '1',
    unit_price: '100000',
    unit: 'GL',
    description: 'Servicio',
  };
  const fixed = recalculate({
    ...draft,
    details: [row],
    percent: null,
    general_expenses: '10000',
    utilities: '5000',
  });
  assert.equal(equivalentPercent(fixed), '15');
  const rate = recalculate({ ...fixed, percent: equivalentPercent(fixed) });
  assert.equal(rate.general_expenses, '10000');
  assert.equal(rate.utilities, '5000');
  assert.equal(rate.total_net, '115000');
  assert.equal(recalculate({ ...rate, percent: '0' }).total_net, '100000');
  assert.equal(equivalentPercent({ ...fixed, total_cost: '0' }), null);
  assert.match(validateBudget({ ...fixed, general_expenses: '' }), /monto fijo/);
  assert.match(
    validateBudget({ ...fixed, details: [{ ...row, unit_price: '' }] }),
    /precio unitario/,
  );
});
test('los vencimientos usan días civiles y los próximos siete no incluyen hoy', () => {
  const items = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-07', '2027-01-08'].map(
    (due_date, i) => ({ due_date, is_overdue: i === 0 }),
  );
  const match = (status) =>
    filterInvoices(items, { ...defaults, status }, '2026-12-31').map((v) => v.due_date);
  assert.deepEqual(match('overdue'), ['2026-12-30']);
  assert.deepEqual(match('today'), ['2026-12-31']);
  assert.deepEqual(match('soon'), ['2027-01-01', '2027-01-07']);
  assert.equal(match('current').length, 4);
  assert.equal(match('all').length, 5);
});
test('los nombres de descarga solo contienen un nombre válido para Windows y la extensión del contenido', () => {
  assert.equal(downloadName('Folio-7_Factura-93', 'application/pdf'), 'Folio-7_Factura-93.pdf');
  assert.equal(downloadName('COM1', 'image/jpeg'), 'Documento.jpg');
  assert.match(downloadName('../archivo: prueba|.exe', 'image/png'), /^[a-zA-Z0-9_-]+\.png$/);
});

test('un cambio en el folio o en finanzas invalida períodos, avisos, cartera y fichas de la sesión', async () => {
  const { QueryClient } = await import('@tanstack/react-query');
  const { refreshFinance } = await import('../components/finance/actions.ts');
  const { refreshProjects } = await import('../api/projects.ts');
  const keys = [
    ['reports', 'dashboard', '2026-01'],
    ['reports', 'dashboard', '2026-02'],
    ['reports', 'notifications'],
    ['reports', 'collections'],
    ['reports', 'project', 'id'],
    ['projects', 'board', 'COMPLETED', ''],
    ['projects', 'table', '', '', 0],
    ['projects', 'detail', 'id'],
    ['projects', 'detail', '123'],
    ['invoices', undefined, 'PAID', 0],
    ['materials', 'documents', 'id', '', 0],
  ];
  for (const refresh of [refreshProjects, refreshFinance]) {
    const cache = new QueryClient();
    const queries = refresh === refreshFinance ? [...keys, ['debts', 'pending']] : keys;
    for (const key of queries) cache.setQueryData(key, {});
    refresh(cache);
    for (const key of queries) assert.ok(cache.getQueryState(key).isInvalidated);
    cache.clear();
  }
});
