import { getApiErrorMessage } from '../../api/erpApi';
import { ErrorMessage, Loading } from './Feedback';

export function QueryFeedback({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="grid min-h-24 place-content-center justify-items-center gap-2 p-2">
      {error ? (
        <>
          <ErrorMessage message={getApiErrorMessage(error)} />
          <button className="btn btn-secondary" type="button" onClick={() => retry()}>
            Reintentar
          </button>
        </>
      ) : (
        <Loading label="Cargando…" />
      )}
    </div>
  );
}
