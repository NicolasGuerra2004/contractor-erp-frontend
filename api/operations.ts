import { erpApi } from './erpApi.ts';
import type { ProjectRecord } from '../types/project.types';
export type Comparison = {
  folio?: string;
  sii_number?: number;
  rut?: string;
  title?: string;
  work_place?: string;
  project_net?: number;
  invoice_total?: number;
  invoice_net?: number;
  purchase_order_number?: string;
};
export interface Review {
  creation_confirmed?: boolean;
  state: 'CONFLICT' | 'STORAGE_UNAVAILABLE' | 'NOT_FOUND' | 'INCOMPLETE' | 'COMPLETE';
  action:
    | 'REVIEW'
    | 'RETRY_READ'
    | 'CHECK_BEFORE_CREATE'
    | 'RESUME_ATTACHMENT'
    | 'REVIEW_DOCUMENTS'
    | 'USE_EXISTING';
  conflicts: { field: string; proposed: string | number; registered: string | number | null }[];
  project: {
    id: string;
    version: number;
    folio: string;
    billing_revision: string;
    title: string;
    rut: string;
    work_place: string | null;
  } | null;
  invoice: {
    id: string;
    version: number;
    folio: string;
    sii_number: number;
    total_amount: number;
  } | null;
  documents: { kind: string; id: string; state: string; reference?: string }[];
  closure_blockers: string[];
  billing_blockers: string[];
}
export async function review(data: Comparison, signal?: AbortSignal, key?: string) {
  return (
    await erpApi.post<Review>('/projects/review', data, {
      signal,
      headers: key ? { 'Idempotency-Key': key } : undefined,
    })
  ).data;
}
export type Action = 'DISCOUNT' | 'REVIEW' | 'COLLECT_LATER' | 'REVERT';
export type Agreement = 'VERBAL' | 'WRITTEN' | 'OTHER';
type Decision = {
  action: Action;
  reason: string;
  final_total?: number;
  agreement_type?: Agreement;
  confirmed?: boolean;
  expected_version: number;
  billing_revision: string;
};
export type HistoryRow = Decision & {
  project_version: number;
  previous_total: number;
  final_total: number;
  discount: number;
  recorded_at: string;
  actor_id: string;
  actor_name?: string;
  pdf_path?: string;
};
const decisions = (id: string) => '/projects/' + id + '/commercial-decisions';
export async function decide(id: string, input: Decision, file?: File) {
  const form = new FormData();
  if (file) {
    for (const [key, value] of Object.entries(input))
      if (value !== undefined) form.append(key, String(value));
    form.append('file', file);
  }
  return (await erpApi.post<ProjectRecord>(decisions(id), file ? form : input)).data;
}
export async function history(id: string, signal: AbortSignal) {
  return (await erpApi.get<HistoryRow[]>(decisions(id), { signal })).data;
}
export type Support = {
  id: string;
  kind: 'HES' | 'CLOSURE_REPORT';
  reference?: string;
  date?: string;
  created_at: string;
  actor_id: string;
  actor_name?: string;
  version: number;
  pdf_path: string;
};
const supports = (id: string) => '/files/projects/' + id + '/supports';
export async function listSupports(id: string, signal: AbortSignal) {
  const { data } = await erpApi.get<Support[]>(supports(id), { signal });
  if (!Array.isArray(data)) throw new Error('Lista incompleta');
  return data;
}
export async function addSupport(p: ProjectRecord, form: FormData) {
  return (
    await erpApi.post<Support & { project_version: number }>(supports(p.id), form, {
      params: { expected_version: p.version },
    })
  ).data;
}
export interface Distribution {
  valid: boolean;
  requires_review: true;
  issues: string[];
  total_amount: number;
  allocated_total: number;
  allocations: { project_id: string; amount: number; folio: string | null; rut: string | null }[];
  existing?: { id: string; folio: string } | null;
}
export async function distribute(
  sii_number: number,
  total_amount: number,
  allocations: { project_id: string; amount: number }[],
) {
  return (
    await erpApi.post<Distribution>('/invoices/validate-distribution', {
      sii_number,
      total_amount,
      allocations,
    })
  ).data;
}
