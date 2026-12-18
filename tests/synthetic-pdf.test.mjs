import assert from 'node:assert/strict';
import test from 'node:test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { syntheticPdfs } from './synthetic-pdf.mjs';
import { extractBudget, extractInvoice } from '../utils/extract.ts';

test('PDF.js reads both budget layouts and only the original invoice copy', async () => {
  for (const [index, bytes] of syntheticPdfs.entries()) {
    const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
    try {
      const doc = await task.promise;
      const page = (await (await doc.getPage(1)).getTextContent()).items
        .filter((i) => i.str?.trim())
        .map((i) => ({ x: i.transform[4], y: i.transform[5], width: i.width, text: i.str }));
      if (index < 2) {
        const b = extractBudget([page]);
        assert.deepEqual(
          [b.sheet, b.date, b.total_cost, b.general_expenses, b.utilities, b.total_net],
          index
            ? ['4717', '2026-09-25', '500000', '50000', '50000', '600000']
            : ['4855', '2026-11-12', '203000', '20300', '20300', '243600'],
        );
        assert.equal(b.details.filter((i) => !i.heading).length, index ? 2 : 4);
        assert.equal(
          b.details.reduce((sum, i) => sum + Number(i.unit_price), 0),
          Number(b.total_cost),
        );
        if (index)
          assert.deepEqual(
            b.details.map((i) => i.item_number),
            ['1', '1.1', '1.2'],
          );
      } else {
        assert.equal(doc.numPages, 2);
        const i = extractInvoice(page);
        assert.deepEqual(
          [
            i.sii_number,
            i.issue_date,
            i.sheet,
            i.installment_number,
            i.purchase_order_number,
            i.net_amount,
            i.iva_amount,
            i.total_amount,
          ],
          ['181', '2026-08-05', '4454', 1, '210402', '671200', '127528', '798728'],
        );
      }
    } finally {
      await task.destroy();
    }
  }
});
test('labels, coordinates and ambiguous input', () => {
  const rows = (values) => values.map((text, i) => ({ x: 10, y: 300 - i * 10, text }));
  for (const label of ['O.C.', 'OC', 'Orden de compra', 'Orden Compra']) {
    const result = extractInvoice([
      ...rows([label + ' N° 210402', 'Cotización 4454-2', 'Monto Neto $ 671.']),
      { x: 170, y: 282, text: '200' },
    ]);
    assert.equal(result.purchase_order_number, '210402');
    assert.equal(result.sheet, '4454-2');
    assert.equal(result.net_amount, '671200');
  }
  const ambiguous = extractInvoice(
    rows(['Cot. 4454', 'Folio 4455', 'Total $100', 'Total $200', 'Fecha de emisión: 31/02/2026']),
  );
  assert.equal(ambiguous.sheet + ambiguous.issue_date + ambiguous.total_amount, '');
  assert.equal(ambiguous.warnings.length, 3);
  const conflict = extractBudget([
    rows(['Folio 4717', 'Folio 4855', 'Fecha: 31-11-2026', 'Total neto $100', 'Total neto $200']),
  ]);
  assert.equal(conflict.sheet + conflict.total_net + conflict.date, '');
  assert.equal(conflict.warnings.length, 3);
  assert.equal(extractInvoice(rows(['Presu\u200bpuesto ４４５４'])).sheet, '4454');
});
