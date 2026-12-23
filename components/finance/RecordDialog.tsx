import type { ExcessCalculation } from '../../types/finance.types';
import { ExcessDialog } from '../invoices/ExcessDialog';
import { useClosure } from '../projects/closure';
import { PdfImport } from '../projects/PdfImport';
import type { TextCell } from '../../utils/extract';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { X } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  CreationConfirmed,
  getApiErrorMessage,
  isVersionConflict,
  RecordChangedError,
} from '../../api/erpApi';
import { documentError, uploadDocument, type FileFolder } from '../../api/files';
import { useFormState } from '../../context/sessionDraft';
import { DocumentPicker, ReviewLayout } from '../projects/Documents';
import { hasPendingEntry, preventImplicitSubmit } from '../ui/entryForm';
import { Dialog } from '../ui/Dialog';
import { ErrorMessage, Loading } from '../ui/Feedback';
import { confirmDiscard, useFormGuard } from '../ui/useFormGuard';
import { VersionReview } from './VersionReview';
import { fileReview, type Reload } from './review';
import { refreshFinance, type Events } from './actions';

type Saved = { id: string; version?: number; path?: string | null };
interface Props extends Events {
  importInvoice?: (page: TextCell[][]) => void;
  reload?: Reload;
  title: string;
  submitLabel: string;
  success: string;
  children: ReactNode;
  dirty: boolean;
  validate?: () => string | undefined;
  confirm?: string;
  danger?: boolean;
  compact?: boolean;
  save: (excess?: ExcessCalculation) => Promise<Saved>;
  remoteChange?: boolean;
  another?: () => void;
  paidProject?: string;
  attachment?: { folder: FileFolder; path?: string | null; onlyFile?: boolean };
}

export function RecordDialog({
  importInvoice,
  another,
  remoteChange,
  paidProject,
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
  reload,
  attachment,
  close,
  done,
}: Props) {
  const [readError, setReadError] = useFormState('invoice-read-error', '');
  const [start, setStart] = useFormState<'manual' | 'failed' | 'pdf' | null>(
    'invoice-start',
    importInvoice ? null : 'manual',
  );
  const cache = useQueryClient();
  const requestClosure = useClosure();
  const [repeat, setRepeat] = useState(false);
  const [excess, setExcess] = useState<ExcessCalculation>();
  const [file, setFile] = useFormState<File | undefined>('finance-file', undefined);
  const [saved, setSaved] = useFormState<Saved | undefined>('finance-saved', undefined);
  const [review, setReview] = useFormState<'blocked' | 'reviewed' | undefined>(
    'finance-review',
    undefined,
  );
  const blocked = review === 'blocked' || (!!remoteChange && !saved);
  const savedId = saved?.id;
  const path = saved ? saved.path : attachment?.path;
  const folder = attachment?.folder;
  const load =
    saved && folder && folder !== 'debts'
      ? () =>
          fileReview(folder, saved.id, (version, path) => setSaved({ id: saved.id, version, path }))
      : reload;
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useFormState('finance-uncertain', false);
  const mutation = useMutation({
    retry: false,
    networkMode: 'always',
    mutationFn: async (accept: ExcessCalculation | undefined) => {
      let record = saved;
      if (!record) {
        const result = await save(accept);
        if (!result?.id) throw new Error('Registro sin confirmar');
        record = { id: result.id, version: result.version, path };
        // Retry only the attachment after upload failure, even after session renewal.
        if (file && folder) flushSync(() => setSaved(record));
      }
      if (file && folder) {
        if (folder !== 'debts' && record.version === undefined)
          throw new Error('Falta la versión del registro.');
        if (
          saved &&
          folder !== 'debts' &&
          (await fileReview(folder, saved.id, () => {})).version !== saved.version
        )
          throw new RecordChangedError('El registro cambió. Comprueba si ya se guardó el PDF.');
        const uploaded =
          folder === 'debts'
            ? await uploadDocument(record.id, file, folder)
            : await uploadDocument(record.id, file, folder, record.version!);
        setSaved({ id: record.id, version: uploaded.version, path: uploaded.url });
      }
      return record;
    },
    onSuccess: (record) => {
      refreshFinance(cache);
      leave();
      if (repeat && another) another();
      else
        done(
          importInvoice
            ? success + ' ID ' + record.id + ' · ' + (file ? 'PDF adjunto.' : 'Sin adjunto.')
            : success,
        );
      if (paidProject) requestClosure({ id: paidProject, offer: true });
    },
    onError: (err) => {
      if (isAxiosError(err) && err.response?.data?.code === 'BILLING_EXCESS') {
        setExcess(err.response.data.calculation);
        return;
      }
      if (isAxiosError(err) && err.response?.status === 401) return;
      if ((isVersionConflict(err) || err instanceof RecordChangedError) && load) {
        setReview('blocked');
        refreshFinance(cache);
        return;
      }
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
  const leave = useFormGuard(hasChanges, pending, warning);
  function dismiss() {
    if (!pending && (!hasChanges || confirmDiscard(warning))) {
      leave();
      close();
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || changed || blocked || excess || hasPendingEntry(e.currentTarget)) return;
    if (
      Array.from(e.currentTarget.elements).some(
        (el) => el instanceof HTMLInputElement && el.validity.badInput,
      )
    )
      return setError('Revisa las fechas ingresadas.');
    const issue = (!savedId && validate?.()) || (file && documentError(file));
    if (issue) {
      setError(issue);
      e.currentTarget
        .querySelector<HTMLElement>(
          'input:invalid:not(:disabled), select:invalid:not(:disabled), input[aria-invalid="true"]:not(:disabled)',
        )
        ?.focus();
      return;
    }
    if ((savedId || attachment?.onlyFile) && !file)
      return setError('Selecciona el archivo que quieres subir.');
    if (!dirty && !file && attachment) return setError('No hay cambios para guardar.');
    if (
      uncertain &&
      !importInvoice &&
      !savedId &&
      !window.confirm(
        'La respuesta anterior no se pudo confirmar. ¿Verificaste que la operación sigue pendiente antes de repetirla?',
      )
    )
      return;
    if (
      review === 'reviewed' &&
      !window.confirm('¿Confirmas guardar tus cambios sobre la versión revisada?')
    )
      return;
    if (!savedId && confirm && !window.confirm(confirm)) return;
    if (
      file &&
      path &&
      !window.confirm(
        '¿Reemplazar el archivo actual y enviar el anterior a la papelera de adjuntos?',
      )
    )
      return;
    setError('');
    setRepeat((e.nativeEvent as SubmitEvent).submitter?.getAttribute('name') === 'another');
    mutation.mutate(undefined);
  }
  if (importInvoice && !start)
    return (
      <PdfImport
        label="factura"
        cancel={close}
        apply={importInvoice}
        start={(selected, failed) => {
          setReadError(failed ?? '');
          setFile(selected);
          setStart(!selected ? 'manual' : failed ? 'failed' : 'pdf');
        }}
      />
    );
  return (
    <Dialog
      label={title}
      className={'dialog-panel overflow-hidden ' + (compact ? 'max-w-lg' : 'max-w-[920px]')}
      onDismiss={dismiss}
    >
      <form
        className="flex max-h-[93dvh] flex-col"
        onSubmit={submit}
        onKeyDown={preventImplicitSubmit}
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
        <ReviewLayout file={file} failed={start === 'failed' ? readError : undefined}>
          <fieldset className="min-w-0 space-y-4 p-4" disabled={pending || changed || blocked}>
            {savedId ? (
              <p role="status" className="notice">
                El registro ya está guardado. ID {savedId}.{' '}
                {pending
                  ? 'Subiendo el archivo…'
                  : blocked
                    ? 'Revisa los cambios antes de subir el archivo.'
                    : 'No se pudo confirmar el adjunto. Puedes elegir otro archivo o reintentar solo la carga.'}
              </p>
            ) : (
              children
            )}
            {attachment && (
              <DocumentPicker
                file={file}
                folder={attachment.folder}
                path={path}
                onChange={(value) => {
                  setFile(value);
                  setStart('manual');
                  setError(value ? documentError(value) : '');
                  mutation.reset();
                }}
                required={!!savedId || attachment.onlyFile}
              />
            )}
          </fieldset>
        </ReviewLayout>
        {uncertain && !savedId && !(mutation.error instanceof CreationConfirmed) && (
          <p className="notice">Verifica si el registro se guardó antes de repetir la operación.</p>
        )}
        {blocked && load && (
          <VersionReview
            reload={load}
            reviewed={() => {
              setReview('reviewed');
              mutation.reset();
              setError('');
            }}
          />
        )}
        {excess && (
          <ExcessDialog
            calculation={excess}
            review={() => {
              setExcess(undefined);
              mutation.reset();
            }}
            accept={() => {
              setExcess(undefined);
              mutation.mutate(excess);
            }}
          />
        )}
        {!excess &&
          (error || (mutation.error && (!load || !isVersionConflict(mutation.error)))) && (
            <div className="max-h-28 overflow-auto px-3 pb-2">
              {!error && mutation.error instanceof CreationConfirmed ? (
                <p role="status" className="notice">
                  {mutation.error.message}
                </p>
              ) : (
                <ErrorMessage message={error || getApiErrorMessage(mutation.error)} />
              )}
            </div>
          )}
        <footer className="form-bar shrink-0 border-t">
          <button type="button" className="btn btn-secondary" disabled={pending} onClick={dismiss}>
            {savedId ? 'Cerrar' : 'Cancelar'}
          </button>
          {another && !savedId && (
            <button
              type="submit"
              name="another"
              className="btn btn-secondary"
              disabled={pending || changed || blocked}
            >
              Guardar y agregar otra factura
            </button>
          )}
          <button
            type="submit"
            className={danger ? 'btn btn-danger' : 'btn'}
            disabled={pending || changed || blocked}
          >
            {pending ? <Loading label="Guardando…" /> : savedId ? 'Reintentar carga' : submitLabel}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
