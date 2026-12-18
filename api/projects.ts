import { expectedVersion, type Versioned } from './version.ts';
import { queryOptions, type QueryClient } from '@tanstack/react-query';
import type { Page } from '../types/client.types';
import type {
  Project,
  ProjectInput,
  ProjectPatch,
  ProjectRecord,
  ProjectStatus,
} from '../types/project.types';
import { erpApi } from './erpApi.ts';

export type TableFilters = { order: 'ASC' | 'DESC'; month?: number; year?: number };
export type TableProject = Project & {
  billing?: { gross: number; invoiced: number; paid: number; numbers: number[] };
};

export async function getProjects(
  status: ProjectStatus | undefined,
  search: string,
  offset: number,
  signal: AbortSignal,
  filters?: TableFilters,
  limit = filters ? 30 : 10,
) {
  const { data } = await erpApi.get<
    Page<TableProject> & { counts?: Partial<Record<ProjectStatus, number>> }
  >('/projects', {
    params: { ...filters, limit, offset, status, search: search || undefined },
    signal,
  });
  return data;
}

export async function getProject(term: string, signal?: AbortSignal) {
  const { data } = await erpApi.get<ProjectRecord>(`/projects/${encodeURIComponent(term)}`, {
    signal,
  });
  if (!data?.client?.id || !Array.isArray(data.details) || !Array.isArray(data.invoices))
    throw new Error('Ficha de proyecto incompleta');
  expectedVersion(data.version);
  return data;
}

export function projectQuery(term: string) {
  return queryOptions({
    queryKey: ['projects', 'detail', term],
    queryFn: ({ signal }) => getProject(term, signal),
    retry: false,
    networkMode: 'always',
  });
}

export async function createProject(input: ProjectInput) {
  return (await erpApi.post<Project>('/projects', input)).data;
}

export async function updateProject({ id, version }: Versioned, input: ProjectPatch) {
  return (
    await erpApi.patch<ProjectRecord>(`/projects/${id}`, { ...input, ...expectedVersion(version) })
  ).data;
}

export async function deleteProject({ id, version }: Versioned) {
  await erpApi.delete(`/projects/${id}`, { params: expectedVersion(version) });
}

export function refreshProjects(cache: QueryClient) {
  for (const key of ['projects', 'invoices', 'materials', 'clients'])
    void cache.invalidateQueries({ queryKey: [key] });
  void cache.invalidateQueries({ queryKey: ['reports'] });
}
