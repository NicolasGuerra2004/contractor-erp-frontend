import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import type { TableFilters } from '../../api/projects';
import {
  projectBalances,
  projectFolio,
  projectStatuses,
  type Project,
} from '../../types/project.types';
import { money, dueDate } from '../dashboard/format';
import { ProjectState } from './ProjectCard';

interface Results {
  rows: Project[];
  selected: string;
  select: (id: string) => void;
}

export function FolioList({ rows, selected, select }: Results) {
  return rows.map((p) => (
    <button
      className="folio-row"
      key={p.id}
      aria-pressed={selected === p.id}
      onClick={() => select(p.id)}
    >
      <span className="flex items-center justify-between gap-2">
        <b className="text-primary">#{projectFolio(p)}</b>
        <span className={'folio-badge ' + p.status}>{projectStatuses[p.status]}</span>
      </span>
      <strong className="truncate" title={p.title}>
        {p.title}
      </strong>
      <span className="flex justify-between gap-2 text-xs">
        <span className="truncate text-muted" title={p.client.name}>
          {p.client.name}
        </span>
        <b className="shrink-0 tabular-nums" title="Presupuesto con IVA">
          {p.billing ? money(p.billing.gross) : '—'}
        </b>
      </span>
    </button>
  ));
}

export function FolioTable({
  rows,
  selected,
  select,
  order,
  sort,
  more,
  toggleColumns,
}: Results &
  Pick<TableFilters, 'order'> & { sort: () => void; more: boolean; toggleColumns: () => void }) {
  const navigate = useNavigate();

  const asc = order === 'ASC';
  const Sort = asc ? ArrowUpNarrowWide : ArrowDownWideNarrow;
  return (
    <>
      <table aria-label="Listado de folios" className="folio-table">
        <thead>
          <tr>
            <th aria-sort={asc ? 'ascending' : 'descending'}>
              <button className="text-link" onClick={sort}>
                Folio <Sort size={15} />
              </button>
            </th>
            <th>Trabajo / Cliente</th>
            <th>Fecha comercial</th>
            <th>Estado</th>
            <th className="text-right">Presupuesto con IVA</th>
            <th className="text-right">Por facturar</th>
            <th className="text-right">Por cobrar</th>
            {more && (
              <>
                <th className="text-right">Neto</th>
                <th className="text-right">Facturado</th>
                <th className="text-right">Cobrado</th>
                <th>Facturas SII</th>
              </>
            )}
            <th>
              <button className="text-link" aria-pressed={more} onClick={toggleColumns}>
                {more ? 'Menos' : 'Más columnas'}
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const b = row.billing;
            const balances = projectBalances(row);
            const to = '/folios/detalle/' + row.id;
            const state = { fromBoard: true };
            return (
              <tr
                key={row.id}
                aria-current={row.id === selected}
                onClick={(e) => {
                  if ((e.target as Element).closest('button, a, select, dialog, details')) return;
                  select(row.id);
                  navigate(to, { state });
                }}
              >
                <td>
                  <Link className="text-link" to={to} state={state} onClick={() => select(row.id)}>
                    #{projectFolio(row)}
                  </Link>
                </td>
                <td className="folio-work">
                  <strong title={row.title}>{row.title}</strong>
                  <span title={row.client.name}>{row.client.name}</span>
                </td>
                <td>{dueDate(row.date)}</td>
                <td>
                  <ProjectState project={row} detail />
                </td>
                {[
                  b?.gross,
                  balances?.toInvoice,
                  balances?.toCollect,
                  ...(more ? [row.total_net, b?.invoiced, b?.paid] : []),
                ].map((n, i) => (
                  <td className="text-right font-semibold" key={i}>
                    {n == null ? '—' : money(n)}
                  </td>
                ))}
                {more && <td>{b?.numbers.join(', ') || '—'}</td>}
                <td>
                  <Link
                    className="text-link"
                    aria-label={'Abrir ficha ' + projectFolio(row)}
                    to={to}
                    state={state}
                    onClick={() => select(row.id)}
                  >
                    <ChevronRight size={16} />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
