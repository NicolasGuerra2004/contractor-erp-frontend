import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { getApiErrorMessage, isVersionConflict } from '../../api/erpApi';
import { Dialog } from './Dialog';
import { ErrorMessage, Loading } from './Feedback';

interface Props {
  title: string;
  children: ReactNode;
  action: () => Promise<unknown>;
  confirm: string;
  danger?: boolean;
  onClose: () => void;
  reload?: () => void;
  onSuccess: () => void;
}

export function ConfirmDialog({
  title,
  children,
  action,
  confirm,
  danger,
  onClose,
  onSuccess,
  reload,
}: Props) {
  const mutation = useMutation({
    retry: false,
    mutationFn: action,
    networkMode: 'always',
    onSuccess,
  });
  const conflict = !!reload && isVersionConflict(mutation.error);
  return (
    <Dialog
      label={title}
      className="dialog-panel max-w-md"
      onDismiss={() => !mutation.isPending && onClose()}
    >
      <div className="space-y-3 p-4">
        <h2 className="section-title">{title}</h2>
        <div className="text-muted wrap-anywhere">{children}</div>
        {mutation.error && <ErrorMessage message={getApiErrorMessage(mutation.error)} />}
        <div className="flex justify-end gap-2">
          <button className="btn btn-secondary" disabled={mutation.isPending} onClick={onClose}>
            Volver
          </button>
          <button
            className={`btn ${danger ? 'btn-danger' : ''}`}
            disabled={mutation.isPending}
            onClick={() => (conflict ? reload?.() : mutation.mutate())}
          >
            {mutation.isPending ? (
              <Loading label="Procesando…" />
            ) : conflict ? (
              'Recargar y revisar'
            ) : (
              confirm
            )}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
