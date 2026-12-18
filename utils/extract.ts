import type { ItemDraft } from '../components/projects/budget.ts';
import { civilDate } from './values.ts';

export type TextCell = { x: number; y: number; text: string; width?: number };

export function normalizePdf(value: string) {
  return value
    .normalize('NFKC')
    .replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[^\S\n]+/g, ' ')
    .trim();
}

function lines(cells: TextCell[]) {
  const rows: TextCell[][] = [];
  for (const item of [...cells].sort((a, b) => b.y - a.y)) {
    const c = { ...item, text: normalizePdf(item.text) };
    if (!c.text) continue;
    const last = rows.at(-1);
    if (last && Math.abs(last[0].y - c.y) <= 3) last.push(c);
    else rows.push([c]);
  }
  return rows.map((row) => {
    const joined: TextCell[] = [];
    for (const c of row.sort((a, b) => a.x - b.x)) {
      const prev = joined.at(-1);
      const gap = prev?.width ? c.x - prev.x - prev.width : Infinity;
      if (
        prev &&
        gap >= -1 &&
        gap <= 1.3 &&
        /[\p{L}\d.,]$/u.test(prev.text) &&
        /^[\p{L}\d.,]/u.test(c.text)
      ) {
        prev.text += c.text;
        prev.width = c.x - prev.x + (c.width ?? 0);
      } else joined.push(c);
    }
    return joined;
  });
}
function text(row: TextCell[]) {
  return normalizePdf(row.map((c) => c.text).join(' ')).replace(/(\d)\s*([.,-])\s*(?=\d)/g, '$1$2');
}
function pesos(value = '') {
  const clean = value.trim().replace(/^\$\s*/, '');
  if (!/^(?:\d+|\d{1,3}(?:[. ]\d{3})+)$/.test(clean)) return '';
  const digits = clean.replace(/\D/g, '');
  return Number(digits) <= 2147483647 ? digits : '';
}

function date(value = '') {
  const normalized = value
    .normalize('NFKC')
    .replace(/[\u200B\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  const numeric = normalized.match(/^(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{4})\b/);

  const written = normalized.match(/^(\d{1,2})\s+(?:de\s+)?([a-z]+)\s+(?:del?\s+)?(\d{4})\b/);

  const m = numeric ?? written;
  if (!m) return '';

  const months =
    'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(
      ' ',
    );

  const month = numeric
    ? Number(m[2])
    : months.indexOf(m[2] === 'setiembre' ? 'septiembre' : m[2]) + 1;

  if (month < 1 || month > 12) return '';

  const result = m[3] + '-' + String(month).padStart(2, '0') + '-' + m[1].padStart(2, '0');

  return civilDate(result) ? result : '';
}

export function extractBudget(pages: TextCell[][]) {
  const details: ItemDraft[] = [];
  const warnings = new Set<string>();
  const result = {
    sheet: '',
    warnings: [] as string[],
    title: '',
    date: '',
    prepared_by: '',
    total_cost: '',
    general_expenses: '',
    utilities: '',
    total_net: '',
    details,
  };
  for (const cells of pages) {
    const rows = lines(cells);
    const head = rows.findIndex((r) => /[ií]tem/i.test(text(r)) && /unidad|cant/i.test(text(r)));
    const header = rows.slice(0, head < 0 ? rows.length : head).map(text);
    const meta = header.join('\n');
    const assign = (
      field: 'sheet' | 'date' | 'total_cost' | 'general_expenses' | 'utilities' | 'total_net',
      value: string,
    ) => {
      if (!value || (result[field] && result[field] !== value)) warnings.add(field);
      result[field] = warnings.has(field) ? '' : value;
    };
    for (const m of meta.matchAll(/\b(?:folio|presupuesto)\s*[:#º°on.\s]*(\d+(?:-\d+)?)/gi))
      assign('sheet', m[1]);
    for (const m of meta.matchAll(/fecha\s*:?\s*([^\n]+)/gi)) assign('date', date(m[1]));
    result.prepared_by ||=
      meta
        .match(/realiz(?:ado(?: por)?|ó)\s*:?\s*(.+?)(?=\s+(?:folio|fecha)\b|$)/im)?.[1]
        ?.trim() ?? '';
    const title = header.at(-1);
    if (head > 0 && title && !/folio|fecha|realizado|presupuesto\s*(?:n[°º])?\s*\d/i.test(title))
      result.title ||= title.replace(/^(?:obra|t[ií]tulo|trabajo|proyecto)\s*:\s*/i, '');
    const tail = rows.findIndex((r) =>
      /(?:total|subtotal|suma|sub total)\s+costos?|costos?\s+directos?|gastos generales|total neto/i.test(
        text(r),
      ),
    );
    for (const row of rows.slice(tail < 0 ? rows.length : tail)) {
      const line = text(row);
      const amount = pesos(line.match(/(?:\$|\s)\s*([\d. ]+)\s*$/)?.[1]);
      if (/costos?/i.test(line)) assign('total_cost', amount);
      else if (/gastos generales/i.test(line)) assign('general_expenses', amount);
      else if (/utilidad/i.test(line)) assign('utilities', amount);
      else if (/total neto/i.test(line)) assign('total_net', amount);
    }
    if (head < 0) continue;
    const table = rows.slice(head + 1, tail < 0 ? rows.length : tail);
    // A description may start above the baseline of the price and continue below it.
    // Use the header coordinates and nearest numbered row instead of PDF stream order.
    const unitX = rows[head].find((c) => /^(unidad|unid\.?|und\.?)$/i.test(c.text))?.x;
    if (!unitX) continue;
    const anchors = table.filter((r) => /^\d+(?:\.\d+)*$/.test(r[0].text) && r[0].x < unitX * 0.28);
    const groups = anchors.map(() => [] as TextCell[]);
    let index = 0;
    for (const row of table) {
      if (!anchors.length) break;
      while (
        index + 1 < anchors.length &&
        row[0].y < (anchors[index][0].y + anchors[index + 1][0].y) / 2
      )
        index++;
      groups[index].push(
        ...row.filter(
          (c) => c.x > unitX * 0.216 && c.x < unitX * 0.95 && !/^descripci[oó]n$/i.test(c.text),
        ),
      );
    }
    anchors.forEach((row, i) => {
      const right = text(row.filter((c) => c.x >= unitX * 0.95))
        .replaceAll('$', ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      if (right.length > 4) warnings.add('partidas');
      const heading = right.length === 0;
      const unit = right[0]?.toUpperCase().replace('²', '2').replace('³', '3') ?? '';
      const label = row[0].text;
      const description = text(groups[i]) || (heading ? text(row.slice(1)) : '');
      details.push({
        item_number: label,
        description,
        heading,
        unit: heading ? 'GL' : /^(GL|M2|ML|M3|UNI)$/.test(unit) ? (unit as ItemDraft['unit']) : '',
        quantity: heading ? '0' : (right[1] ?? ''),
        unit_price: heading ? '0' : right.length === 4 ? pesos(right[2]) : '',
        source_total: heading ? '' : pesos(right[3]),
      });
    });
  }
  result.warnings = [...warnings];
  return result;
}

// A cedible copy repeats the original. Only read the first page of an SII invoice.
export function extractInvoice(page: TextCell[]) {
  const rows = lines(page).map(text);
  const all = rows.join('\n');
  const warnings: string[] = [];
  function unique(re: RegExp, label: string, parse = (s: string) => s.trim()) {
    const values = [...new Set(Array.from(all.matchAll(re), (m) => parse(m[1])))];
    if (values.length > 1 || values.includes('')) {
      warnings.push(label);
      return '';
    }
    return values[0] ?? '';
  }
  const customer =
    all.split(/(?:señor(?:es)?\s*(?:\(es\))?|raz[oó]n social|receptor)\s*:?\s*/i)[1] ?? '';
  const references = rows.filter((s) =>
    /\b(?:H\.?E\.?S\.?|referencias?|orden\s+(?:de\s+)?compra|O\.?\s*C\.?|cot(?:izaci[oó]n)?|cuota|presupuesto|folio)\b/i.test(
      s,
    ),
  );
  const sheet = unique(
    /\b(?:cot(?:izaci[oó]n)?\.?|folio|presupuesto)\s*(?:N[º°o.]?\.?)?\s*[:#-]?\s*(\d+(?:-\d+)?)\b/gi,
    'folio',
  );
  const quota = unique(/\bcuota\s*(?:n[º°o.]?)?\s*(\d+\s*(?:de|\/)\s*\d+)/gi, 'cuota');
  const [n, count] = quota.split(/\s*(?:de|\/)\s*/i).map(Number);
  if (quota && !(n >= 1 && n <= count && count <= 3)) warnings.push('cuota');
  const net_amount = unique(/^(?:monto\s+)?neto\s*:?\s*\$?\s*([\d., ]+)\s*$/gim, 'neto', pesos);
  const iva_amount = unique(
    /^I\.?\s*V\.?\s*A\.?\s*(?:19\s*%)?\s*:?\s*\$?\s*([\d., ]+)\s*$/gim,
    'IVA',
    pesos,
  );
  const total_amount = unique(
    /^(?:monto\s+)?total(?:\s+a pagar)?\s*:?\s*\$?\s*([\d., ]+)\s*$/gim,
    'total',
    pesos,
  );
  if (
    net_amount &&
    iva_amount &&
    total_amount &&
    Number(net_amount) + Number(iva_amount) !== Number(total_amount)
  )
    warnings.push('suma de importes');
  return {
    sii_number: unique(
      /(?:factura\s+electr[oó]nica\s*(?:N[º°o.]?\.?|n[uú]mero)?|^N[º°o]\.?)\s*[:#-]?\s*(\d+)/gim,
      'número SII',
    ),
    sheet:
      sheet ||
      (warnings.includes('folio')
        ? ''
        : unique(/descripci[oó]n[^\n]*cantidad[^\n]*\n\s*-?\s*(\d{3,}(?:-\d+)?)\s*,/gi, 'folio')),
    issue_date: unique(/fecha\s*(?:de\s*)?emisi[oó]n\s*:?\s*([^\n]+)/gi, 'fecha de emisión', date),
    rut:
      customer.match(/R\.?\s*U\.?\s*T\.?\s*:?\s*([\d.]+\s*-\s*[\dk])/i)?.[1].replace(/\s/g, '') ??
      '',
    customer: customer.split(/\n|R\.?U\.?T\.?|fecha (?:de )?emisi[oó]n/i)[0].trim(),
    net_amount,
    iva_amount,
    total_amount,
    payment_method: unique(/forma\s*(?:de\s*)?pago\s*:?\s*([^\n]+)/gi, 'forma de pago'),
    purchase_order_number: unique(
      /\b(?:orden\s+(?:de\s+)?compra|O\.?\s*C\.?)\s*(?:N[º°o.]?\.?)?\s*[:#-]?\s*((?=[\w./-]*\d)[A-Z0-9][\w./-]*)/gi,
      'orden de compra',
    ),
    reference_text: references.join('\n'),
    ...(quota && !warnings.includes('cuota') ? { installment_number: n } : {}),
    warnings,
  };
}
