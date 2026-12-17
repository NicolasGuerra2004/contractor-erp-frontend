import type { QueryClient } from '@tanstack/react-query';
import type { VersionedFolder } from '../../api/files';

export type Operation =
  | { kind: 'purchase'; id?: string }
  | { kind: 'deletePurchase'; id: string }
  | { kind: 'invoice'; id?: string; installment?: number }
  | { kind: 'pay' | 'reverse' | 'cancel' | 'deleteInvoice'; id: string }
  | {
      kind: 'attach';
      id: string;
      version: number;
      folder: VersionedFolder;
      path?: string | null;
      label: string;
    };
export type Open = (operation: Operation) => void;
export interface Events {
  close: () => void;
  done: (notice: string) => void;
}

// Un documento puede agregar o quitar asignaciones en otros folios.
// Invalidar también las fichas por número, por UUID y los reportes mensuales.
export function refreshFinance(cache: QueryClient) {
  for (const queryKey of [
    ['projects'],
    ['clients'],
    ['reports'],
    ['materials'],
    ['invoices'],
    ['debts'],
  ])
    void cache.invalidateQueries({ queryKey });
}
