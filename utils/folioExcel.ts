import { strToU8, zipSync } from 'fflate';
import type { TableProject } from '../api/projects';
import { projectFolio, projectStatuses } from '../types/project.types.ts';

const names = ['Todos', 'Pendientes', 'Completados', 'Cancelados', 'No realizados'];
const states = ['', 'PENDING', 'COMPLETED', 'PAID', 'CANCELLED'];
const titles = [
  'Folio',
  'Fecha comercial',
  'Cliente',
  'Descripción',
  'Neto',
  'Con IVA',
  'Facturado',
  'Cobrado',
  'Estado',
  'Facturas SII',
  'Ficha',
];
const ns = 'http://schemas.openxmlformats.org/';
const main = ns + 'spreadsheetml/2006/main';
const rel = ns + 'officeDocument/2006/relationships';
const pkg = ns + 'package/2006/relationships';
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';

export async function collectPages(
  load: (offset: number) => Promise<{ data: TableProject[]; meta: { total: number } }>,
) {
  const rows: TableProject[] = [];
  let total: number | undefined;
  do {
    const page = await load(rows.length);
    total ??= page.meta.total;
    if (total !== page.meta.total || (!page.data.length && rows.length < total))
      throw Error('changed');
    rows.push(...page.data);
  } while (rows.length < total);
  if (new Set(rows.map((r) => r.id)).size !== total) throw Error('changed');
  return rows;
}

// Inline strings only. Never interpret user content as an Excel expression.
function cell(value: string | number) {
  if (typeof value === 'number' && Number.isSafeInteger(value))
    return '<c t="n"><v>' + value + '</v></c>';
  const clean = String(value)
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/^\s*[=+@-]/, (m) => "'" + m)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  return '<c t="inlineStr"><is><t xml:space="preserve">' + clean + '</t></is></c>';
}
export function workbook(rows: TableProject[], origin: string) {
  const files: Record<string, Uint8Array> = {};
  const put = (path: string, xml: string) => {
    files[path] = strToU8('<?xml version="1.0" encoding="UTF-8"?>' + xml);
  };
  const each = (fn: (n: number, name: string) => string) =>
    names.map((name, i) => fn(i + 1, name)).join('');
  const relationships = (content: string) =>
    '<Relationships xmlns="' + pkg + '">' + content + '</Relationships>';
  put(
    '[Content_Types].xml',
    '<Types xmlns="' +
      ns +
      'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      mime +
      'sheet.main+xml"/>' +
      each(
        (n) =>
          '<Override PartName="/xl/worksheets/sheet' +
          n +
          '.xml" ContentType="' +
          mime +
          'worksheet+xml"/>',
      ) +
      '</Types>',
  );
  put(
    '_rels/.rels',
    relationships(
      '<Relationship Id="r1" Type="' + rel + '/officeDocument" Target="xl/workbook.xml"/>',
    ),
  );
  put(
    'xl/workbook.xml',
    '<workbook xmlns="' +
      main +
      '" xmlns:r="' +
      rel +
      '"><sheets>' +
      each((n, name) => '<sheet name="' + name + '" sheetId="' + n + '" r:id="r' + n + '"/>') +
      '</sheets></workbook>',
  );
  put(
    'xl/_rels/workbook.xml.rels',
    relationships(
      each(
        (n) =>
          '<Relationship Id="r' +
          n +
          '" Type="' +
          rel +
          '/worksheet" Target="worksheets/sheet' +
          n +
          '.xml"/>',
      ),
    ),
  );
  const site = new URL(origin);
  const base = site.protocol === 'https:' && site.hostname !== 'tauri.localhost' ? site.origin : '';
  names.forEach((_, index) => {
    const group = rows.filter((r) => !index || r.status === states[index]);
    const links: string[] = [],
      targets: string[] = [];
    const row = (n: number, values: (string | number)[]) =>
      '<row r="' + n + '">' + values.map(cell).join('') + '</row>';
    const body = group
      .map((p, i) => {
        if (!p.billing) throw Error('missing billing');
        const { gross, invoiced, paid, numbers } = p.billing;
        const n = i + 2;
        const path = '/folios/detalle/' + encodeURIComponent(p.id);
        if (base) {
          links.push('<hyperlink ref="K' + n + '" r:id="l' + n + '"/>');
          targets.push(
            '<Relationship Id="l' +
              n +
              '" Type="' +
              rel +
              '/hyperlink" TargetMode="External" Target="' +
              base +
              path +
              '"/>',
          );
        }
        return row(n, [
          projectFolio(p),
          p.date,
          p.client.name,
          p.title,
          p.total_net,
          gross,
          invoiced,
          paid,
          projectStatuses[p.status],
          numbers.join(', '),
          base ? 'Abrir ficha' : path,
        ]);
      })
      .join('');
    const file = 'sheet' + (index + 1) + '.xml';
    if (links.length) put('xl/worksheets/_rels/' + file + '.rels', relationships(targets.join('')));
    const widths = [15, 20, 32, 48, 17, 17, 17, 17, 24, 27, 22]
      .map(
        (w, i) =>
          '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>',
      )
      .join('');
    put(
      'xl/worksheets/' + file,
      '<worksheet xmlns="' +
        main +
        '" xmlns:r="' +
        rel +
        '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
        widths +
        '</cols><sheetData>' +
        row(1, titles) +
        body +
        '</sheetData><autoFilter ref="A1:K' +
        (group.length + 1) +
        '"/>' +
        (links.length ? '<hyperlinks>' + links.join('') + '</hyperlinks>' : '') +
        '</worksheet>',
    );
  });
  return zipSync(files, { level: 6 });
}
