import type { TextCell } from './extract.ts';
import type { ItemDraft } from '../components/projects/budget.ts';

export function tableColumns(row: TextCell[]) {
  const unit = row.find((c) => /^(?:unidad|unid|und|un)\.?$/i.test(c.text));
  const qty = row.find((c) => /^cant/i.test(c.text));
  const price = row.find((c) => /^(?:precio|valor|p\.?\s*u)/i.test(c.text));
  const total = row.find((c) => /^total/i.test(c.text));
  if (
    !unit ||
    !qty ||
    !price ||
    !total ||
    !(unit.x < qty.x && qty.x < price.x && price.x < total.x)
  )
    return;
  return {
    left: row[0].x + Math.min(22, (unit.x - row[0].x) * 0.1),
    right: unit.x - (qty.x - unit.x) * 0.3,
    qty: qty.x - (qty.x - unit.x) * 0.16,
    price: price.x - (price.x - qty.x) * 0.23,
    total: total.x - (total.x - price.x) * 0.23,
  };
}
type Columns = NonNullable<ReturnType<typeof tableColumns>>;
export type Fragment = {
  page: number;
  y: number;
  label: string;
  description: string;
  unit: string;
  quantity: string;
  price: string;
  amount: string;
  original: string;
};
export function fragment(row: TextCell[], cols: Columns, page: number): Fragment {
  const label = row[0].x <= cols.left && /^\d+(?:\.\d+)*$/.test(row[0].text) ? row[0].text : '';
  const part = (from: number, to: number) =>
    row
      .filter((c) => c.x >= from && c.x < to && c.text !== '$')
      .map((c) => c.text)
      .join(' ')
      .trim();
  const numeric = (from: number, to: number) => part(from, to).replace(/^\$\s*/, '');
  return {
    page,
    y: row[0].y,
    label,
    description: part(label ? row[0].x + 0.1 : -Infinity, cols.right),
    unit: part(cols.right, cols.qty),
    quantity: numeric(cols.qty, cols.price),
    price: numeric(cols.price, cols.total),
    amount: numeric(cols.total, Infinity),
    original: row.map((c) => c.original ?? c.text).join(' '),
  };
}
type Group = { page: number; y: number; parts: Fragment[] };
const hasFigures = (r: Fragment) => !!(r.quantity || r.price || r.amount);
const fields = ['label', 'unit', 'quantity', 'price', 'amount'] as const;
const compatible = (g: Group, r: Fragment) =>
  fields.every((key) => !r[key] || !g.parts.some((part) => part[key]));
function nearest(groups: Group[], r: Fragment) {
  return groups.reduce<Group | undefined>(
    (best, g) => (!best || Math.abs(g.y - r.y) < Math.abs(best.y - r.y) ? g : best),
    undefined,
  );
}
export function collectRows(rows: Fragment[], groups: Group[], issues: Set<string>) {
  // Independently positioned cells can appear above or below the printed item number.
  const local: Group[] = [];
  const add = (r: Fragment) => local.push({ page: r.page, y: r.y, parts: [r] });
  const previous = groups.at(-1);
  for (const r of rows) if (r.quantity) add(r);
  for (const r of rows) {
    if (r.quantity || !hasFigures(r)) continue;
    const target = nearest(local, r);
    if (target && Math.abs(target.y - r.y) <= 18 && compatible(target, r)) target.parts.push(r);
    else add(r);
  }
  for (const r of rows) {
    if (hasFigures(r) || !(r.label || r.unit)) continue;
    const target = nearest(
      local.filter((g) => g.parts.some(hasFigures)),
      r,
    );
    const distance = target ? Math.abs(target.y - r.y) : Infinity;
    if (
      target &&
      distance <= 18 &&
      compatible(target, r) &&
      !/^descripci[oó]n$/i.test(r.description)
    )
      target.parts.push(r);
    else add(r);
  }
  for (const group of local) {
    const positions = group.parts.filter((r) => hasFigures(r) || r.unit);
    if (positions.length) group.y = positions.reduce((s, r) => s + r.y, 0) / positions.length;
  }
  local.sort((a, b) => b.y - a.y);
  const first = local[0];
  if (
    first &&
    previous &&
    first.page !== previous.page &&
    previous.parts.some((r) => r.label) &&
    !previous.parts.some(hasFigures) &&
    first.parts.some(hasFigures) &&
    !first.parts.some((r) => r.label)
  ) {
    previous.parts.push(...first.parts);
  }
  for (const r of rows) {
    if (
      hasFigures(r) ||
      r.unit ||
      r.label ||
      !r.description ||
      /^descripci[oó]n$/i.test(r.description)
    )
      continue;
    const target = nearest(
      local.filter((g) => !g.parts.some((p) => /^descripci[oó]n$/i.test(p.description))),
      r,
    );
    if (target && Math.abs(target.y - r.y) < 38) target.parts.push(r);
    else if (previous && previous.page !== r.page && (!target || r.y > target.y))
      previous.parts.push(r);
    else issues.add('Texto sin partida clara. Pág. ' + r.page + ' · ' + r.original.slice(0, 100));
  }
  if (previous && first && previous.parts.includes(first.parts[0])) {
    previous.parts.push(...first.parts.filter((p) => !previous.parts.includes(p)));
    local.shift();
  }
  groups.push(...local);
}
export type RowEvidence = {
  id: string;
  page: number;
  original: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  amount: string;
  missingAmount: boolean;
  calculated?: string;
  notes: string[];
};
function product(quantity: string, price: string) {
  if (!/^\d+(?:[.,]\d{1,3})?$/.test(quantity) || !price) return;
  const [whole, decimal = ''] = quantity.split(/[.,]/);
  const thousandths = BigInt(whole + decimal.padEnd(3, '0'));
  return String((thousandths * BigInt(price) + 500n) / 1000n);
}
function quantityOf(
  value: string,
  price: string,
  total: string,
  decimalComma: boolean,
  notes: string[],
) {
  if (/^\d+(?:[.,]\d{1,2})?$/.test(value)) return value;
  if (
    /^\d{1,3}(?:\.\d{3})+(?:,\d{1,3})?$/.test(value) &&
    (/[,\s]/.test(value) || value.split('.').length > 2)
  ) {
    notes.push('Puntos de miles y coma decimal en la cantidad.');
    return value.replaceAll('.', '');
  }
  if (/^\d+[.,]\d{3}$/.test(value)) {
    const grouped = value.replace(/[.,]/, '');
    const decimalMatches = !!total && product(value, price) === total;
    const integerMatches = !!total && product(grouped, price) === total;
    if (integerMatches !== decimalMatches) {
      notes.push('Solo una lectura del separador concuerda con el total impreso.');
      return integerMatches ? grouped : value;
    }
    if (!total && decimalComma && value.includes(',')) {
      notes.push('Coma decimal consistente con la columna. Falta confirmar el total.');
      return value;
    }
  }
  notes.push('Cantidad desconocida o ambigua. Comprueba el separador.');
  return '';
}
export function assembleDetails(
  groups: Group[],
  pesos: (s: string) => string,
  issues: Set<string>,
  headers: string[],
) {
  const details: ItemDraft[] = [];
  const seen = new Set<string>();
  const decimalComma =
    groups.some((g) => g.parts.some((p) => /^\d+,\d{1,2}$/.test(p.quantity))) &&
    !groups.some((g) => g.parts.some((p) => /^\d+\.\d{1,2}$/.test(p.quantity)));
  for (const [index, g] of groups.entries()) {
    const parts = g.parts.sort((a, b) => a.page - b.page || b.y - a.y);
    const column = (key: (typeof fields)[number]) => parts.find((p) => p[key])?.[key] ?? '';
    const label = column('label');
    const heading = !parts.some((p) => hasFigures(p) || p.unit);
    const desc = parts
      .map((p) => p.description)
      .filter(Boolean)
      .join(' ');
    const origin = parts.map((p) => 'Pág. ' + p.page + ' · ' + p.original).join('\n');
    if (
      heading &&
      /^descripci[oó]n$/i.test(desc) &&
      groups[index + 1]?.parts.some((p) => p.label === label)
    ) {
      headers.push(origin);
      continue;
    }
    if (heading && !groups[index + 1]?.parts.some((p) => p.label.startsWith(label + '.')))
      issues.add('Confirma si se trata de un encabezado o una partida sin valores. ' + origin);
    if (!label) issues.add('Falta el número de partida. ' + origin);
    if (label && seen.has(label)) issues.add('Partida repetida. ' + origin);
    const segments = label.split('.');
    const n = Number(segments.pop());
    if (n > 1 && !seen.has([...segments, n - 1].join('.')))
      issues.add('Revisa la secuencia de partidas. ' + origin);
    seen.add(label);
    if (!desc) issues.add('Descripción ausente. ' + origin);
    const unit = column('unit'),
      price = column('price'),
      amount = column('amount'),
      raw = column('quantity');
    const normalized = unit
      .toUpperCase()
      .replace(/^(?:UN|UND|UNID|UNIDAD|UNI)\.?$/, 'UNI')
      .replace(/^GL\.$/, 'GL')
      .replace(/^M\.?$/, 'ML');
    const notes: string[] = [];
    const unitPrice = pesos(price),
      printed = pesos(amount);
    const quantity = heading ? '0' : quantityOf(raw, unitPrice, printed, decimalComma, notes);
    if (normalized !== unit) notes.push('Unidad de la columna · ' + unit + ' → ' + normalized);
    if ((unitPrice && price !== unitPrice) || (printed && amount !== printed))
      notes.push('Importes en pesos enteros con separadores de miles.');
    const calculated = heading ? undefined : product(quantity, unitPrice);
    if (!heading) {
      if (!amount) notes.push('Importe de línea ausente. El cálculo es solo una propuesta.');
      if (
        !unitPrice ||
        !printed ||
        calculated !== printed ||
        !/^(GL|M2|ML|M3|UNI)$/.test(normalized) ||
        !quantity
      )
        issues.add('Revisa unidad, cantidad y valores. ' + origin);
      if (/[.,]\d{3}$/.test(quantity))
        issues.add(
          'La cantidad ' +
            quantity +
            ' supera los dos decimales admitidos. Sin redondeo. ' +
            origin,
        );
    }
    const page = parts.find(hasFigures)?.page ?? g.page;
    details.push({
      item_number: label,
      description: desc,
      heading,
      unit: heading
        ? 'GL'
        : /^(GL|M2|ML|M3|UNI)$/.test(normalized)
          ? (normalized as ItemDraft['unit'])
          : '',
      quantity,
      unit_price: heading ? '0' : unitPrice,
      source_total: heading ? '' : printed,
      evidence: {
        id: page + '-' + index,
        page,
        original: origin,
        quantity: raw,
        unit,
        unitPrice: price,
        amount,
        missingAmount: !heading && !amount,
        calculated,
        notes,
      },
    });
  }
  return details;
}
