import { itemTotal } from '../components/projects/budget.ts';
import {
  assembleDetails,
  collectRows,
  fragment,
  tableColumns,
  type Fragment,
} from './budgetRows.ts';
import { civilDate } from './values.ts';

export type TextCell = { x: number; y: number; text: string; original?: string; width?: number };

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
        prev.original = (prev.original ?? prev.text) + (c.original ?? c.text);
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

function customerInfo(rows: string[]) {
  const names = new Set<string>(),
    ids = new Set<string>(),
    places = new Set<string>();
  let receiver = false;
  for (const line of rows) {
    if (/^emisor\b/i.test(line)) receiver = false;
    const name = line.match(
      /^(?:señor(?:es)?\s*(?:\(es\))?|cliente|receptor|raz[oó]n social (?:del )?receptor)\s*:?\s*(.*)/i,
    );
    if (name) {
      receiver = true;
      const value = name[1].split(/R\.?\s*U\.?\s*T\.?\s*:|fecha (?:de )?emisi[oó]n/i)[0].trim();
      if (value) names.add(value);
    }
    if (receiver || /rut (?:del )?(?:cliente|receptor)/i.test(line)) {
      const rut = line.match(
        /R\.?\s*U\.?\s*T\.?(?: (?:del )?(?:cliente|receptor))?\s*:?\s*([\d.]+\s*-\s*[\dk])\b/i,
      );
      if (rut) {
        ids.add(rut[1].replace(/\s/g, ''));
        receiver = false;
      }
    }
    const place = line.match(
      /^(?:edificio|inmueble|lugar de trabajo|direcci[oó]n (?:de (?:la )?)?obra|ubicaci[oó]n de obra)\s*[:-]\s*(.+)/i,
    );
    if (place) places.add(place[1]);
  }
  const only = (values: Set<string>) => (values.size === 1 ? [...values][0] : '');
  return {
    customer: only(names),
    rut: only(ids),
    work_place: only(places),
    ambiguous: [names, ids, places].some((v) => v.size > 1),
  };
}

function priceField(line: string) {
  if (/^total [ií]tem(?:s)?\b/i.test(line)) return 'total_cost';
  if (/^(?:(?:sub\s*total|total|suma)\s+)?costos?\b/i.test(line)) return 'total_cost';
  if (/^(?:total )?(?:gastos? generales|g\.?\s*g\.?|recargo)\b/i.test(line))
    return 'general_expenses';
  if (/^(?:total )?utilidad(?:es)?\b/i.test(line)) return 'utilities';
  if (/^(?:total |monto )?neto\b/i.test(line)) return 'total_net';
  if (/^i\.?\s*v\.?\s*a\b/i.test(line)) return 'iva';
  if (/^total(?: con iva| bruto| a pagar)?\s*[:$ ]+\s*\$?\s*\d/i.test(line)) return 'gross';
}
function amountLabel(line: string) {
  return pesos(line.match(/(?:\$|\s|:)\s*([\d. ]+)\s*$/)?.[1]);
}
function evidence(page: number, line: string) {
  return 'Pág. ' + (page + 1) + ' · ' + line.slice(0, 145);
}
export function extractBudget(pages: TextCell[][], filename = '') {
  const headers: string[] = [];
  const sources: {
    page: number;
    field: string;
    original: string;
    value: string;
    reason: string;
  }[] = [];
  const issues = new Set<string>(),
    warnings = new Set<string>();
  const result = {
    sheet: '',
    date: '',
    title: '',
    prepared_by: '',
    total_cost: '',
    general_expenses: '',
    utilities: '',
    total_net: '',
    iva: '',
    gross: '',
  };
  const meta: string[] = [];
  const groups: Parameters<typeof collectRows>[1] = [];
  let cols: ReturnType<typeof tableColumns>;
  let finished = false;
  let percent: string | null = null;
  const rates: Partial<Record<'general_expenses' | 'utilities', number>> = {};

  const source = new Map<string, string>();
  function assign(field: keyof typeof result, value: string, origin: string) {
    if (!value || (result[field] && result[field] !== value)) {
      warnings.add(field);
      issues.add('Dato inválido o contradictorio. ' + (source.get(field) ?? '') + ' ' + origin);
    }
    result[field] = warnings.has(field) ? '' : value;
    source.set(field, origin);
  }
  for (const [page, cells] of pages.entries()) {
    const rows = lines(cells);
    const header = (row: TextCell[]) =>
      row.some((c) => /^(?:[ií]tem|n[º°o.]\.?|n[uú]mero)$/i.test(c.text)) &&
      /cant|descri/i.test(text(row)) &&
      /precio|total|p\.?u|valor/i.test(text(row));
    const head = rows.findIndex(header);
    let active = head < 0 && !!cols && !finished;
    const fragments: Fragment[] = [];
    for (const [index, row] of rows.entries()) {
      const line = text(row),
        origin = evidence(page, line);
      if (header(row)) {
        cols = tableColumns(row);
        if (!cols) {
          issues.add('No se identificaron las columnas de la tabla. ' + origin);
          active = false;
          continue;
        }
        active = true;
        finished = false;
        continue;
      }
      if (/^(?:revisi[oó]n|alternativa|versi[oó]n|informe|copia)\b/i.test(line))
        issues.add('Confirma la versión del documento. ' + origin);
      const field = priceField(line);
      if (
        field &&
        (row[0].x >= (cols?.right ?? 0) || !active || amountLabel(line) || /%/.test(line))
      ) {
        active = false;
        finished = true;
        const amount = amountLabel(line);
        sources.push({
          page: page + 1,
          field,
          original: row.map((c) => c.original ?? c.text).join(' '),
          value: amount,
          reason: amount ? 'Importe impreso en CLP' : 'Revisar porcentaje o importe',
        });
        const rate = line.match(/(?:^|[^\d.,+-])(\d{1,6}(?:[,.]\d{1,2})?)\s*%/);
        if (rate && !amount && !/%\s*$/.test(line)) {
          // An unreadable printed amount must not be replaced with a calculated fee.
          warnings.add(field);
          issues.add('El importe junto al porcentaje es ambiguo. ' + origin);
        }
        if (!rate && line.includes('%')) issues.add('Porcentaje no reconocido. ' + origin);
        if ((field === 'general_expenses' || field === 'utilities') && rate) {
          const nextRate = Number(rate[1].replace(',', '.'));
          if (
            (rates[field] != null && rates[field] !== nextRate) ||
            line.match(/%/g)?.length !== 1
          ) {
            warnings.add(field);
            issues.add('Porcentajes ambiguos. ' + origin);
          } else rates[field] = nextRate;
        }
        if (field === 'general_expenses' && /utilidad|recargo|\bU\.?(?:\s|$)/i.test(line)) {
          assign('utilities', '0', origin);
          rates.utilities = 0;
          sources[sources.length - 1].reason =
            'Recargo combinado. La utilidad separada queda en cero por convención del formulario. Confirma el desglose.';
          issues.add('Recargo agrupado. Verifica el desglose antes de guardar. ' + origin);
        }
        if (amount || !rate) assign(field, amount, origin);
        continue;
      }
      if (/^(?:sub\s*total|p[aá]gina|transporte|arrastre)\b/i.test(line)) continue;
      if (
        !active ||
        !cols ||
        /^(?:cliente|rut|edificio|inmueble|lugar de trabajo|direcci[oó]n|realizado|folio|fecha|presupuesto|proyecto|obra|t[ií]tulo|cotizaci[oó]n)\s*[:# ]/i.test(
          line,
        )
      ) {
        meta.push(line);
        for (const m of line.matchAll(
          /\b(?:folio|presupuesto|cotizaci[oó]n(?: de obra)?)\s*(?:n[uú]mero|[nº°o.#:\s])*\s*(\d+(?:-\d+)?)\b/gi,
        ))
          assign('sheet', m[1], origin);
        const when = line.match(/\bfecha\s*:?\s*(.+)/i);
        if (when) assign('date', date(when[1]), origin);
        const author = line.match(
          /realiz(?:ado(?: por)?|ó)\s*:?\s*(.+?)(?=\s+(?:folio|fecha)\b|$)/i,
        );
        if (author) assign('prepared_by', author[1].trim(), origin);
        const title = line.match(/^(?:obra|t[ií]tulo|trabajo|proyecto)\s*:\s*(.+)/i);
        if (title) assign('title', title[1], origin);
        else if (
          index === head - 1 &&
          !/\b(?:folio|fecha|realizado por|rut)\b|@/i.test(line) &&
          !result.title &&
          !/^(?:folio|fecha|realizado|presupuesto|rut|cliente|inmueble|edificio|cotizaci[oó]n)\s*[:#]/i.test(
            line,
          )
        )
          result.title = line;
        continue;
      }
      fragments.push(fragment(row, cols, page + 1));
    }
    collectRows(fragments, groups, issues);
  }
  const details = assembleDetails(groups, pesos, issues, headers);
  const items = details.filter((i) => !i.heading);
  const complete = items.length > 0 && items.every((i) => itemTotal(i) !== null);
  const printedSum = items.reduce((s, i) => s + Number(i.source_total || 0), 0);
  const cost = details.reduce((s, i) => s + (itemTotal(i) ?? 0), 0);
  const fileSheet = filename.match(
    /^(?:folio\s*|presupuesto\s*)?(\d{3,}(?:-\d+)?)(?=[\s_.-])/i,
  )?.[1];
  if (result.sheet && fileSheet && fileSheet !== result.sheet)
    issues.add(
      'Folio impreso ' +
        result.sheet +
        ' y archivo ' +
        fileSheet +
        ' distintos. Verifica la obra sin sobrescribir otro folio.',
    );
  const taxLabelConflict =
    !!result.iva &&
    !!result.total_cost &&
    !result.general_expenses &&
    !result.utilities &&
    !result.gross &&
    Number(result.total_cost) + Number(result.iva) === Number(result.total_net) &&
    Math.round(Number(result.total_cost) * 0.19) === Number(result.iva);
  if (taxLabelConflict) {
    result.gross = result.total_net;
    result.total_net = result.total_cost;
    issues.add(
      'El rótulo TOTAL NETO incluye el IVA según la suma impresa. Confirma la base antes de guardar. ' +
        source.get('total_net'),
    );
  }
  if (result.total_cost && printedSum !== Number(result.total_cost))
    issues.add(
      'Suma de líneas impresas $' +
        printedSum.toLocaleString('es-CL') +
        ' · Diferencia con costo declarado $' +
        (printedSum - Number(result.total_cost)).toLocaleString('es-CL') +
        '.',
    );
  if (!details.some((i) => !i.heading))
    issues.add('No se identificaron partidas con precio. Comprueba la tabla completa.');
  if (complete && result.total_cost && cost !== Number(result.total_cost))
    issues.add('Las partidas no suman el costo directo. ' + source.get('total_cost'));
  for (const key of ['general_expenses', 'utilities'] as const) {
    const rate = rates[key];
    if (
      rate != null &&
      ((complete && (!result.total_cost || Number(result.total_cost) === cost)) || rate === 0)
    ) {
      const calculated = Number((BigInt(cost) * BigInt(Math.round(rate * 100)) + 5000n) / 10000n);
      if (!result[key] && !warnings.has(key)) {
        result[key] = String(calculated);
        const sourceRate = sources.find((s) => s.field === key);
        if (sourceRate) {
          sourceRate.value = result[key];
          sourceRate.reason = sourceRate.reason.includes('combinado')
            ? sourceRate.reason
            : rate === 0
              ? 'Cero por porcentaje explícito.'
              : 'Calculado sobre el costo de las partidas con el porcentaje impreso.';
        }
      }
      if (Number(result[key]) !== calculated)
        issues.add(
          'El porcentaje no coincide con el monto de ' +
            (key === 'utilities' ? 'utilidad' : 'gastos generales') +
            '.',
        );
    }
  }
  if (
    !warnings.size &&
    complete &&
    result.utilities &&
    result.general_expenses &&
    rates.utilities != null &&
    rates.general_expenses != null
  ) {
    const combined = Math.round((rates.utilities + rates.general_expenses) * 100);
    if (
      Math.round((cost * combined) / 10000) ===
      Number(result.general_expenses) + Number(result.utilities)
    )
      percent = String(combined / 100);
  }
  if (!result.general_expenses || !result.utilities)
    issues.add('Confirma los gastos generales y la utilidad. Si no corresponden, ingresa cero.');
  const net = Number(result.total_net);
  if (result.total_cost && result.general_expenses && result.utilities && result.total_net) {
    const diff =
      net - Number(result.total_cost) - Number(result.general_expenses) - Number(result.utilities);
    if (diff)
      issues.add(
        'Diferencia de $' +
          Math.abs(diff).toLocaleString('es-CL') +
          ' entre el neto impreso y sus componentes. Revisa el original.',
      );
  }
  if (
    !result.total_net ||
    (complete && net !== cost + Number(result.general_expenses) + Number(result.utilities))
  )
    issues.add(
      'Neto ausente o diferente de las partidas y recargos. ' + (source.get('total_net') ?? ''),
    );
  if (
    (result.iva && Number(result.iva) !== Math.round(net * 0.19)) ||
    (result.gross && Number(result.gross) !== net + Math.round(net * 0.19))
  )
    issues.add('Revisa IVA y total con IVA del PDF.');
  const titleCodes = new Set(result.title.match(/\b[A-Z]{1,3}\d{2,}\b/g) ?? []);
  if (titleCodes.size)
    for (const i of items) {
      const other = i.description.match(/\b[A-Z]{1,3}\d{2,}\b/g)?.filter((c) => !titleCodes.has(c));
      if (other?.length)
        issues.add(
          'Pág. ' +
            i.evidence?.page +
            ' · Código distinto del título en la partida ' +
            i.item_number +
            ' · ' +
            other.join(', ') +
            '. Confirma el alcance.',
        );
    }
  const info = customerInfo(meta);
  if (info.ambiguous)
    issues.add('Hay datos distintos de cliente o inmueble. Verifica el original.');
  if (!result.sheet || !result.date || !result.title)
    issues.add('Revisa folio, fecha y título de la obra.');
  return {
    ...result,
    ...info,
    percent,
    details,
    headers,
    sources,
    taxLabelConflict,
    printedSum,
    fileSheet,
    warnings: [...warnings],
    issues: [...issues],
  };
}

export function extractInvoice(input: TextCell[] | TextCell[][]) {
  const pages = Array.isArray(input[0]) ? (input as TextCell[][]) : [input as TextCell[]];
  const descriptionFolios = new Map<string, string>();
  const invoiceRows = pages.map(lines);
  const byPage = invoiceRows.map((rows, page) => {
    // Una subcolumna tributaria puede quedar por debajo del encabezado de la tabla.
    for (const [index, row] of rows.entries()) {
      const desc = row.find((c) => /^descripci[oó]n$/i.test(c.text));
      const qty = row.find((c) => /^cantidad$/i.test(c.text));
      if (!desc || !qty || qty.x <= desc.x) continue;
      const next = rows
        .slice(index + 1, index + 4)
        .find((r) => r[0].y >= desc.y - 65 && r.some((c) => c.x < qty.x));
      if (!next) continue;
      const line = text(next.filter((c) => c.x < qty.x));
      const ref = line.match(/^-?\s*(\d{3,}(?:-\d+)?)\s*,(?:\s|$)/)?.[1];
      if (ref) descriptionFolios.set(ref, evidence(page, line));
    }
    // El recuadro del SII puede compartir altura con otras líneas del emisor.
    return rows.map((row, index) => {
      const line = text(row);
      if (!/^N[º°o]\.?\s*\d+$/i.test(line)) return line;
      const header = rows
        .slice(0, index)
        .some((r) =>
          r.some(
            (c) =>
              /factura(?:\s+electr[oó]nica)?$/i.test(c.text) &&
              c.y - row[0].y <= 45 &&
              Math.abs(c.x - row[0].x) < 130,
          ),
        );
      return header ? 'Factura ' + line : line;
    });
  });
  const rows = byPage.flat();
  const all = rows.join('\n');
  const warnings: string[] = [];
  const sources: string[] = [];
  let offset = 0;
  const origins = byPage.flatMap((page, p) =>
    page.map((line, j) => {
      offset += line.length + 1;
      return {
        page: p + 1,
        end: offset,
        raw: invoiceRows[p][j].map((c) => c.original ?? c.text).join(' '),
      };
    }),
  );
  function unique(re: RegExp, label: string, parse = (s: string) => s.trim()) {
    const values = [
      ...new Set(
        Array.from(all.matchAll(re), (m) => {
          const value = parse(m[1]);
          const position = (m.index ?? 0) + m[0].search(/\S/);
          const origin = origins.find((row) => row.end > position);
          const reason =
            parse === pesos ? 'CLP enteros' : parse === date ? 'fecha ISO' : 'texto del documento';
          sources.push(
            'Pág. ' +
              (origin?.page ?? '?') +
              ' · ' +
              (origin?.raw ?? m[0].trim()) +
              ' → ' +
              (value || 'revisar') +
              ' (' +
              reason +
              ')',
          );
          return value;
        }),
      ),
    ];
    if (values.length > 1 || values.includes('')) {
      warnings.push(label);
      return '';
    }
    return values[0] ?? '';
  }
  const info = customerInfo(rows);
  const issues: string[] = [];
  const sii_number = unique(
    /\bfactura(?:\s+electr[oó]nica)?\s*(?:N[º°o.]?\.?|n[uú]mero)?\s*[:#-]?\s*(\d+)\b/gim,
    'número SII',
  );
  if (warnings.includes('número SII')) {
    return {
      sii_number: '',
      hes: '',
      sources,
      sheet: '',
      issue_date: '',
      rut: '',
      customer: '',
      net_amount: '',
      iva_amount: '',
      total_amount: '',
      payment_method: '',
      purchase_order_number: '',
      reference_text: '',
      warnings: [
        'Varias facturas o números SII contradictorios. Separa los documentos antes de importar.',
      ],
      issues: byPage.flatMap((page, i) =>
        page.filter((r) => /factura|^N[º°o]/i.test(r)).map((r) => evidence(i, r)),
      ),
    };
  }
  const references = rows.filter((s) =>
    /\b(?:H\.?E\.?S\.?|referencias?|orden\s+(?:de\s+)?compra|O\.?\s*C\.?|cot(?:izaci[oó]n)?|cuota|presupuesto|folio)\b/i.test(
      s,
    ),
  );
  const sheet = unique(
    /\b(?:cot(?:izaci[oó]n)?\.?|folio|presupuesto)(?: de obra)?\s*(?:N[º°o.]?\.?)?\s*[:#-]?\s*(\d+(?:-\d+)?)\b/gi,
    'folio',
  );
  if (
    descriptionFolios.size > 1 ||
    (sheet && descriptionFolios.size && !descriptionFolios.has(sheet))
  ) {
    warnings.push('folio');
    issues.push(...descriptionFolios.values());
  }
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
  if (!sii_number) issues.push('No se pudo leer el número SII. Ingrésalo antes de guardar.');
  if (!net_amount || !iva_amount || !total_amount) issues.push('Revisa los importes que faltan.');
  if (info.ambiguous) issues.push('Revisa los datos del receptor.');
  const hes = unique(
    /\bH\.?E\.?S\.?\s*(?:N[º°o.]?\.?)?\s*[:#-]?\s*((?=[\w-]*\d)[A-Z0-9][\w-]*)/gi,
    'HES',
  );
  const fields = {
    sii_number,
    hes,
    sources,
    sheet: warnings.includes('folio')
      ? ''
      : sheet ||
        [...descriptionFolios.keys()][0] ||
        unique(/descripci[oó]n[^\n]*cantidad[^\n]*\n\s*-?\s*(\d{3,}(?:-\d+)?)\s*,/gi, 'folio'),
    issue_date: unique(/fecha\s*(?:de\s*)?emisi[oó]n\s*:?\s*([^\n]+)/gi, 'fecha de emisión', date),
    rut: info.rut,
    customer: info.customer,
    net_amount,
    iva_amount,
    total_amount,
    payment_method: unique(/forma\s*(?:de\s*)?pago\s*:?\s*([^\n]+)/gi, 'forma de pago'),
    purchase_order_number: unique(
      /\b(?:orden\s+(?:de\s+)?compra|O\.?\s*C\.?)\s*(?:n[uú]mero|N[º°o.]?\.?)?\s*[:#-]?\s*((?=[\w./-]*\d)[A-Z0-9][\w./-]*)/gi,
      'orden de compra',
    ),
    reference_text: [...new Set(references)].join('\n'),
    ...(quota && !warnings.includes('cuota') ? { installment_number: n } : {}),
    warnings,
    issues,
  };
  if (!fields.sheet) issues.push('Sin folio inequívoco. Selecciona la obra manualmente.');
  if (!fields.purchase_order_number) issues.push('Verifica si corresponde una orden de compra.');
  if (/^contado\b/i.test(fields.payment_method))
    issues.push('Contado indica la forma de pago. Verifica el abono antes de marcar como pagada.');
  if (!sheet && fields.sheet) {
    issues.push('Folio sugerido por la descripción. Confirma la asociación.');
    sources.push(...descriptionFolios.values());
  }
  if (!fields.issue_date) issues.push('Revisa la fecha de emisión.');
  if (!info.rut) issues.push('Comprueba el RUT del receptor.');
  if (warnings.length)
    byPage.forEach((page, i) =>
      page
        .filter((r) => /neto|total|IVA|folio|cotiz|cuota|orden|fecha/i.test(r))
        .forEach((r) => issues.push(evidence(i, r))),
    );
  return fields;
}
