import type { ItemDraft } from '../components/projects/budget.ts';
import { civilDate } from './values.ts';

export type TextCell = { x: number; y: number; text: string };

function lines(cells: TextCell[]) {
  const rows: TextCell[][] = [];
  for (const c of [...cells].sort((a, b) => b.y - a.y)) {
    const last = rows.at(-1);
    if (last && Math.abs(last[0].y - c.y) < 2.3) last.push(c);
    else rows.push([c]);
  }
  return rows.map((row) => row.sort((a, b) => a.x - b.x));
}
function text(row: TextCell[]) {
  return row
    .map((c) => c.text)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const pesos = (value = '') =>
  /^\s*\$?\s*(?:\d+|\d{1,3}(?:\.\d{3})+)\s*$/.test(value) ? value.replace(/\D/g, '') : '';
function date(value = '') {
  const numeric = value.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/);
  const written = value
    .toLowerCase()
    .match(/\b(\d{1,2})\s+(?:de\s+)?([a-z]+)\s+(?:del?\s+)?(\d{4})\b/);
  const m = numeric ?? written;
  if (!m) return '';
  const month = numeric
    ? m[2]
    : String(
        1 +
          'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'
            .split(' ')
            .indexOf(m[2]),
      );
  const result = m[3] + '-' + month.padStart(2, '0') + '-' + m[1].padStart(2, '0');
  return civilDate(result) ? result : '';
}

export function extractBudget(pages: TextCell[][]) {
  const details: ItemDraft[] = [];
  const result = {
    sheet: '',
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
    const head = rows.findIndex((r) => /item/i.test(text(r)) && /unidad|cant/i.test(text(r)));
    const header = rows.slice(0, head < 0 ? rows.length : head).map(text);
    const meta = header.join('\n');
    result.sheet ||= meta.match(/\bfolio\s*[:#º°n.\s]*(\d+)/i)?.[1] ?? '';
    result.date ||= date(meta.match(/fecha\s*:?\s*([^\n]+)/i)?.[1]);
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
      const amount = pesos(line.match(/(?:\$|\s)\s*([\d.]+)\s*$/)?.[1]);
      if (/costos?/i.test(line)) result.total_cost = amount;
      else if (/gastos generales/i.test(line)) result.general_expenses = amount;
      else if (/utilidad/i.test(line)) result.utilities = amount;
      else if (/total neto/i.test(line)) result.total_net = amount;
    }
    if (head < 0) continue;
    const table = rows.slice(head + 1, tail < 0 ? rows.length : tail);
    // A description may start above the baseline of the price and continue below it.
    // Use the header coordinates and nearest numbered row instead of PDF stream order.
    const unitX = rows[head].find((c) => /^unidad/i.test(c.text))?.x;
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
      const right = row.filter((c) => c.x >= unitX * 0.95 && c.text !== '$');
      const heading = right.length === 0;
      const unit = right[0]?.text.toUpperCase().replace('²', '2').replace('³', '3') ?? '';
      const label = row[0].text;
      const description = text(groups[i]) || (heading ? text(row.slice(1)) : '');
      details.push({
        item_number: label,
        description,
        heading,
        unit: heading ? 'GL' : /^(GL|M2|ML|M3|UNI)$/.test(unit) ? (unit as ItemDraft['unit']) : '',
        quantity: heading ? '0' : (right[1]?.text ?? ''),
        unit_price: heading ? '0' : pesos(right[2]?.text),
        source_total: heading ? '' : pesos(right[3]?.text),
      });
    });
  }
  return result;
}

// A cedible copy repeats the original. Only read the first page of an SII invoice.
export function extractInvoice(page: TextCell[]) {
  const rows = lines(page).map(text);
  const all = rows.join('\n');
  const find = (re: RegExp) => all.match(re)?.[1]?.trim() ?? '';
  const amount = (re: RegExp) => pesos(find(re));
  const customer =
    all.split(/(?:señor(?:es)?\s*(?:\(es\))?|raz[oó]n social|receptor)\s*:?\s*/i)[1] ?? '';
  const references = rows.filter((s) =>
    /\b(?:H\.?E\.?S\.?|referencia[s]?|orden de compra|O\.?C\.?)\b/i.test(s),
  );
  const order = find(
    /\b(?:orden de compra|O\.?C\.?)\s*(?:N[º°o.]?)?\s*[:#-]?\s*([A-Z0-9][\w./-]*\d[\w./-]*)/i,
  );
  return {
    sii_number:
      find(/factura\s+electr[oó]nica\s*(?:N[º°o.]?|n[uú]mero)?\s*[:#-]?\s*(\d+)/i) ||
      find(/^N[º°]\s*[:#-]?\s*(\d+)\s*$/im),
    // The SII format also places a folio followed by a comma in the description column.
    sheet:
      find(/\b(?:folio|presupuesto)\s*(?:N[º°o.]?)?\s*[:#-]?\s*(\d+)/i) ||
      find(/descripci[oó]n[^\n]*cantidad[^\n]*\n\s*-?\s*(\d{3,})\s*,/i) ||
      (all.match(/descripci[oó]n.+cantidad/i) ? find(/^-\s+(\d{3,}),\s+/m) : ''),
    issue_date: date(find(/fecha\s*(?:de\s*)?emisi[oó]n\s*:?\s*([^\n]+)/i)),
    rut: customer.match(/R\.?U\.?T\.?\s*:?\s*([\d.]+\s*-\s*[\dk])/i)?.[1].replace(/\s/g, '') ?? '',
    customer: customer.split(/\n|R\.?U\.?T\.?|fecha (?:de )?emisi[oó]n/i)[0].trim(),
    net_amount: amount(/(?:monto\s+)?neto\s*:?\s*\$?\s*([\d.]+)/i),
    iva_amount: amount(/I\.?V\.?A\.?\s*(?:19\s*%)?\s*:?\s*\$?\s*([\d.]+)/i),
    total_amount: amount(/^(?:monto\s+)?total(?:\s+a pagar)?\s*:?\s*\$?\s*([\d.]+)\s*$/im),
    payment_method: find(/forma\s*(?:de\s*)?pago\s*:?\s*([^\n]+)/i),
    purchase_order_number: order,
    reference_text: references.join('\n'),
  };
}
