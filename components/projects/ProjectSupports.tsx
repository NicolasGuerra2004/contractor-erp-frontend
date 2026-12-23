import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addSupport, listSupports, type Support } from '../../api/operations';
import { getApiErrorMessage } from '../../api/erpApi';
import { documentError } from '../../api/files';
import { useFormState } from '../../context/sessionDraft';
import { Field } from '../ui/Field';
import { preventImplicitSubmit } from '../ui/entryForm';
import { DownloadButton } from './Documents';
import { dueDate } from '../dashboard/format';
import type { ProjectRecord } from '../../types/project.types';
const names = { HES: 'Hoja de entrada de servicios (HES)', CLOSURE_REPORT: 'Informe de cierre' };

export function ProjectSupports({ project }: { project: ProjectRecord }) {
  const [open, show] = useFormState('support-open', false);
  const cache = useQueryClient();
  const [kind, setKind] = useFormState<Support['kind']>('support-kind', 'HES');
  const [ref, setRef] = useFormState('support-ref', '');
  const [date, setDate] = useFormState('support-date', '');
  const [file, select] = useFormState<File | undefined>('support-file', undefined);
  const list = useQuery({
    queryKey: ['projects', 'supports', project.id],
    queryFn: ({ signal }) => listSupports(project.id, signal),
    retry: false,
  });
  const issue =
    file && (documentError(file) || (file.type !== 'application/pdf' ? 'Selecciona un PDF.' : ''));
  const upload = useMutation({
    retry: false,
    networkMode: 'always',
    mutationFn: async () => {
      const data = new FormData();
      data.append('kind', kind);
      data.append('file', file!);
      if (ref.trim()) data.append('reference', ref.trim());
      if (date) data.append('date', date);
      return addSupport(project, data);
    },
    onSuccess: () => {
      show(false);
      setDate('');
      setRef('');
      select(undefined);
    },
    onSettled: () => cache.invalidateQueries({ queryKey: ['projects'] }),
  });
  return (
    <section className="card space-y-3 [overflow-wrap:anywhere]">
      <h2 className="section-title">HES e informes de cierre</h2>
      <p className="text-sm text-muted">
        Son respaldos independientes. Una HES no reemplaza la orden de compra.
      </p>
      {list.error && <p role="alert">{getApiErrorMessage(list.error)}</p>}
      {list.isLoading && <p>Buscando respaldos…</p>}
      {list.data?.map((s) => (
        <article key={s.id} className="toolbar border-b border-line pb-2">
          <div>
            <strong>
              {names[s.kind]} · {s.reference || 'Sin referencia'}
            </strong>
            <p className="text-sm">
              {s.date && dueDate(s.date) + ' · '}Registro{' '}
              {new Date(s.created_at).toLocaleDateString('es-CL')} · Usuario{' '}
              {s.actor_name || s.actor_id}
            </p>
          </div>
          <DownloadButton
            path={s.pdf_path}
            folder="supports"
            name={'Folio-' + project.commercial_sheet + '-' + s.kind + '-' + (s.reference || s.id)}
          />
        </article>
      ))}
      {!open ? (
        <button type="button" className="btn btn-secondary" onClick={() => show(true)}>
          Agregar HES o informe
        </button>
      ) : (
        <form
          onKeyDown={preventImplicitSubmit}
          onSubmit={(e) => {
            e.preventDefault();
            if (file && !issue && !upload.isPending && !list.isFetching && !list.error)
              upload.mutate();
          }}
        >
          <fieldset className="grid gap-3 sm:grid-cols-2" disabled={upload.isPending}>
            <label>
              Tipo de respaldo
              <select
                className="field"
                value={kind}
                onChange={(e) => setKind(e.target.value as Support['kind'])}
              >
                {Object.entries(names).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Referencia del respaldo"
              maxLength={120}
              value={ref}
              onChange={(e) => setRef(e.target.value)}
            />
            <Field
              label="Fecha del respaldo"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <label>
              PDF de respaldo
              <input
                className="field"
                type="file"
                accept="application/pdf"
                onChange={(e) => {
                  select(e.target.files?.[0]);
                  e.target.value = '';
                  upload.reset();
                }}
              />
              {file?.name}
            </label>
            <button className="btn" disabled={!file || !!issue || !!list.error || list.isFetching}>
              {upload.isPending ? 'Subiendo…' : 'Guardar respaldo'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                select(undefined);
                setDate('');
                setRef('');
                upload.reset();
                show(false);
              }}
            >
              Cancelar respaldo
            </button>
          </fieldset>
        </form>
      )}
      {issue && <p role="alert">{issue}</p>}
      {upload.error && (
        <p role="alert">
          {getApiErrorMessage(upload.error)} Comprueba la lista antes de reintentar.
        </p>
      )}
      {upload.data && (
        <p role="status" className="notice">
          Folio {project.commercial_sheet} · {names[upload.data.kind]} guardado con PDF.
        </p>
      )}
    </section>
  );
}
