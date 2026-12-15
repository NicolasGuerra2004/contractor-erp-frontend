import { erpApi } from './erpApi.ts';
import { expectedVersion } from './version.ts';

const entities = {
  projects: 'project',
  purchases: 'purchase_document',
  invoices: 'invoice',
  debts: 'debt',
} as const;
export type FileFolder = keyof typeof entities;
interface UploadedDocument {
  version?: number;
  entity: (typeof entities)[FileFolder];
  id: string;
  file_name: string;
  url: string;
}

export function documentError(file: File) {
  if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    return 'Selecciona un PDF, JPG, PNG o WEBP.';
  if (!file.size) return 'El archivo está vacío.';
  if (file.size > 10 * 1024 * 1024) return 'El archivo supera el límite de 10 MiB.';
  return '';
}

export type VersionedFolder = Exclude<FileFolder, 'debts'>;

export function uploadDocument(id: string, file: File, folder: 'debts'): Promise<UploadedDocument>;
export function uploadDocument(
  id: string,
  file: File,
  folder: VersionedFolder,
  version: number,
): Promise<UploadedDocument & { version: number }>;
export async function uploadDocument(
  id: string,
  file: File,
  ...target: [folder: 'debts'] | [folder: VersionedFolder, version: number]
) {
  const [folder, version] = target;
  const params = folder === 'debts' ? undefined : expectedVersion(version);
  const form = new FormData();
  form.append('file', file);
  const { data } = await erpApi.post<UploadedDocument>(`/files/${folder}/${id}`, form, { params });
  if (data?.id !== id || !data.url || data.entity !== entities[folder])
    throw new Error('Carga no confirmada');
  if (folder !== 'debts' && data.version !== version + 1)
    throw new Error('Versión de carga no confirmada');
  return data;
}

export async function downloadDocument(path: string, folder: FileFolder = 'projects') {
  const name = path.split('/').at(-1);
  if (!name || name === '.' || name === '..') throw new Error('Documento inválido');
  const { data } = await erpApi.get<Blob>(`/files/${folder}/${encodeURIComponent(name)}`, {
    responseType: 'blob',
  });
  const url = URL.createObjectURL(data);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
