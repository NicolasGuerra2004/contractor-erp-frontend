import { RefreshCw } from 'lucide-react';
import { getApiErrorMessage } from '../../api/erpApi';
import { ErrorMessage, Loading } from '../ui/Feedback';

interface ReportFeedbackProps {
  error: unknown;
  retry: () => void;
}

export function ReportFeedback({ error, retry }: ReportFeedbackProps) {
  return (
    <div className="card grid min-h-44 place-content-center justify-items-center gap-3">
      {error ? (
        <>
          <ErrorMessage message={getApiErrorMessage(error)} />
          <button type="button" className="btn" onClick={retry}>
            <RefreshCw size={15} aria-hidden /> Reintentar
          </button>
        </>
      ) : (
        <Loading label="Cargando reporte…" />
      )}
    </div>
  );
}
