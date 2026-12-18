// Tiny in-memory text PDFs. No customer files or external services.
export function pdf(pages) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count ' +
      pages.length +
      ' /Kids [' +
      pages.map((_, i) => 4 + i * 2 + ' 0 R').join(' ') +
      '] >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  for (const page of pages) {
    const content = page
      .map((row, i) =>
        (Array.isArray(row) ? row : [[25, row]])
          .map(
            ([x, text]) =>
              'BT /F1 10 Tf ' + x + ' ' + (750 - 20 * i) + ' Td (' + text + ') Tj ET\n',
          )
          .join(''),
      )
      .join('');
    objects.push(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 610 790] /Resources << /Font << /F1 3 0 R >> >> /Contents ' +
        (objects.length + 2) +
        ' 0 R >>',
      '<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream',
    );
  }
  let data = '%PDF-1.4\n';
  let offsets = '0000000000 65535 f \n';
  objects.forEach((o, i) => {
    offsets += String(data.length).padStart(10, '0') + ' 00000 n \n';
    data += i + 1 + ' 0 obj\n' + o + '\nendobj\n';
  });
  const xref = data.length;
  data +=
    'xref\n0 ' +
    (objects.length + 1) +
    '\n' +
    offsets +
    'trailer\n<< /Root 1 0 R /Size ' +
    (objects.length + 1) +
    ' >>\nstartxref\n' +
    xref +
    '\n%%EOF';
  return Buffer.from(data, 'latin1');
}
function budget(a) {
  const prices = a ? [50000, 50000, 50000, 53000] : [200000, 300000];
  return pdf([
    [
      'Folio ' + (a ? '4855' : '4717'),
      'Fecha: ' + (a ? '12-11-2026' : '25-09-2026'),
      'Realizado por: Prueba',
      'Proyecto: Obra de prueba',
      [
        [20, 'Ítem'],
        [100, 'Descripción'],
        [310, 'Unidad'],
        [360, 'Cant.'],
        [415, 'Precio'],
        [500, 'Total'],
      ],
      ...(a
        ? []
        : [
            [
              [20, '1'],
              [100, 'Encabezado'],
            ],
          ]),
      ...prices.map((v, i) => [
        [20, (a ? '' : '1.') + (i + 1)],
        [100, 'Partida de prueba'],
        [310, 'M2'],
        [360, '1'],
        [415, String(v)],
        [500, String(v)],
      ]),
      a ? 'TOTAL COSTOS $203.000' : 'SUBTOTAL COSTOS DIRECTOS $500.000',
      'Gastos generales $' + (a ? '20.300' : '50.000'),
      'Utilidades $' + (a ? '20.300' : '50.000'),
      'TOTAL NETO $' + (a ? '243.600' : '600.000'),
    ],
  ]);
}
const invoice = [
  'FACTURA ELECTRÓNICA N° 181',
  'Fecha de emisión: 05 de Agosto del 2026',
  'Receptor: Cliente Prueba',
  'RUT: 12.345.678-5',
  'Cot 4454',
  'Cuota 1 de 3',
  'Orden Compra N° 210402 del 2026-06-10',
  'Forma de pago: Crédito',
  'Monto Neto $671.200',
  'IVA 19% $127.528',
  'TOTAL $798.728',
];
export const syntheticPdfs = [budget(true), budget(false), pdf([invoice, ['CEDIBLE', ...invoice]])];
