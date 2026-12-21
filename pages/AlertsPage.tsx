import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { allNotifications, notificationQuery } from '../api/notifications';
import { AlertList } from '../components/layout/AlertList';
import { labels, priority, subject } from '../components/layout/alertRules';
import { QueryFeedback } from '../components/ui/QueryFeedback';

export function WorkQueue() {
  const query = useQuery(notificationQuery);
  if (!query.data || query.error)
    return <QueryFeedback error={query.error} retry={query.refetch} />;
  return <AlertList rows={query.data.filter((a) => !a.account)} />;
}

export function AlertsPage() {
  const query = useQuery(allNotifications);
  const [hidden, setHidden] = useState(false);
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState('');
  const [kind, setKind] = useState('');
  const rows = (query.data ?? []).filter(
    (a) =>
      (a.state === 'hidden') === hidden &&
      (!level || priority(a) === Number(level)) &&
      (!kind || kind === a.kind) &&
      subject(a).toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <div className="page">
      <header className="card space-y-3">
        <h1 className="text-xl font-semibold">Alertas</h1>
        <div className="toolbar">
          <div className="segmented">
            <button aria-pressed={!hidden} onClick={() => setHidden(false)}>
              Pendientes
            </button>
            <button aria-pressed={hidden} onClick={() => setHidden(true)}>
              Ocultas
            </button>
          </div>
          <span className="text-sm text-muted">{rows.length} avisos</span>
        </div>
        <div className="grid gap-2 md:grid-cols-3">
          <input
            className="field"
            aria-label="Buscar avisos"
            placeholder="Folio, factura, cuenta o motivo"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="field"
            aria-label="Prioridad"
            value={level}
            onChange={(e) => setLevel(e.target.value)}
          >
            <option value="">Todas las prioridades</option>
            <option value="0">Urgente</option>
            <option value="1">Prioritaria</option>
            <option value="2">Seguimiento</option>
          </select>
          <select
            className="field"
            aria-label="Tipo de aviso"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            <option value="">Todos los tipos</option>
            {Object.entries(labels).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </header>
      {!query.data || query.error ? (
        <QueryFeedback error={query.error} retry={query.refetch} />
      ) : (
        <AlertList key={JSON.stringify([hidden, search, level, kind])} rows={rows} />
      )}
    </div>
  );
}
