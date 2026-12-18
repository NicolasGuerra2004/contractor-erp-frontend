import { WorkQueue } from './AlertsPage';
import { useSearchParams } from 'react-router-dom';
import { InvoiceDialog } from '../components/invoices/InvoiceDialogs';
import { InvoiceList } from '../components/invoices/InvoiceList';
import { FinanceDialog } from '../components/finance/FinanceDialog';
import type { Operation } from '../components/finance/actions';
import type { ProjectRef } from '../types/finance.types';
import { Plus } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, HandCoins, ReceiptText, RefreshCw, Users, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { collectionsQuery, type CollectionItem, type CollectionsReport } from '../api/reports';
import { formatRut } from '../components/clients/rut';
import { FollowUp, type Action, type Open } from '../components/collections/FollowUp';
import { Aging, Overview, QuickReminder } from '../components/collections/Overview';
import { ClientTable, InvoiceTable } from '../components/collections/PortfolioTables';
import {
  ages,
  byClient,
  defaults,
  filterInvoices,
  matchClient,
  orders,
  totals,
  type Filters,
} from '../components/collections/portfolio';
import { money, quantity, updateTime } from '../components/dashboard/format';
import { Pager } from '../components/finance/Fields';
import { EmptyState, SearchField } from '../components/ui/ModuleParts';
import { QueryFeedback } from '../components/ui/QueryFeedback';
import { useFormState } from '../context/sessionDraft';

const statuses = [
  { id: 'all', short: 'Todas', label: 'Todas las pendientes' },
  { id: 'overdue', short: 'Vencidas', label: 'Vencidas' },
  { id: 'today', short: 'Hoy', label: 'Vencen hoy' },
  { id: 'soon', short: '7 días', label: 'Próximos 7 días' },
  { id: 'current', short: 'En plazo', label: 'En plazo' },
] as const;
const limit = 10;

function Portfolio({
  data,
  open,
  create,
  initial,
}: {
  data: CollectionsReport;
  open: Open;
  create: () => void;
  initial: Filters['status'];
}) {
  const [clientsView, setClientsView] = useFormState('collection-clients', false);
  const [filters, setFilters] = useFormState<Filters>('collection-filters', {
    ...defaults,
    status: initial,
  });
  const [clientSearch, setClientSearch] = useState('');
  const [start, setStart] = useState(0);
  const table = useRef<HTMLElement>(null);
  const groups = byClient(data.items);
  const clients = groups.filter((g) => matchClient(g.client, clientSearch));
  const options = [...groups].sort((a, b) => a.client.name.localeCompare(b.client.name, 'es'));
  const invoices = filterInvoices(data.items, filters);
  const amounts = totals(invoices);
  const count = clientsView ? clients.length : invoices.length;
  const offset = Math.min(start, Math.max(0, Math.floor((count - 1) / limit) * limit));
  const counts = {
    all: data.summary.pending_count,
    overdue: data.summary.overdue_count,
    today: filterInvoices(data.items, { ...defaults, status: 'today' }).length,
    soon: filterInvoices(data.items, { ...defaults, status: 'soon' }).length,
    current: data.summary.pending_count - data.summary.overdue_count,
  };
  function change(patch: Partial<Filters>) {
    setFilters((old) => ({ ...old, ...patch }));
    setStart(0);
  }
  function viewClients(show: boolean) {
    setClientsView(show);
    setStart(0);
  }
  function showOnly(selection: Partial<Filters>) {
    viewClients(false);
    setFilters({ ...defaults, ...selection });
    table.current?.scrollIntoView({ block: 'start' });
  }
  return (
    <>
      <Overview summary={data.summary} />
      {!data.items.length ? (
        <section className="card">
          <EmptyState icon={CheckCircle2} message="No hay facturas pendientes de cobro." />
          <button type="button" className="text-link mx-auto flex" onClick={create}>
            Registrar una factura
          </button>
        </section>
      ) : (
        <>
          <section
            className="card scroll-mt-12 space-y-3"
            ref={table}
            aria-label="Detalle de la cartera"
          >
            <div className="toolbar">
              <div className="flex gap-1" role="group" aria-label="Vista de cartera">
                <button
                  className="btn btn-secondary aria-pressed:bg-primary aria-pressed:text-card"
                  aria-pressed={!clientsView}
                  onClick={() => viewClients(false)}
                >
                  <ReceiptText size={15} />
                  Facturas
                </button>
                <button
                  className="btn btn-secondary aria-pressed:bg-primary aria-pressed:text-card"
                  aria-pressed={clientsView}
                  onClick={() => viewClients(true)}
                >
                  <Users size={15} />
                  Por cliente
                </button>
              </div>
              {!clientsView && (
                <div
                  className="flex flex-wrap gap-1"
                  role="group"
                  aria-label="Situación de cobranza"
                >
                  {statuses.map((status) => (
                    <button
                      key={status.id}
                      aria-label={status.label + ' (' + counts[status.id] + ')'}
                      type="button"
                      aria-pressed={filters.status === status.id && filters.age == null}
                      className="min-h-8 rounded border border-transparent px-2 text-xs font-semibold text-muted hover:bg-surface aria-pressed:border-line aria-pressed:bg-sidebar aria-pressed:text-primary"
                      onClick={() => change({ status: status.id, age: undefined })}
                    >
                      <span className="hidden sm:inline">{status.label}</span>
                      <span className="sm:hidden">{status.short}</span> ({counts[status.id]})
                    </button>
                  ))}
                </div>
              )}
            </div>
            {clientsView ? (
              <div className="toolbar">
                <SearchField
                  label="Buscar por cliente, RUT o correo"
                  value={clientSearch}
                  onChange={(v) => {
                    setStart(0);
                    setClientSearch(v);
                  }}
                />
                <p className="text-xs text-muted">
                  {quantity(count, 'cliente')} · Importes pendientes con IVA
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-[1_1_18rem]">
                    <SearchField
                      label="Buscar cliente, RUT, folio, factura u OC"
                      value={filters.search}
                      onChange={(search) => change({ search })}
                    />
                  </div>
                  <select
                    className="field h-8 w-auto max-w-full flex-[1_1_12rem] text-xs"
                    aria-label="Filtrar por cliente"
                    value={filters.client}
                    onChange={(e) => change({ client: e.target.value })}
                  >
                    <option value="">Todos los clientes</option>
                    {filters.client && !groups.some((g) => g.client.id === filters.client) && (
                      <option value={filters.client}>Cliente sin saldo pendiente</option>
                    )}
                    {options.map(({ client }) => (
                      <option key={client.id} value={client.id}>
                        {client.name} · {formatRut(client.rut)}
                      </option>
                    ))}
                  </select>
                  <select
                    className="field h-8 w-auto max-w-full text-xs"
                    aria-label="Ordenar facturas"
                    value={filters.order}
                    onChange={(e) => change({ order: e.target.value as Filters['order'] })}
                  >
                    {Object.entries(orders).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="text-link min-h-8"
                    onClick={() => change({ ...defaults, age: undefined })}
                  >
                    <X size={14} />
                    Limpiar filtros
                  </button>
                </div>
                {filters.age != null && (
                  <button
                    className="btn btn-secondary text-xs"
                    onClick={() => change({ age: undefined })}
                  >
                    {ages[filters.age].label}
                    <X size={14} />
                  </button>
                )}
              </>
            )}
            {!count ? (
              <div className="rounded border border-line">
                <EmptyState message="No hay resultados para estos filtros." />
              </div>
            ) : (
              <div className="rounded-lg xl:overflow-hidden xl:border xl:border-line/60">
                {clientsView ? (
                  <ClientTable
                    clients={clients.slice(offset, offset + limit)}
                    choose={(client) => showOnly({ client })}
                  />
                ) : (
                  <InvoiceTable items={invoices.slice(offset, offset + limit)} open={open} />
                )}
              </div>
            )}
            {!clientsView && (
              <div className="toolbar rounded bg-sidebar px-3 py-2.5 text-xs" aria-live="polite">
                <strong>
                  Selección · {count} de {quantity(data.items.length, 'factura')}
                </strong>
                <div className="flex flex-wrap gap-x-5 gap-y-1">
                  <span>
                    Neto <strong className="font-mono">{money(amounts.net)}</strong>
                  </span>
                  <span>
                    IVA <strong className="font-mono">{money(amounts.iva)}</strong>
                  </span>
                  <span>
                    Total con IVA{' '}
                    <strong className="font-mono text-primary">{money(amounts.total)}</strong>
                  </span>
                </div>
              </div>
            )}
            <Pager
              offset={offset}
              limit={limit}
              total={count}
              move={(next) => {
                setStart(next);
                table.current?.scrollIntoView({ block: 'start' });
              }}
            />
          </section>
          <div className="grid gap-3 lg:grid-cols-12">
            <Aging
              items={data.items}
              selected={clientsView ? undefined : filters.age}
              choose={(age) => showOnly({ age })}
            />
            <QuickReminder
              items={
                clientsView
                  ? data.items.filter((i) => matchClient(i.client, clientSearch))
                  : invoices
              }
              open={open}
            />
          </div>
        </>
      )}
    </>
  );
}

export function CollectionsPage() {
  const [params, setParams] = useSearchParams();
  const initial = statuses.find((s) => s.id === params.get('vencimiento'))?.id ?? 'all';
  const [queue, setQueue] = useState(false);
  const [history, setHistory] = useFormState('invoice-history', false);
  const [creating, setCreating] = useFormState('invoice-create', params.get('registrar') === '1');
  const [editor, setEditor] = useFormState<
    { operation: Operation; project: ProjectRef } | undefined
  >('history-edit', undefined);
  const query = useQuery({ ...collectionsQuery, enabled: !history });
  function create() {
    setNotice('');
    setCreating(true);
  }
  function endCreation() {
    setCreating(false);
    if (params.has('registrar')) setParams({}, { replace: true });
  }
  function done(message: string) {
    setNotice(message);
    endCreation();
    setEditor(undefined);
  }
  const [notice, setNotice] = useState('');
  const [action, setAction] = useFormState<{ kind: Action; item: CollectionItem } | undefined>(
    'collection-action',
    undefined,
  );
  const open: Open = (kind, item) => {
    setNotice('');
    setAction({ kind, item });
  };
  const close = () => setAction(undefined);
  return (
    <div className="page wrap-anywhere">
      <header className="card toolbar">
        <div className="flex min-w-0 items-center gap-3">
          <span className="rounded-lg bg-soft p-2 text-primary">
            <HandCoins size={23} />
          </span>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Facturación y cobranzas</h1>
            <p className="text-xs text-muted">Todos los períodos · Saldos en pesos chilenos</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!history && query.data && !query.error && (
            <span className="text-xs text-muted">
              Actualizado a las {updateTime(query.dataUpdatedAt)}
            </span>
          )}
          {!history && (
            <button
              className="btn btn-secondary"
              disabled={query.isFetching}
              onClick={() => {
                setNotice('');
                void query.refetch();
              }}
            >
              <RefreshCw size={15} /> {query.isFetching ? 'Actualizando…' : 'Actualizar'}
            </button>
          )}
          <button className="btn" onClick={create}>
            <Plus size={17} />
            Registrar factura
          </button>
        </div>
      </header>
      <div className="segmented self-start" role="group" aria-label="Vista de facturación">
        <button
          aria-pressed={!history && !queue}
          onClick={() => {
            setHistory(false);
            setQueue(false);
          }}
        >
          Pendientes de cobro
        </button>
        <button
          aria-pressed={history && !queue}
          onClick={() => {
            setHistory(true);
            setQueue(false);
          }}
        >
          Todas las facturas
        </button>
        <button aria-pressed={queue} onClick={() => setQueue(true)}>
          Por gestionar
        </button>
      </div>
      {creating && <InvoiceDialog project={null} close={endCreation} done={done} />}
      {editor && <FinanceDialog {...editor} close={() => setEditor(undefined)} done={done} />}

      {notice && (
        <p role="status" className="rounded bg-soft px-3 py-2 text-primary">
          {notice}
        </p>
      )}
      {queue ? (
        <WorkQueue />
      ) : history ? (
        <InvoiceList
          open={(operation, project) => (project ? setEditor({ operation, project }) : create())}
        />
      ) : query.error || !query.data ? (
        <div className="card">
          <QueryFeedback error={query.isFetching ? null : query.error} retry={query.refetch} />
        </div>
      ) : (
        <Portfolio key={initial} initial={initial} data={query.data} open={open} create={create} />
      )}
      {action && (
        <FollowUp
          action={action}
          open={open}
          close={close}
          done={(message) => {
            setNotice(message);
            close();
          }}
        />
      )}
    </div>
  );
}
