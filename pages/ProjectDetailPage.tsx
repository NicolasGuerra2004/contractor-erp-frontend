import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Building2, Pencil, ReceiptText } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { projectQuery } from '../api/projects';
import { formatRut } from '../components/clients/rut';
import { dueDate, money } from '../components/dashboard/format';
import { DownloadButton } from '../components/projects/Documents';
import { QueryFeedback } from '../components/ui/QueryFeedback';
import { paymentModes, projectStatuses } from '../types/project.types';

export function ProjectDetailPage() {
  const { term } = useParams();
  const { state } = useLocation();
  const { data: project, error, refetch } = useQuery(projectQuery(term!));
  return (
    <div className="page wrap-anywhere">
      <header className="toolbar">
        <Link className="text-link" to="/folios">
          <ArrowLeft size={15} />
          Volver al tablero
        </Link>
        {project && (
          <Link className="btn" to={`/folios/editar/${project.id}`}>
            <Pencil size={15} />
            Editar folio
          </Link>
        )}
      </header>
      {state?.notice && (
        <p role="status" className="rounded bg-soft p-2 text-primary">
          {state.notice}
        </p>
      )}
      {error || !project ? (
        <QueryFeedback error={error} retry={refetch} />
      ) : (
        <>
          <section className="card space-y-4">
            <div className="toolbar">
              <div>
                <p className="font-mono text-xs font-bold text-primary">
                  FOLIO #{project.sheet} · {projectStatuses[project.status]}
                </p>
                <h1 className="mt-1 text-xl font-semibold">{project.title}</h1>
              </div>
              {project.pdf_path && <DownloadButton path={project.pdf_path} />}
            </div>
            <div className="flex items-center gap-2 rounded bg-sidebar p-3">
              <Building2 size={18} className="shrink-0 text-primary" />
              <strong>{project.client.name}</strong>
              <span className="ml-auto font-mono text-xs">{formatRut(project.client.rut)}</span>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ['Fecha comercial', dueDate(project.date)],
                ['Lugar de trabajo', project.work_place],
                ['Responsable', project.assignee],
                ['Modalidad de pago', paymentModes[project.payment_modality]],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="eyebrow">{label}</dt>
                  <dd>{value || '—'}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="card space-y-3">
            <div className="toolbar">
              <h2 className="section-title">
                <ReceiptText size={17} className="text-primary" />
                Presupuesto
              </h2>
              <div className="text-right">
                <p className="eyebrow">Total neto</p>
                <strong className="font-mono text-lg text-primary">
                  {money(project.total_net)}
                </strong>
              </div>
            </div>
            {project.details.length ? (
              <div className="overflow-x-auto rounded border border-line">
                <table
                  className="budget-table w-full text-right text-xs"
                  aria-label="Partidas del presupuesto"
                >
                  <thead className="table-head text-right">
                    <tr>
                      <th>Ítem</th>
                      <th className="text-left">Descripción</th>
                      <th>Unidad</th>
                      <th>Cantidad</th>
                      <th>Precio unitario</th>
                      <th>Total (CLP)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {project.details.map((row) => (
                      <tr key={row.item_number} className="font-mono [&>td]:p-2">
                        <td className="max-lg:hidden">{row.item_number}</td>
                        <td className="col-span-2 min-w-36 text-left font-sans max-lg:font-semibold">
                          <span className="lg:hidden">{row.item_number}. </span>
                          {row.description}
                        </td>
                        <td data-label="Unidad">{row.unit}</td>
                        <td data-label="Cantidad">
                          {Number(row.quantity).toLocaleString('es-CL')}
                        </td>
                        <td data-label="Precio unitario">{money(row.unit_price)}</td>
                        <td data-label="Total (CLP)" className="font-semibold">
                          {money(row.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-muted">Presupuesto sin partidas registradas.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
