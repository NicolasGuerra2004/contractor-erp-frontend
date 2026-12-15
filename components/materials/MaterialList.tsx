import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { materialQuery, getPurchases } from '../../api/materials';
import { documentTypes } from '../../types/finance.types';
import { formatRut } from '../clients/rut';
import { dueDate, money } from '../dashboard/format';
import type { Open } from '../finance/actions';
import { Pager } from '../finance/Fields';
import { DownloadButton } from '../projects/Documents';
import { EmptyState, SearchField } from '../ui/ModuleParts';
import { QueryFeedback } from '../ui/QueryFeedback';

export function MaterialList({ projectId, open }: { projectId: string; open: Open }) {
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [term, setTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(search.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  const list = useQuery({
    queryKey: ['materials', 'documents', projectId, term, offset],
    queryFn: ({ signal }) => getPurchases(projectId, term, offset, signal),
    networkMode: 'always',
    retry: false,
    staleTime: 15000,
  });
  return (
    <section className="space-y-3">
      <div className="toolbar">
        <h2 className="section-title">Documentos de compra</h2>
        <SearchField label="Buscar número o proveedor" value={search} onChange={setSearch} />
        <button className="btn" onClick={() => open({ kind: 'purchase' })}>
          <Plus size={15} />
          Registrar compra
        </button>
      </div>
      {!list.data || list.error ? (
        <QueryFeedback error={list.error} retry={list.refetch} />
      ) : (
        <>
          {!list.data.data.length && (
            <div className="card">
              <EmptyState message={term ? 'Sin coincidencias.' : 'Sin compras en esta página.'} />
            </div>
          )}
          {list.data.data.map((doc) => (
            <article
              key={doc.id}
              className="card space-y-3"
              aria-label={'Compra ' + doc.document_number}
            >
              <div className="toolbar">
                <div>
                  <h3 className="font-semibold">
                    {documentTypes[doc.document_type]} N.º {doc.document_number} ·{' '}
                    {doc.supplier || 'Sin proveedor'}
                  </h3>
                  <p className="text-xs text-muted">
                    {dueDate(doc.purchase_date)}
                    {doc.supplier_rut && ' · RUT ' + formatRut(doc.supplier_rut)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {[
                    ['Neto documento', doc.net_amount],
                    ['IVA documento', doc.iva_amount],
                    ['Total documento', doc.total_amount],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <p className="eyebrow">{label}</p>
                      <strong className="font-mono">{money(Number(value))}</strong>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded border border-line/60">
                <div className="toolbar bg-sidebar p-2 text-xs font-semibold">
                  <span>Materiales asignados a este folio</span>
                  <span>Neto asignado</span>
                </div>
                {doc.allocations
                  .filter((a) => a.project.id === projectId)
                  .map((a) => (
                    <div key={a.id} className="toolbar border-t border-line/60 p-2">
                      <span>{a.description}</span>
                      <strong className="font-mono text-primary">{money(a.net_amount)}</strong>
                    </div>
                  ))}
              </div>
              {doc.notes && <p className="text-xs whitespace-pre-wrap text-muted">{doc.notes}</p>}
              <div className="toolbar">
                {doc.receipt_path ? (
                  <DownloadButton path={doc.receipt_path} folder="purchases" />
                ) : (
                  <button
                    className="text-link"
                    onClick={() =>
                      open({
                        kind: 'attach',
                        folder: 'purchases',
                        version: doc.version,
                        id: doc.id,
                        label: 'Adjuntar compra N.º ' + doc.document_number,
                      })
                    }
                  >
                    Adjuntar archivo
                  </button>
                )}
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    className="text-link text-error"
                    onClick={() => open({ kind: 'deletePurchase', id: doc.id })}
                  >
                    Eliminar compra
                  </button>
                  <button
                    className="btn btn-secondary"
                    onClick={() => open({ kind: 'purchase', id: doc.id })}
                  >
                    Editar compra
                  </button>
                </div>
              </div>
            </article>
          ))}
          <Pager {...list.data.meta} move={setOffset} />
        </>
      )}
    </section>
  );
}

export function MaterialSummary({ projectId, open }: { projectId: string; open: Open }) {
  const list = useQuery(materialQuery(projectId));
  return (
    <section className="card space-y-3">
      <div className="toolbar">
        <h2 className="section-title">Materiales asignados</h2>
        <button className="btn btn-secondary" onClick={() => open({ kind: 'purchase' })}>
          <Plus size={15} />
          Registrar compra
        </button>
      </div>
      {!list.data || list.error ? (
        <QueryFeedback error={list.error} retry={list.refetch} />
      ) : list.data.length ? (
        <div className="max-h-56 overflow-auto rounded border border-line/60">
          <table className="w-full table-fixed text-left text-xs">
            <thead className="table-head sticky top-0">
              <tr>
                <th>Descripción</th>
                <th>Documento</th>
                <th className="hidden sm:table-cell">Proveedor</th>
                <th className="w-28 text-right sm:w-36">Neto asignado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {list.data.map(({ id, description, net_amount, purchase_document: doc }) => (
                <tr key={id} className="[&>td]:p-2">
                  <td>{description}</td>
                  <td>
                    <button
                      className="text-link text-left"
                      onClick={() => open({ kind: 'purchase', id: doc.id })}
                    >
                      {documentTypes[doc.document_type]} N.º {doc.document_number}
                    </button>
                  </td>
                  <td className="hidden sm:table-cell">{doc.supplier || '—'}</td>
                  <td className="text-right font-mono font-semibold">{money(net_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-muted">Este folio aún no tiene materiales asignados.</p>
      )}
    </section>
  );
}
