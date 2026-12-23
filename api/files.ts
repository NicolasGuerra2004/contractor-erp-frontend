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
  if (
    folder !== 'debts' &&
    data.version !== version + 1 &&
    !(file.type === 'application/pdf' && data.version === version)
  )
    throw new Error('Versión de carga no confirmada');
  return data;
}

export type DocumentFolder = FileFolder | 'orders' | 'supports';
export async function readDocument(path: string, folder: DocumentFolder = 'projects') {
  const name = path.split('/').at(-1);
  if (!name || name === '.' || name === '..') throw new Error('Documento inválido');
  const { data } = await erpApi.get<Blob>(`/files/${folder}/${encodeURIComponent(name)}`, {
    responseType: 'blob',
  });
  if (
    !data.size ||
    data.size > 10 * 1024 * 1024 ||
    !['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(data.type)
  )
    throw new Error('Formato de documento inválido');
  return { data, name };
}

export function downloadName(stem: string, mime: string) {
  const extension = (
    {
      'application/pdf': 'pdf',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'image/png': 'png',
    } as Record<string, string>
  )[mime];
  let safe = stem.replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 110);
  if (!safe || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(safe)) safe = 'Documento';
  return safe + '.' + extension;
}

export async function downloadDocument(
  path: string,
  folder: DocumentFolder = 'projects',
  stem?: string,
) {
  const { data } = await readDocument(path, folder);
  const name = downloadName(stem ?? 'Documento', data.type);
  return saveBlob(data, name);
}

export async function saveBlob(data: Blob, name: string) {
  if ('__TAURI_INTERNALS__' in window) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('save_document', new Uint8Array(await data.arrayBuffer()), {
      headers: { 'x-document-name': name },
    });
    return;
  }
  const url = URL.createObjectURL(data);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
