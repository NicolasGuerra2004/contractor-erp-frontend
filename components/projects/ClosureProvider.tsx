import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { getProject } from '../../api/projects';
import { ClosureContext, type ClosureRequest } from './closure';
import { ClosureAdjustmentDialog } from './ClosureAdjustmentDialog';
import { Dialog } from '../ui/Dialog';
import { QueryFeedback } from '../ui/QueryFeedback';

// A board card unmounts as soon as it moves to another column.
export function ClosureProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ClosureRequest>();
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  return (
    <ClosureContext.Provider
      value={(next) => {
        setNotice('');
        setRequest(next);
      }}
    >
      {children}
      {request && (
        <Review
          key={request.id}
          request={request}
          close={() => setRequest(undefined)}
          success={() => {
            setRequest(undefined);
            setNotice('Estado actualizado.');
          }}
        />
      )}
      {notice && (
        <button className="btn fixed bottom-4 right-4 z-30" onClick={() => setNotice('')}>
          <span role="status">{notice}</span> ×
        </button>
      )}
    </ClosureContext.Provider>
  );
}

function Review({
  request,
  close,
  success,
}: {
  request: ClosureRequest;
  close: () => void;
  success: () => void;
}) {
  const query = useQuery({
    queryKey: ['closure', request.id],
    queryFn: ({ signal }) => getProject(request.id, signal),
    initialData: request.record,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  const skip =
    request.offer &&
    query.data &&
    !(
      query.data.status === 'COMPLETED' &&
      (query.data.progress.can_close || query.data.progress.can_close_with_adjustment)
    );
  useEffect(() => {
    if (skip) close();
  }, [skip, close]);
  if (skip || (request.offer && query.isPending)) return null;
  if (!query.data)
    return (
      <Dialog label="Revisar cierre" className="dialog-panel max-w-md p-4" onDismiss={close}>
        <QueryFeedback error={query.error} retry={query.refetch} />
        <button className="btn btn-secondary" onClick={close}>
          Volver
        </button>
      </Dialog>
    );
  const project = query.data;
  return (
    <ClosureAdjustmentDialog
      project={project}
      refreshing={query.isFetching}
      refreshError={query.error}
      onClose={close}
      onSuccess={success}
      onReview={() => void query.refetch()}
    />
  );
}
