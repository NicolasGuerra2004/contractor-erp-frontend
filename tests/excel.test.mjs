import test from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { collectPages, workbook } from '../utils/folioExcel.ts';
test('exports 205 folios to XLSX with filters, numbers and safe text but no private links', async () => {
  const data = Array.from({ length: 205 }, (_, i) => ({
    id: String(i),
    sheet: i + 1,
    date: '2026-12-01',
    client: { name: '+A&B' },
    title: '=HYPERLINK("X")<test>',
    pdf_path: '/private/secret.pdf',
    status: ['PENDING', 'PAID', 'CANCELLED', 'COMPLETED'][i % 4],
    total_net: 100,
    billing: { gross: 119, invoiced: 119, paid: 0, numbers: [334] },
  }));
  const rows = await collectPages(async (offset) => ({
    data: data.slice(offset, offset + 100),
    meta: { total: 205 },
  }));
  const files = unzipSync(workbook(rows, 'https://app.example.org/?token=hidden'));
  const sheet = (n) => strFromU8(files['xl/worksheets/sheet' + n + '.xml']);
  assert.equal(sheet(1).match(/<row /g).length, 206);
  assert.equal(
    [2, 3, 4, 5].reduce((s, i) => s + sheet(i).match(/<row /g).length - 1, 0),
    205,
  );
  assert.match(sheet(1), /<autoFilter ref="A1:K206"/);
  assert.match(sheet(1), /state="frozen"/);
  assert.match(strFromU8(files['xl/styles.xml']), /FF174F3A/);
  assert.match(sheet(1), /<c s="2" t="n"><v>46357<\/v>/);
  assert.match(sheet(1), /<c s="3" t="n"><v>119<\/v>/);
  assert.match(sheet(1), /<v>119<\/v>/);
  assert.match(sheet(1), /'=HYPERLINK/);
  assert.doesNotMatch(
    Object.values(files)
      .map((f) => strFromU8(f))
      .join(''),
    /hidden|secret.pdf|<f>/,
  );
  assert.match(
    strFromU8(files['xl/worksheets/_rels/sheet1.xml.rels']),
    /https:\/\/app.example.org\/folios\/detalle\/204/,
  );
});
