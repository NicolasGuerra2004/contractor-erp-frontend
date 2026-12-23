import { useCreation } from '../components/projects/useCreation';
import { compactRut } from '../components/clients/rut';
import { OperationReview, ReviewResult } from '../components/projects/OperationReview';
import { useClosure } from '../components/projects/closure';
import { PdfImport } from '../components/projects/PdfImport';
import { extractBudget } from '../utils/extract';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { Building2, CreditCard, FilePlus2, Files, ReceiptText, X } from 'lucide-react';
import { hasPendingEntry, preventImplicitSubmit } from '../components/ui/entryForm';
import { useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { flushSync } from 'react-dom';
import { VersionReview } from '../components/finance/VersionReview';
import { serverSummary } from '../components/finance/review';
import { changedFields } from '../components/finance/forms';
import {
  CreationConfirmed,
  getApiErrorMessage,
  isVersionConflict,
  RecordChangedError,
} from '../api/erpApi';
import { documentError, uploadDocument } from '../api/files';
import {
  createProject,
  getProject,
  projectQuery,
  refreshProjects,
  updateProject,
} from '../api/projects';
import { ClientDialog } from '../components/clients/ClientDialog';
import { BudgetEditor } from '../components/projects/BudgetEditor';
import { DocumentPicker, ReviewLayout } from '../components/projects/Documents';
import {
  PaymentSection,
  ProjectGeneral,
  ProjectReview,
} from '../components/projects/ProjectSections';
import {
  recalculate,
  initialDraft,
  additionalProjectDraft,
  projectChanges,
  projectInput,
  validateBudget,
  paymentIssue,
  validateGeneral,
  type ProjectDraft,
} from '../components/projects/budget';
import { Dialog } from '../components/ui/Dialog';
import { ErrorMessage, Loading } from '../components/ui/Feedback';
import { QueryFeedback } from '../components/ui/QueryFeedback';
import { useFormGuard } from '../components/ui/useFormGuard';
import { useFormState } from '../context/sessionDraft';
import type { Project, ProjectRecord } from '../types/project.types';

const sections = [
  { title: 'Cliente y obra', short: 'Obra', icon: Building2 },
  { title: 'Presupuesto y partidas', short: 'Presupuesto', icon: ReceiptText },
  { title: 'Modalidad de pago', short: 'Pago', icon: CreditCard },
  { title: 'Documentación y revisión', short: 'Revisión', icon: Files },
];

function ProjectEditor({
  existing: opened,
  parent,
}: {
  existing?: ProjectRecord;
  parent?: ProjectRecord;
}) {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const { state } = useLocation();
  const requestClosure = useClosure();
  const [existing, setExisting] = useFormState('original-project', opened);
  const [review, setReview] = useFormState<'blocked' | 'reviewed' | undefined>(
    'project-review',
    undefined,
  );
  const [uncertain, setUncertain] = useFormState('project-uncertain', false);
  const [initial, setInitial] = useFormState('initial', () => {
    return parent ? additionalProjectDraft(parent) : initialDraft(existing);
  });
  const [draft, setDraft] = useFormState('project', initial);
  const formRef = useRef<HTMLFormElement>(null);
  const [active, setActive] = useFormState('tab', 0);
  const [addingClient, setAddingClient] = useFormState('adding-client', false);
  const [clientDirty, setClientDirty] = useFormState('client-dirty', false);
  const [file, setFile] = useFormState<File | undefined>('file', undefined);
  const [error, setError] = useState('');
  const [saved, setSaved] = useFormState<Project | undefined>('saved', undefined);
  const [readError, setReadError] = useFormState('budget-read-error', '');
  const [reading, setReading] = useFormState<ReturnType<typeof extractBudget> | undefined>(
    'budget-reading',
    undefined,
  );
  const [start, setStart] = useFormState<'manual' | 'pdf' | 'failed' | null>(
    'project-start',
    opened ? 'manual' : null,
  );
  const blocked =
    review === 'blocked' || (!!opened && !!existing && !saved && opened.version > existing.version);
  const [addOrder, setAddOrder] = useFormState('add-order', false);
  const locked = !!existing?.invoices.some((invoice) => invoice.status !== 'CANCELLED');
  // Legacy projects may have only a lump sum. Require itemization on budget edits.
  const legacyUnchanged =
    !!existing &&
    JSON.stringify(initial.details) === JSON.stringify(draft.details) &&
    initial.percent === draft.percent &&
    initial.total_net === draft.total_net &&
    initial.general_expenses === draft.general_expenses &&
    initial.utilities === draft.utilities &&
    initial.total_cost === draft.total_cost;
  const budgetIssue = legacyUnchanged ? undefined : validateBudget(draft);
  const planIssue = paymentIssue(draft);
  const dirty = JSON.stringify(initial) !== JSON.stringify(draft);
  const title = existing
    ? `Editar folio ${existing.commercial_sheet}`
    : parent
      ? `Crear folio ${draft.sheet}-${draft.additional_number}`
      : 'Crear nuevo folio de proyecto';

  const creation = useCreation('project');
  const comparison = {
    folio: draft.sheet + (draft.additional_number ? '-' + draft.additional_number : ''),
    rut: draft.client?.rut,
    title: draft.title.trim() || undefined,
    work_place: draft.work_place.trim() || undefined,
    project_net: draft.total_net ? Number(draft.total_net) : undefined,
  };
  const save = useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: async () => {
      let project = saved;
      if (!project) {
        const input = projectInput(draft);
        if (existing) {
          const patch = projectChanges(initial, input);
          project = Object.keys(patch).length ? await updateProject(existing, patch) : existing;
        } else {
          project = await creation.run(
            input,
            comparison,
            (key) => createProject(input, key),
            getProject,
          );
        }
        if (!project?.id) throw new Error('El servidor no confirmó el folio.');
        if (file) flushSync(() => setSaved(project));
      }
      if (file) {
        if (saved && (await getProject(saved.id)).version !== saved.version)
          throw new RecordChangedError('El folio cambió. Comprueba si ya se guardó el PDF.');
        const result = await uploadDocument(project.id, file, 'projects', project.version);
        project = { ...project, pdf_path: result.url, version: result.version };
        setSaved(project);
      }
      return project;
    },
    onSuccess: (project) => {
      refreshProjects(cache);
      if (existing && existing.status !== 'COMPLETED' && project.status === 'COMPLETED')
        requestClosure({ id: project.id, offer: true });
      leave();
      navigate(`/folios/detalle/${project.id}`, {
        replace: true,
        state: {
          fromBoard: state?.fromBoard,
          addOrder,
          notice:
            'Folio ' +
            (project.commercial_sheet ?? project.sheet) +
            ' guardado. ' +
            (project.pdf_path ? 'Documento adjunto.' : 'Sin adjunto.'),
        },
      });
    },
    onError: (error) => {
      const status = isAxiosError(error) ? error.response?.status : undefined;
      if (status === 401) return;
      if (isVersionConflict(error) || error instanceof RecordChangedError) setReview('blocked');
      if (!status || status >= 500) setUncertain(true);
      if (
        !status ||
        status >= 500 ||
        status === 404 ||
        status === 409 ||
        (isAxiosError(error) && error.config?.url?.startsWith('/files/'))
      )
        refreshProjects(cache);
    },
  });
  const leave = useFormGuard(
    clientDirty || !!file || (!saved && dirty),
    save.isPending,
    saved ? 'El folio ya está guardado. ¿Salir sin adjuntar el documento?' : undefined,
  );

  function change(patch: Partial<ProjectDraft>) {
    creation.clear();
    setDraft((old) => {
      const next = { ...old, ...patch };
      if (
        old.source &&
        !patch.source &&
        ['details', 'percent', 'sheet', 'client', 'general_expenses', 'utilities'].some(
          (k) => k in patch,
        )
      )
        next.source = { ...old.source, confirmed: false };
      if (patch.client && patch.client.id !== old.client?.id) {
        if (!existing) next.requires_order = patch.client.requires_order ?? false;
        next.assignee = '';
        next.assignee_email = '';
      }
      return patch.details !== undefined ||
        patch.percent !== undefined ||
        patch.general_expenses !== undefined ||
        patch.utilities !== undefined
        ? recalculate(next)
        : next;
    });
    setError('');
    save.reset();
  }
  function focusIssue(message: string) {
    setError(message);
    requestAnimationFrame(() => {
      const form = document.querySelector<HTMLFormElement>('dialog[open] form');
      const field =
        message.includes('cliente') && !draft.client
          ? form?.querySelector<HTMLElement>('input[type=search], input[placeholder*="Buscar"]')
          : message.includes('Agrega al menos')
            ? form?.querySelector<HTMLElement>('[data-add-item]')
            : form?.querySelector<HTMLElement>(
                ':is(input,textarea,select):invalid:not(:disabled),[aria-invalid="true"]',
              );
      field?.focus();
    });
  }
  function switchTab(index: number) {
    if (saved || save.isPending || hasPendingEntry(formRef.current)) return;
    if (index > active) {
      const general = validateGeneral(draft);
      if (general) {
        setActive(0);
        focusIssue(general);
        return;
      }
      if (index > 1) {
        const budget = budgetIssue;
        if (budget) {
          setActive(1);
          focusIssue(budget);
          return;
        }
      }
      if (index > 2 && planIssue) {
        setActive(2);
        focusIssue(planIssue);
        return;
      }
    }
    setActive(index);
    setError(index === 3 && file ? documentError(file) : '');
    save.reset();
  }
  function close() {
    if (!save.isPending && !saved && state?.fromBoard) return navigate(-1);
    if (!save.isPending)
      navigate(saved ? `/folios/detalle/${saved.id}` : '/folios', { replace: true });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending || hasPendingEntry(event.currentTarget)) return;
    if (
      Array.from(event.currentTarget.elements).some(
        (el) => el instanceof HTMLInputElement && el.validity.badInput,
      )
    )
      return setError('Revisa las fechas ingresadas.');
    if (active !== 3) {
      switchTab(active + 1);
      return;
    }
    if ((saved && !file) || blocked) return;
    if (!saved && (validateGeneral(draft) || budgetIssue || planIssue)) {
      setActive(validateGeneral(draft) ? 0 : budgetIssue ? 1 : 2);
      return setError(validateGeneral(draft) || budgetIssue || planIssue || '');
    }
    if (
      uncertain &&
      !!existing &&
      !saved &&
      !window.confirm(
        'La operación no se pudo confirmar. ¿Verificaste el folio antes de repetirla?',
      )
    )
      return;
    if (
      review === 'reviewed' &&
      !window.confirm('¿Confirmas guardar tus cambios sobre la versión revisada?')
    )
      return;
    if (file && documentError(file)) {
      setError(documentError(file));
      return;
    }
    if (!saved && draft.status === 'PAID' && existing?.status !== 'PAID')
      return setError('Guarda los cambios y solicita el cierre por separado desde la ficha.');
    if (!saved && existing) {
      const changes = projectChanges(initial, projectInput(draft));
      if (!Object.keys(changes).length && !file && !addOrder) {
        setError('No hay cambios para guardar.');
        return;
      }
      if (changes.status && !window.confirm('¿Confirmas el cambio de estado del folio?')) return;
    }
    if (
      file &&
      (saved ?? existing)?.pdf_path &&
      !window.confirm('¿Reemplazar el documento actual de este folio?')
    )
      return;
    setError('');
    save.mutate();
  }

  if (!start)
    return (
      <PdfImport
        label="presupuesto"
        cancel={close}
        start={(selected, failed) => {
          setReadError(failed ?? '');
          setFile(selected);
          setStart(!selected ? 'manual' : failed ? 'failed' : 'pdf');
        }}
        apply={(pages, filename) => {
          const parsed = extractBudget(pages, filename);
          const { warnings } = parsed;
          setReading(parsed);
          if (
            !parsed.details.length &&
            !parsed.sheet &&
            !parsed.title &&
            !parsed.total_net &&
            !parsed.customer &&
            !parsed.rut
          )
            throw Error();
          const { total_cost, general_expenses, utilities, total_net } = parsed;
          // Some documents combine the two components on one line.
          change({
            title: parsed.title,
            work_place: parsed.work_place,
            prepared_by: parsed.prepared_by,
            date: parsed.date,
            details: parsed.details,
            sheet: parsed.sheet,
            ...(parent && { sheet: String(parent.sheet) }),
            general_expenses,
            utilities,
            percent: parsed.percent,
            source: {
              total_cost,
              general_expenses,
              utilities,
              total_net,
              requiresReview: !!parsed.issues.length || !!parsed.warnings.length,
            },
          });
          if (warnings.length)
            setError(
              'El PDF contiene datos ambiguos o inválidos. Revisa folio, fecha y totales antes de guardar.',
            );
        }}
      />
    );
  const missing = [
    !draft.client && 'cliente',
    !draft.sheet && 'folio',
    !draft.title && 'título',
    !draft.date && 'fecha',
    !!budgetIssue && 'presupuesto',
  ].filter(Boolean);
  return (
    <>
      <Dialog
        label={title}
        onDismiss={close}
        className="dialog-panel max-w-[1040px] overflow-hidden md:w-[calc(100%-3rem)]"
      >
        <form
          className="flex max-h-[93dvh] flex-col md:max-h-[94dvh]"
          ref={formRef}
          onSubmit={submit}
          onKeyDown={preventImplicitSubmit}
          noValidate
        >
          <header className="form-bar shrink-0 border-b bg-soft">
            <h1 className="section-title">
              <span className="rounded bg-primary p-1 text-card">
                <FilePlus2 size={16} aria-hidden />
              </span>
              {title}
            </h1>
            <button
              type="button"
              aria-label="Cerrar folio"
              className="icon-btn"
              disabled={save.isPending}
              onClick={close}
            >
              <X size={18} />
            </button>
          </header>
          <div
            className="grid shrink-0 grid-cols-2 gap-1 bg-sidebar px-2 pt-1 sm:grid-cols-4 lg:flex lg:px-3"
            role="group"
            aria-label="Secciones del folio"
          >
            {sections.map(({ title: label, short, icon: Icon }, index) => (
              <button
                key={label}
                aria-label={`${index + 1}. ${label}`}
                type="button"
                disabled={!!saved || save.isPending}
                aria-pressed={active === index}
                className="flex items-center gap-1.5 border-b-2 border-transparent px-2 py-2 text-xs font-semibold whitespace-nowrap text-muted hover:bg-soft aria-pressed:border-primary aria-pressed:text-primary"
                onClick={() => switchTab(index)}
              >
                {index < active ? (
                  <span className="font-bold text-primary" aria-hidden>
                    ✓
                  </span>
                ) : (
                  <Icon size={16} aria-hidden />
                )}
                {index + 1}. <span className="hidden lg:inline">{label}</span>
                <span className="lg:hidden">{short}</span>
              </button>
            ))}
          </div>
          <ReviewLayout
            section={active}
            file={file}
            failed={start === 'failed' ? readError : undefined}
          >
            <fieldset
              disabled={save.isPending || blocked}
              className="min-h-60 min-w-0 space-y-4 p-4"
            >
              {!existing && !saved && draft.sheet && (active === 0 || active === 3) && (
                <OperationReview key={JSON.stringify(comparison)} input={comparison} />
              )}
              <ReviewResult data={creation.result} />
              {active === 0 && start === 'pdf' && (
                <p role="status" className="rounded-lg bg-soft px-3 py-2 text-sm">
                  Revisa los datos y completa lo que falta. Partidas detectadas ·{' '}
                  {draft.details.filter((d) => !d.heading).length}.{' '}
                  {missing.length > 0 && (
                    <strong>Pendiente de revisar · {missing.join(', ')}</strong>
                  )}
                </p>
              )}
              {reading && (active === 0 || active === 1 || active === 3) && (
                <div className="space-y-1 text-sm [overflow-wrap:anywhere]">
                  {(reading.customer || reading.rut) && (
                    <p>
                      Cliente leído · {reading.customer} {reading.rut}. Comprueba la razón social y
                      el RUT antes de seleccionar.
                    </p>
                  )}
                  {reading.rut &&
                    draft.client &&
                    compactRut(reading.rut) !== compactRut(draft.client.rut) && (
                      <p role="alert" className="notice">
                        El RUT del presupuesto difiere del cliente seleccionado. Revisa la
                        asociación antes de guardar.
                      </p>
                    )}
                  {(reading.gross || reading.iva) && (
                    <p>
                      PDF · {reading.taxLabelConflict ? 'Base propuesta' : 'Neto'}{' '}
                      {reading.total_net || 'sin indicar'} · IVA {reading.iva || 'sin indicar'} ·
                      Bruto {reading.gross || 'sin indicar'}
                    </p>
                  )}
                  {(reading.sources.length > 0 || reading.headers.length > 0) && (
                    <details>
                      <summary className="cursor-pointer text-primary">
                        Ver importes y encabezados de origen
                      </summary>
                      {reading.headers.map((h, i) => (
                        <p key={i}>{h}</p>
                      ))}
                      {reading.sources.map((s, i) => (
                        <p key={i}>
                          Pág. {s.page} · {s.original} · {s.reason} {s.value}
                        </p>
                      ))}
                    </details>
                  )}
                  {reading.issues.length > 0 && (
                    <details open className="notice">
                      <summary>Revisar lectura del PDF</summary>
                      {reading.issues.map((x) => (
                        <p key={x}>{x}</p>
                      ))}
                    </details>
                  )}
                </div>
              )}
              {active === 0 && (
                <ProjectGeneral
                  draft={draft}
                  change={change}
                  editing={!!existing}
                  isAdditional={
                    !!parent ||
                    !!existing?.additional_number ||
                    !!existing?.related_projects?.length
                  }
                  locked={locked}
                  onCreateClient={() => setAddingClient(true)}
                />
              )}
              {active === 1 && <BudgetEditor draft={draft} change={change} />}
              {active === 2 && (
                <PaymentSection
                  historicalThird={
                    draft.payment_modality === 'DOWN_PAYMENT' &&
                    !!existing?.invoices.some(
                      (i) => i.status !== 'CANCELLED' && i.installment_number === 3,
                    )
                  }
                  draft={draft}
                  change={change}
                  locked={locked}
                />
              )}
              {active === 3 && (
                <>
                  {saved && !save.isPending && (
                    <p role="status" className="notice">
                      El folio #{saved.commercial_sheet ?? saved.sheet} ya está guardado. El
                      documento no se pudo confirmar. Puedes reintentar solo la carga o elegir otro
                      archivo.
                    </p>
                  )}
                  {!saved && (!existing || draft.status === 'COMPLETED') && (
                    <label className="block font-medium">
                      ¿Quieres registrar una orden de compra ahora?
                      {!!existing?.orders.length && (
                        <span className="block text-xs text-muted">
                          OC registradas en este folio:{' '}
                          {existing.orders.map((o) => o.number).join(', ')}
                        </span>
                      )}
                      <select
                        className="field mt-1"
                        value={addOrder ? 'yes' : 'no'}
                        onChange={(e) => setAddOrder(e.target.value === 'yes')}
                      >
                        <option value="no">
                          {existing?.orders.length
                            ? 'No agregar otra OC'
                            : 'No, continuar sin registrar una OC'}
                        </option>
                        <option value="yes">
                          Sí, registrar con PDF después de guardar el folio
                        </option>
                      </select>
                    </label>
                  )}
                  {draft.status === 'COMPLETED' && !existing?.progress.issued && (
                    <p className="notice">
                      {draft.requires_order && !existing?.orders.length
                        ? 'Para facturar con número SII, registra y selecciona la OC.'
                        : 'El trabajo está terminado y la facturación queda pendiente.'}
                    </p>
                  )}
                  <div className="grid gap-4 lg:grid-cols-2">
                    <DocumentPicker
                      path={(saved ?? existing)?.pdf_path}
                      file={file}
                      onChange={(selected) => {
                        if (
                          reading &&
                          selected &&
                          selected !== file &&
                          !window.confirm(
                            'El PDF cambiará. Los datos y las referencias de origen se conservarán del documento inicial. ¿Continuar?',
                          )
                        )
                          return;
                        setFile(selected);
                        setStart('manual');
                        setError(selected ? documentError(selected) : '');
                        save.reset();
                      }}
                    />
                    <ProjectReview draft={draft} />
                  </div>
                </>
              )}
            </fieldset>
          </ReviewLayout>
          {blocked && (
            <VersionReview
              reload={async () => {
                const current = await getProject((saved ?? existing)!.id);
                const updated = initialDraft(current);
                const local = changedFields(initial, draft);
                const bothChanged = local.details && changedFields(initial, updated).details;
                return {
                  text:
                    serverSummary(current) +
                    (bothChanged && !saved ? '\nLas partidas cambiaron en ambas ventanas.' : ''),
                  apply: () => {
                    if (saved) {
                      setSaved(current);
                      return;
                    }
                    setExisting(current);
                    setInitial(updated);
                    if (
                      bothChanged &&
                      !window.confirm(
                        '¿Conservar tus partidas completas? Al guardar reemplazarán las del servidor. Cancela para usar las partidas del servidor.',
                      )
                    )
                      delete local.details;
                    setDraft({ ...updated, ...local });
                  },
                };
              }}
              reviewed={() => {
                setReview('reviewed');
                save.reset();
                setError('');
              }}
            />
          )}
          {(error || (save.error && !isVersionConflict(save.error))) && (
            <div className="max-h-28 overflow-auto px-3 pb-2">
              {!error && save.error instanceof CreationConfirmed ? (
                <p role="status" className="notice">
                  {save.error.message}
                </p>
              ) : (
                <ErrorMessage message={error || getApiErrorMessage(save.error)} />
              )}
            </div>
          )}
          <footer className="form-bar shrink-0 border-t">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={save.isPending}
              onClick={close}
            >
              {saved ? 'Ver ficha' : 'Cancelar'}
            </button>
            <div className="flex flex-wrap gap-2">
              {active > 0 && !saved && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={save.isPending}
                  onClick={() => switchTab(active - 1)}
                >
                  Atrás
                </button>
              )}
              <button
                type="submit"
                className="btn"
                disabled={
                  save.isPending ||
                  (active === 3 && blocked) ||
                  (!!saved && !file) ||
                  (!!file && active === 3 && !!documentError(file))
                }
              >
                {save.isPending ? (
                  <Loading label={saved ? 'Subiendo…' : 'Guardando…'} />
                ) : active < 3 ? (
                  'Siguiente'
                ) : saved ? (
                  'Reintentar carga'
                ) : existing ? (
                  'Guardar cambios'
                ) : creation.resume ? (
                  file ? (
                    'Retomar adjunto'
                  ) : (
                    'Continuar'
                  )
                ) : (
                  'Crear folio'
                )}
              </button>
            </div>
          </footer>
        </form>
      </Dialog>
      {addingClient && (
        <ClientDialog
          onDirty={setClientDirty}
          onClose={() => setAddingClient(false)}
          onSaved={(client) => {
            change({ client });
            setAddingClient(false);
          }}
        />
      )}
    </>
  );
}

export function CreateProjectPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const parentId = params.get('parent') ?? '';
  // Load the current budget before taking the editable snapshot.
  const project = useQuery({
    ...projectQuery(id ?? ''),
    queryKey: ['editor', id ?? ''],
    gcTime: 0,
    enabled: !!id,
  });
  const parent = useQuery({
    ...projectQuery(parentId),
    queryKey: ['additional-parent', parentId],
    gcTime: 0,
    enabled: !id && !!parentId,
  });
  if (id && !project.data) {
    const close = () => navigate('/folios', { replace: true });
    return (
      <Dialog label="Consultar folio" onDismiss={close} className="dialog-panel max-w-md">
        <div className="p-4">
          <QueryFeedback error={project.error} retry={project.refetch} />
          <button className="btn btn-secondary" onClick={close}>
            Cerrar
          </button>
        </div>
      </Dialog>
    );
  }
  if (!id && parentId && !parent.data) {
    const close = () => navigate('/folios', { replace: true });
    return (
      <Dialog label="Consultar folio original" onDismiss={close} className="dialog-panel max-w-md">
        <div className="p-4">
          <QueryFeedback error={parent.error} retry={parent.refetch} />
          <button className="btn btn-secondary" onClick={close}>
            Cerrar
          </button>
        </div>
      </Dialog>
    );
  }
  if (parent.data?.additional_number)
    return (
      <Dialog
        label="Folio original requerido"
        onDismiss={() => navigate('/folios', { replace: true })}
        className="dialog-panel max-w-md"
      >
        <div className="space-y-3 p-4">
          <p>Un adicional debe crearse desde el folio original.</p>
          <button
            className="btn"
            onClick={() =>
              navigate(
                `/folios/nuevo?parent=${parent.data?.parent_project?.id ?? parent.data?.id}`,
                {
                  replace: true,
                },
              )
            }
          >
            Continuar con el folio original
          </button>
        </div>
      </Dialog>
    );
  return (
    <ProjectEditor
      key={id ?? (parentId ? `additional-${parentId}` : 'new')}
      existing={project.data}
      parent={parent.data}
    />
  );
}
