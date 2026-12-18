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
function cell(value: string | number, style = 0) {
  const attr = style ? ' s="' + style + '"' : '';
  if (typeof value === 'number' && Number.isSafeInteger(value))
    return '<c' + attr + ' t="n"><v>' + value + '</v></c>';
  const clean = String(value)
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/^\s*[=+@-]/, (m) => "'" + m)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  return '<c' + attr + ' t="inlineStr"><is><t xml:space="preserve">' + clean + '</t></is></c>';
}
function styles() {
  const fills = ['174F3A', 'FFF2D3', 'DEEFE8', 'CAEAD6', 'FDE7E5'];
  const formats = [
    [0, 0, 0],
    [1, 2, 0],
    [0, 0, 164],
    [0, 0, 165],
    ...[3, 4, 5, 6].map((fill) => [0, fill, 0]),
  ];
  return `<styleSheet xmlns="${main}">
    <numFmts count="2"><numFmt numFmtId="164" formatCode="dd-mm-yyyy"/><numFmt numFmtId="165" formatCode="&quot;$&quot;#,##0;[Red]-&quot;$&quot;#,##0"/></numFmts>
    <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
    <fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
      ${fills.map((color) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}
    </fills>
    <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="8">${formats.map(([font, fill, format]) => `<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1" applyFont="1"/>`).join('')}</cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
  </styleSheet>`;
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
      'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' +
      mime +
      'styles+xml"/>' +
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
      '<Relationship Id="styles" Type="' +
        rel +
        '/styles" Target="styles.xml"/>' +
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
  put('xl/styles.xml', styles());
  const priority = { COMPLETED: 0, PENDING: 1, PAID: 2, CANCELLED: 3 };
  rows = [...rows].sort(
    (a, b) =>
      priority[a.status] - priority[b.status] ||
      a.date.localeCompare(b.date) ||
      a.sheet - b.sheet ||
      a.additional_number - b.additional_number,
  );
  const site = new URL(origin);
  const base = site.protocol === 'https:' && site.hostname !== 'tauri.localhost' ? site.origin : '';
  names.forEach((_, index) => {
    const group = rows.filter((r) => !index || r.status === states[index]);
    const links: string[] = [],
      targets: string[] = [];
    const row = (n: number, values: (string | number)[]) =>
      '<row r="' +
      n +
      '">' +
      values
        .map((value, column) => {
          if (n === 1) return cell(value, 1);
          if (column === 1)
            return cell(Date.parse(String(value).slice(0, 10)) / 86400000 + 25569, 2);
          if (column === 8) return cell(value, 3 + states.indexOf(group[n - 2].status));
          return cell(value, column >= 4 && column <= 7 ? 3 : 0);
        })
        .join('') +
      '</row>';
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
    const widths = [16, 21, 35, 55, 20, 20, 20, 20, 27, 42, 24]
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
