import { useMutation } from '@tanstack/react-query';
import { getApiErrorMessage } from '../../api/erpApi';
import type { Reload } from './review';
import { ErrorMessage } from '../ui/Feedback';

export function VersionReview({ reload, reviewed }: { reload: Reload; reviewed: () => void }) {
  const current = useMutation({ mutationFn: reload, retry: false, networkMode: 'always' });
  const result = current.data;
  return (
    <section
      className="max-h-[34dvh] space-y-2 overflow-auto bg-warning-bg p-3 text-xs wrap-anywhere"
      role="alert"
    >
      <strong>El registro cambió en otra sesión. Conservamos tus datos.</strong>
      <p>Revisa la ficha actual antes de volver a guardar.</p>
      {current.error && <ErrorMessage message={getApiErrorMessage(current.error)} />}
      {result && <div className="rounded bg-card p-2 whitespace-pre-line">{result.text}</div>}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={current.isPending}
          onClick={() => current.mutate()}
        >
          {current.isPending ? 'Consultando…' : 'Recargar y revisar'}
        </button>
        {result?.apply && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              result.apply?.();
              reviewed();
            }}
          >
            Conservar mis cambios sobre esta versión
          </button>
        )}
      </div>
      {result && !result.apply && (
        <p>La operación ya no es aplicable. Cierra y revisa la ficha actual.</p>
      )}
    </section>
  );
}
