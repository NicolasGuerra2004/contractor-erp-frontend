import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { X } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { getApiErrorMessage, RecordChangedError } from '../../api/erpApi';
import { documentError, uploadDocument, type FileFolder } from '../../api/files';
import { useFormState } from '../../context/sessionDraft';
import { DocumentPicker } from '../projects/Documents';
import { Dialog } from '../ui/Dialog';
import { ErrorMessage, Loading } from '../ui/Feedback';
import { confirmDiscard, useFormGuard } from '../ui/useFormGuard';
import { refreshFinance, type Events } from './actions';

interface Props extends Events {
  title: string;
  submitLabel: string;
  success: string;
  children: ReactNode;
  dirty: boolean;
  validate?: () => string | undefined;
  confirm?: string;
  danger?: boolean;
  compact?: boolean;
  save: () => Promise<{ id: string }>;
  attachment?: { folder: FileFolder; path?: string | null; onlyFile?: boolean };
}

export function RecordDialog({
  title,
  submitLabel,
  success,
  children,
  dirty,
  validate,
  confirm,
  danger,
  compact,
  save,
  attachment,
  close,
  done,
}: Props) {
  const cache = useQueryClient();
  const [file, setFile] = useFormState<File | undefined>('finance-file', undefined);
  const [savedId, setSavedId] = useFormState('finance-saved', '');
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useFormState('finance-uncertain', false);
  const mutation = useMutation({
    retry: false,
    networkMode: 'always',
    mutationFn: async () => {
      let id = savedId;
      if (!id) {
        const result = await save();
        if (!result?.id) throw new Error('Registro sin confirmar');
        id = result.id;
        // El UUID debe quedar en el borrador incluso si el adjunto recibe un 401.
        if (file && !attachment?.onlyFile) flushSync(() => setSavedId(id));
      }
      if (file && attachment) await uploadDocument(id, file, attachment.folder);
    },
    onSuccess: () => {
      refreshFinance(cache);
      done(success);
    },
    onError: (err) => {
      if (isAxiosError(err) && err.response?.status === 401) return;
      if (
        err instanceof RecordChangedError ||
        (isAxiosError(err) && err.response?.status === 404)
      ) {
        refreshFinance(cache);
        return;
      }
      if (isAxiosError(err) && err.config?.method === 'get') return;
      const upload = isAxiosError(err) && err.config?.url?.startsWith('/files/');
      if (!upload && (!isAxiosError(err) || !err.response || err.response.status >= 500))
        setUncertain(true);
      if (
        upload ||
        !isAxiosError(err) ||
        !err.response ||
        err.response.status >= 500 ||
        err.response.status === 409
      )
        refreshFinance(cache);
    },
  });
  const pending = mutation.isPending;
  const changed = mutation.error instanceof RecordChangedError;
  const hasChanges = !!file || (!savedId && dirty);
  const warning = savedId
    ? 'El registro ya está guardado. ¿Salir sin adjuntar el archivo?'
    : undefined;
  useFormGuard(hasChanges, pending, warning);
  function dismiss() {
    if (!pending && (!hasChanges || confirmDiscard(warning))) close();
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || changed) return;
    const issue = (!savedId && validate?.()) || (file && documentError(file));
    if (issue) return setError(issue);
    if ((savedId || attachment?.onlyFile) && !file)
      return setError('Selecciona el archivo que quieres subir.');
    if (!dirty && !file && attachment) return setError('No hay cambios para guardar.');
    if (
      uncertain &&
      !savedId &&
      !window.confirm(
        'La respuesta anterior no se pudo confirmar. ¿Verificaste que la operación sigue pendiente antes de repetirla?',
      )
    )
      return;
    if (!savedId && confirm && !window.confirm(confirm)) return;
    if (
      file &&
      attachment?.path &&
      !window.confirm('¿Reemplazar de forma permanente el archivo actual?')
    )
      return;
    setError('');
    mutation.mutate();
  }
  return (
    <Dialog
      label={title}
      className={'dialog-panel overflow-hidden ' + (compact ? 'max-w-lg' : 'max-w-[920px]')}
      onDismiss={dismiss}
    >
      <form
        className="flex max-h-[93dvh] flex-col"
        onSubmit={submit}
        onChangeCapture={() => {
          setError('');
          mutation.reset();
        }}
        noValidate
      >
        <header className="form-bar shrink-0 border-b">
          <h2 className="section-title">{title}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Cerrar formulario"
            onClick={dismiss}
            disabled={pending}
          >
            <X size={18} />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto">
          <fieldset className="min-w-0 space-y-4 p-4" disabled={pending || changed}>
            {savedId ? (
              <p role="status" className="notice">
                El registro ya está guardado.{' '}
                {pending
                  ? 'Subiendo el archivo…'
                  : 'No se pudo confirmar el adjunto. Puedes elegir otro archivo o reintentar solo la carga.'}
              </p>
            ) : (
              children
            )}
            {attachment && (
              <DocumentPicker
                file={file}
                folder={attachment.folder}
                path={attachment.path}
                onChange={(value) => {
                  setFile(value);
                  setError(value ? documentError(value) : '');
                  mutation.reset();
                }}
                required={!!savedId || attachment.onlyFile}
              />
            )}
          </fieldset>
        </div>
        {uncertain && !savedId && (
          <p className="notice">Verifica si el registro se guardó antes de repetir la operación.</p>
        )}
        {(error || mutation.error) && (
          <div className="max-h-28 overflow-auto px-3 pb-2">
            <ErrorMessage message={error || getApiErrorMessage(mutation.error)} />
          </div>
        )}
        <footer className="form-bar shrink-0 border-t">
          <button type="button" className="btn btn-secondary" disabled={pending} onClick={dismiss}>
            {savedId ? 'Cerrar' : 'Cancelar'}
          </button>
          <button
            type="submit"
            className={danger ? 'btn btn-danger' : 'btn'}
            disabled={pending || changed}
          >
            {pending ? <Loading label="Guardando…" /> : savedId ? 'Reintentar carga' : submitLabel}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
