import assert from 'node:assert/strict';
import test from 'node:test';
import { extractBudget, extractInvoice } from '../utils/extract.ts';
import {
  initialDraft,
  recalculate,
  validateBudget,
  projectInput,
} from '../components/projects/budget.ts';
import { pdf } from './synthetic-pdf.mjs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function read(pages) {
  const task = getDocument({ data: new Uint8Array(pdf(pages)), verbosity: 0 });
  try {
    const doc = await task.promise;
    return await Promise.all(
      pages.map(async (_, i) =>
        (await (await doc.getPage(i + 1)).getTextContent()).items
          .filter((c) => c.str?.trim())
          .map((c) => ({ text: c.str, x: c.transform[4], y: c.transform[5], width: c.width })),
      ),
    );
  } finally {
    await task.destroy();
  }
}
const columns = (...texts) => texts.map((s, i) => [[50, 95, 315, 372, 430, 513][i], s]);
const head = columns('ITEM', 'Descripción', 'UNIDAD', 'Cant.', 'Precio', 'TOTAL');
const first = columns('1', 'Pintura', 'M²', '2,5', '128.000', '320.000');
const second = columns('2', 'Montaje', 'UNI', '1', '180.000', '180.000');
test('La descripción multilínea queda en la partida correcta, incluso después de un subtítulo', () => {
  const header = head.map(([x, text]) => ({ x, y: 600, text }));
  const cells = (y, values) => values.map(([x, text]) => ({ x, y, text }));
  const b = extractBudget([
    [
      ...header,
      ...cells(570, columns('1', 'Trabajos')),
      ...cells(546, [[95, 'Preparación y']]),
      ...cells(540, columns('1.1', 'Pintura', 'GL', '1', '320000', '320000')),
      ...cells(525, [[95, 'de muros']]),
      ...cells(510, columns('1.2', 'Montaje', 'UNI', '1', '180000', '180000')),
    ],
  ]);
  assert.deepEqual(
    b.details.map((i) => i.description),
    ['Trabajos', 'Preparación y Pintura de muros', 'Montaje'],
  );
});
const totals = [
  'Costo directo $500.000',
  'Gastos generales 10% $50.000',
  'Utilidad 10% $50.000',
  'TOTAL NETO $600.000',
  'IVA 19% $114.000',
  'TOTAL $714.000',
];
for (const variant of ['UN.', 'N°', 'NETO'])
  test('4717 ' + variant, async () => {
    const header = head.map(([x, s]) => [
      x,
      s === (variant === 'UN.' ? 'UNIDAD' : 'ITEM') && variant !== 'NETO' ? variant : s,
    ]);
    const b = extractBudget(
      await read([
        [
          'Folio 4717',
          header,
          first,
          second,
          ...totals.map((s) => (variant === 'NETO' ? s.replace('TOTAL NETO', 'NETO') : s)),
        ],
      ]),
    );
    assert.deepEqual(
      b.details.map((i) => i.source_total),
      ['320000', '180000'],
    );
    assert.equal(b.total_net, '600000');
    assert.equal(b.gross, '714000');
  });
test('4717 rows across pages and late client evidence', async () => {
  const b = extractBudget(
    await read([
      ['Folio 4717', head, first, second.slice(0, 2)],
      [head, second.slice(2), [[95, 'y pruebas']], ...totals],
      [
        'Inmueble: Torre Sur',
        'Cliente: Empresa Prueba',
        'RUT: 12.345.678-5',
        'Realizado por: Prueba',
      ],
    ]),
  );
  assert.equal(b.work_place, 'Torre Sur');
  assert.equal(b.customer, 'Empresa Prueba');
  assert.equal(b.rut, '12.345.678-5');
  assert.equal(b.details[1].source_total, '180000');
  assert.match(b.details[1].description, /pruebas/);
});
test('181 complementary invoice pages and cedible copy', async () => {
  const a = [
    'Factura electrónica N° 181',
    'Cotización de obra 4454',
    'Cuota 1 de 3',
    'N° Descripción Cantidad',
  ];
  const b = [
    'Orden de compra número 210402',
    'Neto $671.200',
    'IVA 19% $127.528',
    'Total $798.728',
  ];
  for (const pages of [
    [a, b],
    [
      [...a, ...b],
      [...a, ...b, 'CEDIBLE'],
    ],
  ]) {
    const i = extractInvoice(await read(pages));
    assert.deepEqual(
      [
        i.sii_number,
        i.sheet,
        i.purchase_order_number,
        i.installment_number,
        i.net_amount,
        i.iva_amount,
        i.total_amount,
      ],
      ['181', '4454', '210402', 1, '671200', '127528', '798728'],
    );
  }
  const mixed = extractInvoice(await read([a, ['Factura electrónica N° 182', ...b]]));
  assert.equal(mixed.sii_number, '');
  assert.equal(mixed.total_amount, '');
  assert.match(mixed.warnings.join(' '), /facturas/);
});
test('Recargo cero, recargo agrupado y revisión de partidas', async () => {
  for (const [fees, percent, net] of [
    [['Gastos generales 0%', 'Utilidad 0%'], '0', '500000'],
    [['GG + U 20%'], '20', '600000'],
  ]) {
    const b = extractBudget(
      await read([[head, first, second, totals[0], ...fees, 'NETO $' + net]]),
    );
    assert.equal(b.percent, percent);
    assert.equal(Number(b.general_expenses) + Number(b.utilities), Number(net) - 500000);
  }
  const b = extractBudget(
    await read([
      [head, first, first, columns('3', 'Ajuste', 'XX', '2', '90.000', '170.000'), ...totals],
    ]),
  );
  assert.equal(b.details[2].unit, '');
  for (const problem of [/repetida/, /secuencia/, /unidad/, /no suman/, /Pág. 1/])
    assert.match(b.issues.join(' '), problem);
});
test('No toma un ítem como SII ni confunde el RUT emisor con el receptor', async () => {
  const i = extractInvoice(
    await read([
      [
        'RUT: 11.111.111-1',
        'N° 3',
        'Descripción Cantidad',
        'HES 000012',
        'Orden de compra CHL0008086686',
        'Receptor: Empresa de prueba',
        'RUT: 12.345.678-5',
      ],
    ]),
  );
  assert.equal(i.sii_number, '');
  assert.equal(i.sheet, '');
  assert.equal(i.rut, '12.345.678-5');
  assert.match(i.reference_text, /HES 000012/);
  assert.equal(i.purchase_order_number, 'CHL0008086686');
  const invoice = extractInvoice(
    await read([
      [
        [
          [20, 'Emisor'],
          [390, 'FACTURA ELECTRÓNICA'],
        ],
        [[30, 'Dirección tributaria']],
        [[430, 'Nº 181']],
      ],
    ]),
  );
  assert.equal(invoice.sii_number, '181');
});

test('Folio al inicio de la descripción, encabezado SII a distinta altura', () => {
  const rows = [
    { text: 'Descripción', x: 205, y: 510 },
    { text: 'Cantidad', x: 337, y: 510 },
    { text: 'Imp.*', x: 427, y: 504 },
    { text: '-', x: 85, y: 490 },
    { text: '4699,', x: 137, y: 490 },
    { text: '1', x: 348, y: 490 },
    { text: '1.000', x: 389, y: 490 },
  ];
  assert.equal(extractInvoice([rows, rows]).sheet, '4699');
  const conflict = extractInvoice([rows, [{ text: 'Cotización 4701', x: 22, y: 509 }]]);
  assert.equal(conflict.sheet, '');
  assert.ok(conflict.warnings.includes('folio'));
});
const positioned = (y, cells, shift = 0) => cells.map(([x, text]) => ({ x: x + shift, text, y }));
test('Rebuild displaced unit, price, item number and an unnumbered row with the same value', () => {
  for (const shift of [0, 27, -13]) {
    const line = (y, cells) => positioned(y, cells, shift);
    const b = extractBudget([
      [
        ...line(610, head),
        ...line(575, [
          [95, 'Trazado del jardín'],
          [372, '2,5'],
          [513, '25.000'],
        ]),
        ...line(568, [
          [50, '1'],
          [430, '$10.000'],
        ]),
        ...line(562, [[315, 'm']]),
        ...line(530, [
          [95, 'Borde desmontable'],
          [315, 'und'],
          [372, '1'],
          [430, '25.000'],
          [513, '25.000'],
        ]),
        ...line(502, columns('3', 'Terminación', 'UNIDAD', '2', '9.000', '18.000')),
        ...line(460, [
          [315, 'TOTAL ITEM'],
          [513, '68.000'],
        ]),
        ...line(430, [
          [315, 'GASTO GENERALES 5%'],
          [513, '3.400'],
        ]),
        ...line(410, [
          [315, 'UTILIDAD 0%'],
          [513, '0'],
        ]),
        ...line(390, [
          [315, 'NETO'],
          [513, '71.400'],
        ]),
      ],
    ]);
    assert.deepEqual(
      b.details.map((i) => [i.item_number, i.unit, i.source_total]),
      [
        ['1', 'ML', '25000'],
        ['', 'UNI', '25000'],
        ['3', 'UNI', '18000'],
      ],
    );
    assert.equal(b.total_cost, '68000');
    assert.equal(b.percent, '5');
    assert.ok(b.issues.some((s) => s.includes('Falta el número')));
    assert.match(b.details[0].evidence.original, /Trazado/);
    assert.match(b.details[1].evidence.original, /desmontable/);
  }
});
test('Distinguish a Chilean group from excess precision without rounding or inventing an amount', async () => {
  const b = extractBudget(
    await read([
      [
        'Folio 8251',
        head,
        columns('1', 'Cables', 'ML', '1.234', '5', '6.170'),
        columns('2', 'Tela', 'M²', '1,25', '600', '750'),
      ],
      [
        columns('3', 'Costura', 'ML', '5,875', '800'),
        'Total ítem $6.920',
        'GG 0%',
        'Utilidad 0%',
        'Neto $6.920',
      ],
    ]),
    '8252 alcance.pdf',
  );
  const last = b.details[2];
  assert.equal(b.details[0].quantity, '1234');
  assert.equal(last.quantity, '5,875');
  assert.equal(last.source_total, '');
  assert.equal(last.evidence.calculated, '4700');
  assert.equal(last.evidence.page, 2);
  assert.equal(b.printedSum, 6920);
  assert.ok(b.issues.some((s) => s.includes('8252')));
  const draft = recalculate({ ...initialDraft(), ...b, source: { ...b, confirmed: true } });
  assert.equal(draft.total_cost, '');
  assert.equal(draft.total_net, '');
  assert.match(validateBudget(draft), /dos decimales/);
  const corrected = recalculate({
    ...draft,
    details: [...draft.details.slice(0, 2), { ...last, quantity: '5,87' }],
    source: { ...b, confirmed: false },
  });
  assert.match(validateBudget(corrected), /confirma/);
  assert.equal(corrected.details[2].evidence.quantity, '5,875');
  assert.equal(validateBudget({ ...corrected, source: { ...b, confirmed: true } }), undefined);
  const body = projectInput({
    ...corrected,
    source: { ...b, confirmed: true },
    client: { id: 'test' },
  });
  assert.equal(body.details[2].total, 4696);
  assert.ok(!('evidence' in body.details[2]));
});
test('Null amount is different from zero and two plausible interpretations require manual input', async () => {
  const b = extractBudget(
    await read([
      [
        head,
        columns('1', 'Muestra', 'GL', '1.234', '0', '0'),
        columns('2', 'Prueba', 'UNI', '1', '3.500', '3.500'),
        'Total ITEM $3.500',
        'IVA 19% $665',
        'TOTAL NETO $4.165',
      ],
    ]),
  );
  assert.equal(b.details[0].quantity, '');
  assert.equal(b.details[0].source_total, '0');
  assert.equal(b.details[1].unit_price, '3500');
  assert.equal(b.general_expenses, '');
  assert.equal(b.utilities, '');
  assert.ok(b.taxLabelConflict);
  assert.equal(b.total_net, '3500');
  assert.equal(b.gross, '4165');
  assert.match(b.sources.at(-1).original, /TOTAL NETO/);
  assert.equal(b.sources.at(-1).value, '4165');
});
test('Reject an ambiguous fee and keep a peso discrepancy visible', async () => {
  const b = extractBudget(
    await read([
      [head, first, 'TOTAL ITEM $320.000', 'GG 7% $22.400', 'Utilidad 0% $0', 'NETO $342.401'],
    ]),
  );
  assert.equal(b.general_expenses, '22400');
  assert.ok(b.issues.some((s) => s.includes('Diferencia de $1 ')));
  const changed = extractBudget(
    await read([
      [head, first, 'Costo directo $320.000', 'GG 5%', 'GG 6%', 'Utilidad 0%', 'NETO $336.000'],
    ]),
  );
  assert.equal(changed.general_expenses, '');
  assert.equal(changed.percent, null);
});
test('A percentage cannot conceal a malformed amount or an unrelated cost base', async () => {
  for (const [fee, cost] of [
    ['GG 5% $999,000', '320.000'],
    ['GG 5%', '325.000'],
  ]) {
    const b = extractBudget(
      await read([[head, first, 'Costo directo $' + cost, fee, 'Utilidad 0%', 'NETO $336.000']]),
    );
    assert.equal(b.general_expenses, '');
    assert.ok(b.issues.length);
    assert.equal(b.percent, null);
  }
});
