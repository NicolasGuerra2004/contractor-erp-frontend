import type { Client } from '../../types/client.types';
import { civilDate, integer, santiagoToday } from '../../utils/values.ts';
import type {
  BudgetItem,
  PaymentMode,
  ProjectInput,
  ProjectPatch,
  ProjectRecord,
  ProjectStatus,
  Unit,
} from '../../types/project.types';

export interface ItemDraft {
  item_number: number;
  description: string;
  unit: Unit;
  quantity: string;
  unit_price: string;
}

export interface ProjectDraft {
  client: Client | null;
  sheet: string;
  title: string;
  date: string;
  work_place: string;
  assignee: string;
  status: ProjectStatus;
  payment_modality: PaymentMode;
  total_cost: string;
  general_expenses: string;
  utilities: string;
  total_net: string;
  details: ItemDraft[];
}

export function initialDraft(project?: ProjectRecord): ProjectDraft {
  return {
    client: project?.client ?? null,
    sheet: String(project?.sheet ?? ''),
    title: project?.title ?? '',
    date: project?.date.slice(0, 10) ?? santiagoToday(),
    work_place: project?.work_place ?? '',
    assignee: project?.assignee ?? '',
    status: project?.status ?? 'PENDING',
    payment_modality: project?.payment_modality ?? 'SINGLE_PAYMENT',
    total_cost: String(project?.total_cost ?? ''),
    general_expenses: String(project?.general_expenses ?? ''),
    utilities: String(project?.utilities ?? ''),
    total_net: String(project?.total_net ?? ''),
    details:
      project?.details.map((row) => ({
        item_number: row.item_number,
        description: row.description,
        unit: row.unit,
        quantity: String(row.quantity),
        unit_price: String(row.unit_price),
      })) ?? [],
  };
}

export function itemTotal(row: ItemDraft) {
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

export function breakdown(draft: ProjectDraft) {
  const amounts = [draft.total_cost, draft.general_expenses, draft.utilities];
  return amounts.every((value) => integer(value || '0'))
    ? amounts.reduce((sum, value) => sum + Number(value), 0)
    : null;
}

export function validateGeneral(draft: ProjectDraft) {
  if (!draft.client) return 'Selecciona o registra un cliente.';
  if (!integer(draft.sheet) || Number(draft.sheet) < 1)
    return 'El folio debe ser un entero entre 1 y 2.147.483.647.';
  if (!draft.title.trim()) return 'Ingresa el título del proyecto.';
  if (!civilDate(draft.date)) return 'Selecciona una fecha comercial válida.';
}

export function validateBudget(draft: ProjectDraft) {
  const sum = breakdown(draft);
  if (sum == null || !integer(draft.total_net))
    return 'Ingresa el total neto y utiliza pesos enteros entre 0 y 2.147.483.647.';
  if (sum > 0 && Number(draft.total_net) !== sum)
    return 'El total neto debe coincidir con la suma del costo, los gastos generales y la utilidad.';
  const numbers = new Set<number>();
  for (const row of draft.details) {
    if (!integer(String(row.item_number)) || row.item_number < 1 || numbers.has(row.item_number))
      return 'Cada partida necesita un número positivo y único de hasta 2.147.483.647.';
    numbers.add(row.item_number);
    if (!row.description.trim()) return `Falta la descripción de la partida ${row.item_number}.`;
    if (itemTotal(row) === null)
      return `Partida ${row.item_number}: usa una cantidad de 0,01 a 99.999.999,99 con hasta dos decimales. El precio y el total deben ser pesos enteros entre 0 y 2.147.483.647.`;
  }
}

export function projectInput(draft: ProjectDraft): ProjectInput {
  if (!draft.client) throw new Error('Falta el cliente');
  return {
    client_id: draft.client.id,
    sheet: Number(draft.sheet),
    title: draft.title.trim(),
    work_place: draft.work_place.trim() || undefined,
    assignee: draft.assignee.trim() || undefined,
    date: draft.date,
    status: draft.status,
    payment_modality: draft.payment_modality,
    total_cost: Number(draft.total_cost),
    general_expenses: Number(draft.general_expenses),
    utilities: Number(draft.utilities),
    total_net: Number(draft.total_net),
    details: draft.details.map((row): BudgetItem => ({
      item_number: row.item_number,
      description: row.description.trim(),
      unit: row.unit,
      quantity: Number(row.quantity.replace(',', '.')),
      unit_price: Number(row.unit_price),
      total: itemTotal(row)!,
    })),
  };
}

export function projectChanges(initial: ProjectDraft, input: ProjectInput): ProjectPatch {
  const original = projectInput(initial);
  const changes: ProjectPatch = {};
  for (const key of Object.keys(input) as (keyof ProjectInput)[]) {
    if (key === 'sheet' || key === 'details' || input[key] === original[key]) continue;
    if (key === 'work_place' || key === 'assignee') changes[key] = input[key] ?? null;
    else Object.assign(changes, { [key]: input[key] });
  }
  // Ambos arreglos provienen del mismo serializador, sin IDs ni metadatos de TypeORM.
  if (JSON.stringify(input.details) !== JSON.stringify(original.details))
    changes.details = input.details;
  return changes;
}
