import { useQuery } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import type { VersionedFolder } from '../../api/files';
import { materialQuery } from '../../api/materials';
import { projectFolio, type ProjectRecord } from '../../types/project.types';
import { documentTypes } from '../../types/finance.types';
import { DownloadButton } from '../projects/Documents';
import { QueryFeedback } from '../ui/QueryFeedback';
import type { Open } from './actions';

export function Attachments({ project, open }: { project: ProjectRecord; open: Open }) {
  const list = useQuery(materialQuery(project.id));
  const purchases = [
    ...new Map(list.data?.map((a) => [a.purchase_document.id, a.purchase_document])).values(),
  ];
  function row(
    folder: VersionedFolder,
    id: string,
    version: number,
    label: string,
    path?: string | null,
    name = 'Presupuesto',
  ) {
    return (
      <div key={id} className="toolbar border-t border-line/60 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <FileText size={16} className="shrink-0 text-primary" />
          <strong>{label}</strong>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {path ? (
            <DownloadButton
              name={'Folio-' + projectFolio(project) + '_' + name}
              path={path}
              folder={folder}
            />
          ) : (
            <span className="text-xs text-muted">Sin adjunto</span>
          )}
          <button
            className="btn btn-secondary"
            onClick={() => open({ kind: 'attach', folder, id, version, label, path })}
          >
            {path ? 'Reemplazar' : 'Adjuntar'}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <section className="card">
        <h2 className="section-title pb-2">PDF del presupuesto</h2>
        {row('projects', project.id, project.version, 'Folio ' + projectFolio(project), project.pdf_path)}
      </section>
      <section className="card">
        <h2 className="section-title pb-2">Comprobantes de compra</h2>
        {!list.data || list.error ? (
          <QueryFeedback error={list.error} retry={list.refetch} />
        ) : purchases.length ? (
          purchases.map((p) =>
            row(
              'purchases',
              p.id,
              p.version,
              documentTypes[p.document_type] +
                ' N.º ' +
                p.document_number +
                ' · ' +
                (p.supplier || 'Sin proveedor'),
              p.receipt_path,
              'Compra-' + p.document_number,
            ),
          )
        ) : (
          <p className="text-muted">Sin compras registradas.</p>
        )}
      </section>
      <section className="card">
        <h2 className="section-title pb-2">Facturas del proyecto</h2>
        {project.invoices.length ? (
          project.invoices.map((i) =>
            row(
              'invoices',
              i.id,
              i.version,
              (i.sii_number ? 'Factura N.º ' + i.sii_number : 'Borrador') +
                ' · Cuota ' +
                i.installment_number +
                (i.status === 'CANCELLED' ? ' · Anulada' : ''),
              i.pdf_path,
              'Factura-' + (i.sii_number ?? 'Borrador-' + i.installment_number),
            ),
          )
        ) : (
          <p className="text-muted">Sin facturas registradas.</p>
        )}
      </section>
    </div>
  );
}
