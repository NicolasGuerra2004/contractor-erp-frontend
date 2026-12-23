import type { Client } from '../../types/client.types';
import { civilDate, integer, santiagoToday } from '../../utils/values.ts';
import type {
  BudgetItem,
  PaymentMode,
  PlannedPayment,
  ProjectInput,
  ProjectPatch,
  ProjectRecord,
  ProjectStatus,
  Unit,
} from '../../types/project.types';

export interface ItemDraft {
  evidence?: import('../../utils/budgetRows.ts').RowEvidence;
  item_number: string | number;
  heading?: boolean;
  source_total?: string;
  description: string;
  unit: Unit | '';
  quantity: string;
  unit_price: string;
}

export interface ProjectDraft {
  client: Client | null;
  requires_order?: boolean | null;
  sheet: string;
  additional_number?: number;
  parent_project_id?: string;
  title: string;
  date: string;
  work_place: string;
  assignee: string;
  assignee_email: string;
  prepared_by: string;
  percent: string | null;
  source?: {
    requiresReview?: boolean;
    confirmed?: boolean;
    total_net: string;
    total_cost: string;
    general_expenses: string;
    utilities: string;
  };
  status: ProjectStatus;
  payment_modality: PaymentMode;
  // null preserves a legacy folio. Undefined uses the proposed distribution.
  payment_plan?: { amount: string; expected_date: string }[] | null;
  advanceRate?: string;
  adjustSecond?: boolean;
  total_cost: string;
  general_expenses: string;
  utilities: string;
  total_net: string;
  details: ItemDraft[];
}

export function initialDraft(project?: ProjectRecord): ProjectDraft {
  return {
    client: project?.client ?? null,
    requires_order: project?.requires_order,
    sheet: String(project?.sheet ?? ''),
    additional_number: project?.additional_number || undefined,
    parent_project_id: project?.parent_project?.id,
    title: project?.title ?? '',
    date: project?.date.slice(0, 10) ?? santiagoToday(),
    work_place: project?.work_place ?? '',
    assignee: project?.assignee ?? '',
    assignee_email: project?.assignee_email ?? '',
    prepared_by: project?.prepared_by ?? '',
    percent: project
      ? project.markup_bps == null
        ? null
        : String(project.markup_bps / 100)
      : '20',
    status: project?.status ?? 'PENDING',
    payment_modality: project?.payment_modality ?? 'SINGLE_PAYMENT',
    payment_plan: project
      ? (project.payment_plan?.map((p) => ({
          amount: String(p.amount),
          expected_date: p.expected_date ?? '',
        })) ?? null)
      : undefined,
    total_cost: String(project?.total_cost ?? ''),
    general_expenses: String(project?.general_expenses ?? ''),
    utilities: String(project?.utilities ?? ''),
    total_net: String(project?.total_net ?? ''),
    details:
      project?.details.map((row) => ({
        item_number: row.item_number,
        heading: row.heading,
        description: row.description,
        unit: row.unit,
        quantity: String(row.quantity),
        unit_price: String(row.unit_price),
      })) ?? [],
  };
}

export function nextAvailableAdditionalNumber(used: number[]) {
  const taken = new Set(used);
  let number = 1;
  while (taken.has(number)) number++;
  return number;
}

export function additionalProjectDraft(parent: ProjectRecord): ProjectDraft {
  return {
    ...initialDraft(),
    client: parent.client,
    requires_order: parent.client.requires_order,
    sheet: String(parent.sheet),
    additional_number: nextAvailableAdditionalNumber(
      (parent.related_projects ?? []).map((item) => item.additional_number),
    ),
    parent_project_id: parent.id,
    title: parent.title + ' — adicional',
    work_place: parent.work_place ?? '',
    assignee: parent.assignee ?? '',
    assignee_email: parent.assignee_email ?? '',
    prepared_by: parent.prepared_by ?? '',
  };
}

export function itemTotal(row: ItemDraft) {
  if (row.heading) return 0;
  const quantity = Number(row.quantity.replace(',', '.'));
  if (
    !/^\d+([.,]\d{1,2})?$/.test(row.quantity) ||
    !Number.isFinite(quantity) ||
    quantity < 0.01 ||
    quantity > 99999999.99 ||
    !integer(row.unit_price)
  )
    return null;
  const hundredths = Math.round(quantity * 100);
  if (hundredths / 100 !== quantity) return null;
  const total = (BigInt(hundredths) * BigInt(row.unit_price) + 50n) / 100n;
  return total <= 2147483647n ? Number(total) : null;
}

export function withVat(net: number) {
  return net + Math.round((net * 19) / 100);
}

export function nextInstallment(project: ProjectRecord) {
  return project.payment_plan
    ?.map((_, index) => index + 1)
    .find(
      (n) =>
        !project.invoices.some(
          (i) => i.sii_number != null && i.status !== 'CANCELLED' && i.installment_number === n,
        ),
    );
}

export function paymentLabel(mode: PaymentMode, number: number) {
  if (mode === 'SINGLE_PAYMENT' && number === 1) return 'Pago único';
  if (mode === 'DOWN_PAYMENT' && number <= 2) return number === 1 ? 'Anticipo' : 'Saldo';
  return 'Cuota ' + number;
}

function validAdvance(rate: string) {
  return /^\d{1,2}([.,]\d{1,2})?$/.test(rate) && Number(rate.replace(',', '.')) > 0;
}

export function paymentRows(draft: ProjectDraft, equal = false) {
  if (draft.payment_plan === null) return [];
  const gross = withVat(Number(draft.total_net));
  const count =
    draft.payment_modality === 'SINGLE_PAYMENT'
      ? 1
      : draft.payment_modality === 'DOWN_PAYMENT'
        ? 2
        : 3;
  const rows = Array.from({ length: count }, (_, i) => ({
    amount:
      !equal && draft.payment_plan
        ? draft.payment_plan[i].amount
        : String(Math.floor(gross / count) + Number(i < gross % count)),
    expected_date: draft.payment_plan?.[i]?.expected_date ?? '',
  }));
  if (count === 2 && draft.advanceRate !== undefined) {
    if (!validAdvance(draft.advanceRate)) return rows.map((row) => ({ ...row, amount: '' }));
    const rate = Number(draft.advanceRate.replace(',', '.'));
    rows[0].amount = String(Math.round((gross * Math.round(rate * 100)) / 10000));
  }
  const balance = !equal && count === 3 && draft.adjustSecond ? 1 : count - 1;
  rows[balance].amount = String(
    gross -
      rows.reduce((sum, row, i) => (i === balance ? sum : sum + (Number(row.amount) || 0)), 0),
  );
  return rows;
}

export function editPayment(draft: ProjectDraft, index: number, amount: string) {
  const rows = paymentRows(draft);
  rows[index].amount = amount;
  return { payment_plan: rows, adjustSecond: index === 2 };
}

export function paymentIssue(draft: ProjectDraft) {
  if (draft.payment_plan === null) return;
  const rows = paymentRows(draft);
  const rate = draft.advanceRate;
  if (draft.payment_modality === 'DOWN_PAYMENT' && rate !== undefined && !validAdvance(rate))
    return 'El anticipo debe dejar un saldo por pagar. Usa un porcentaje entre 0,01 % y 99,99 %.';
  if (rows.some((row) => row.expected_date && !civilDate(row.expected_date)))
    return 'Revisa las fechas previstas.';
  if (
    rows.some((row) => !/^\d+$/.test(row.amount) || (rows.length > 1 && Number(row.amount) < 1)) ||
    rows.reduce((sum, row) => sum + Number(row.amount), 0) !== withVat(Number(draft.total_net))
  )
    return 'Cada pago debe ser al menos $1 y la suma debe coincidir con el total con IVA.';
}

function plannedPayments(draft: ProjectDraft): PlannedPayment[] {
  return paymentRows(draft).map((p) => ({
    amount: Number(p.amount),
    expected_date: p.expected_date || null,
  }));
}

export function equivalentPercent(draft: ProjectDraft) {
  const cost = Number(draft.total_cost);
  if (!cost || !integer(draft.general_expenses) || !integer(draft.utilities)) return null;
  const bps = Math.round(
    ((Number(draft.general_expenses) + Number(draft.utilities)) * 10000) / cost,
  );
  return bps > 99999999 ? null : String(bps / 100);
}

export function recalculate(draft: ProjectDraft): ProjectDraft {
  // An incomplete source has no trustworthy calculated total, even if other lines add up.
  if (
    draft.source &&
    (!draft.details.some((i) => !i.heading) || draft.details.some((i) => itemTotal(i) === null))
  ) {
    return { ...draft, total_cost: '', total_net: '' };
  }
  const cost = draft.details.reduce((sum, row) => sum + (itemTotal(row) ?? 0), 0);
  const rate = draft.percent?.replace(',', '.');
  const amount =
    rate == null
      ? draft.general_expenses
      : /^\d{1,6}(?:\.\d{1,2})?$/.test(rate)
        ? String((BigInt(cost) * BigInt(Math.round(Number(rate) * 100)) + 5000n) / 10000n)
        : '';
  // Switching modes without changing the amount must preserve historical allocations.
  const keepSplit =
    rate != null &&
    amount !== '' &&
    integer(draft.general_expenses) &&
    integer(draft.utilities) &&
    Number(amount) === Number(draft.general_expenses) + Number(draft.utilities);
  const expenses = keepSplit ? draft.general_expenses : amount;
  const utilities = rate == null || keepSplit ? draft.utilities : '0';
  return {
    ...draft,
    total_cost: String(cost),
    general_expenses: expenses,
    utilities,
    total_net:
      integer(amount) && integer(utilities)
        ? String(cost + Number(expenses) + Number(utilities))
        : '',
  };
}

export function breakdown(draft: ProjectDraft) {
  const amounts = [draft.total_cost, draft.general_expenses, draft.utilities];
  return amounts.every((value) => integer(value || '0'))
    ? amounts.reduce((sum, value) => sum + Number(value), 0)
    : null;
}

export function validateGeneral(draft: ProjectDraft) {
  if (
    draft.assignee_email.trim() &&
    (!draft.assignee.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(draft.assignee_email.trim()))
  )
    return 'Si indicas un correo, escribe también el nombre del responsable y verifica el formato del correo.';
  if (!draft.client) return 'Selecciona o registra un cliente.';
  if (!integer(draft.sheet) || Number(draft.sheet) < 1)
    return 'Escribe el número de folio sin puntos ni letras, entre 1 y 2.147.483.647.';
  if (!draft.title.trim()) return 'Ingresa el título del proyecto.';
  if (!civilDate(draft.date)) return 'Selecciona una fecha comercial válida.';
}

export function needsSourceReview(draft: ProjectDraft) {
  const s = draft.source;
  return (
    !!s &&
    (s.requiresReview ||
      s.total_cost !== draft.total_cost ||
      s.total_net !== draft.total_net ||
      s.general_expenses !== draft.general_expenses ||
      s.utilities !== draft.utilities ||
      draft.details.some(
        (i) => !i.heading && (!i.source_total || itemTotal(i) !== Number(i.source_total)),
      ))
  );
}
export function validateBudget(draft: ProjectDraft) {
  if (draft.source && draft.details.some((i) => !i.heading && itemTotal(i) === null))
    return 'Corrige cantidades y precios pendientes. El sistema admite hasta dos decimales sin redondear el PDF.';
  if (draft.percent !== null && !/^\d{1,6}(?:[.,]\d{1,2})?$/.test(draft.percent))
    return 'Ingresa un recargo de 0 % a 999.999,99 % con hasta dos decimales. Por ejemplo, 12,5.';
  if (!draft.details.some((d) => !d.heading))
    return 'Agrega al menos una partida con cantidad y precio unitario.';
  if (draft.percent === null && (!integer(draft.general_expenses) || !integer(draft.utilities)))
    return 'Ingresa un monto fijo en pesos enteros, incluido el cero.';
  const sum = breakdown(draft);
  if (sum == null || !integer(draft.total_net))
    return 'Revisa los precios y el recargo. El total neto debe quedar entre $0 y $2.147.483.647.';
  if (sum > 0 && Number(draft.total_net) !== sum)
    return 'El total neto debe coincidir con la suma del costo, los gastos generales y la utilidad.';
  const numbers = new Set<string>();
  for (const row of draft.details) {
    const label = String(row.item_number);
    if (!/^[1-9]\d*(?:\.\d+)*$/.test(label) || label.length > 50 || numbers.has(label))
      return 'Cada partida necesita un número único, por ejemplo 1 o 1.1.';
    numbers.add(label);
    if (!row.heading && !row.unit) return 'Selecciona la unidad de la partida ' + label + '.';
    if (!row.description.trim()) return `Falta la descripción de la partida ${row.item_number}.`;
    if (!row.heading && !integer(row.unit_price))
      return `Revisa el precio unitario de la partida ${label}. Ingresa pesos enteros.`;
    if (itemTotal(row) === null)
      return `En la partida ${label}, usa una cantidad entre 0,01 y 99.999.999,99. El total de la partida no puede superar $2.147.483.647.`;
  }
  if (
    draft.details.reduce((s, d) => s + itemTotal(d)!, 0) !== Number(draft.total_cost) ||
    sum !== Number(draft.total_net)
  )
    return 'Revisa la suma de partidas y el neto.';
  if (needsSourceReview(draft) && !draft.source?.confirmed)
    return 'Revisa las diferencias del PDF y confirma los valores corregidos antes de continuar.';
}

export function projectInput(draft: ProjectDraft): ProjectInput {
  if (!draft.client) throw new Error('Falta el cliente');
  return {
    client_id: draft.client.id,
    ...(draft.requires_order != null && { requires_order: draft.requires_order }),
    sheet: Number(draft.sheet),
    ...(draft.additional_number
      ? {
          additional_number: draft.additional_number,
          parent_project_id: draft.parent_project_id,
        }
      : {}),
    title: draft.title.trim(),
    work_place: draft.work_place.trim() || undefined,
    assignee: draft.assignee.trim() || undefined,
    assignee_email: draft.assignee_email.trim() || null,
    prepared_by: draft.prepared_by.trim() || null,
    date: draft.date,
    status: draft.status,
    payment_modality: draft.payment_modality,
    ...(draft.payment_plan === null ? {} : { payment_plan: plannedPayments(draft) }),
    markup_bps:
      draft.percent === null ? null : Math.round(Number(draft.percent.replace(',', '.')) * 100),
    total_cost: Number(draft.total_cost),
    general_expenses: Number(draft.general_expenses),
    utilities: Number(draft.utilities),
    total_net: Number(draft.total_net),
    details: draft.details.map((row): BudgetItem => ({
      item_number: row.item_number,
      description: row.description.trim(),
      heading: !!row.heading,
      unit: row.unit as Unit,
      quantity: row.heading ? 0 : Number(row.quantity.replace(',', '.')),
      unit_price: row.heading ? 0 : Number(row.unit_price),
      total: itemTotal(row)!,
    })),
  };
}

export function projectChanges(initial: ProjectDraft, input: ProjectInput): ProjectPatch {
  const original = projectInput(initial);
  const changes: ProjectPatch = {};
  for (const key of Object.keys(input) as (keyof ProjectInput)[]) {
    if (key === 'payment_plan' && JSON.stringify(input[key]) === JSON.stringify(original[key]))
      continue;
    if (
      key === 'sheet' ||
      key === 'details' ||
      key === 'additional_number' ||
      key === 'parent_project_id' ||
      input[key] === original[key]
    )
      continue;
    if (key === 'work_place' || key === 'assignee') changes[key] = input[key] ?? null;
    else Object.assign(changes, { [key]: input[key] });
  }
  // Both arrays use the same serializer without IDs or ORM metadata.
  if (JSON.stringify(input.details) !== JSON.stringify(original.details))
    changes.details = input.details;
  return changes;
}
