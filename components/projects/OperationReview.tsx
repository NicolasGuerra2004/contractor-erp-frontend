import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { review, type Comparison, type Review } from '../../api/operations';
import { getApiErrorMessage } from '../../api/erpApi';

const states = {
  NOT_FOUND: 'No se encontró el registro solicitado.',
  INCOMPLETE: 'Registro guardado con documentación pendiente.',
  COMPLETE: 'Registro guardado con documentación disponible.',
  STORAGE_UNAVAILABLE: 'Almacenamiento temporalmente inaccesible. Vuelve a consultar.',
  CONFLICT: 'Hay datos incompatibles. Comprueba la obra antes de continuar.',
};
const labels: Record<string, string> = {
  'invoice.folio': 'Folio de factura',
  'invoice.net_amount': 'Neto facturado',
  'invoice.total_amount': 'Total factura',
  'invoice.purchase_order_number': 'OC',
  'project.total_net': 'Neto del proyecto',
  'project.original_total': 'Presupuesto',
  'client.rut': 'RUT',
  title: 'Trabajo',
  work_place: 'Inmueble',
  BUDGET: 'Presupuesto',
  INVOICE: 'Factura',
  ORDER: 'OC',
  CLOSURE_REPORT: 'Informe',
  NOT_ATTACHED: 'sin adjuntar',
  MISSING: 'archivo ausente',
  INVALID_PDF: 'PDF inválido',
  UNAVAILABLE: 'proveedor inaccesible',
  AVAILABLE: 'disponible',
};
export function ReviewResult({ data }: { data?: Review }) {
  if (!data?.documents) return null;
  return (
    <div role="status" className="notice space-y-1 [overflow-wrap:anywhere]">
      <strong>{states[data.state]}</strong>
      {data.project && (
        <p>
          <Link to={'/folios/detalle/' + data.project.id} className="text-link">
            Abrir folio {data.project.folio}
          </Link>{' '}
          · {data.project.title} · {data.project.work_place} · RUT {data.project.rut} · v
          {data.project.version}
        </p>
      )}
      {data.invoice && (
        <p>
          Factura {data.invoice.sii_number} · Folio {data.invoice.folio} · v{data.invoice.version}
        </p>
      )}
      {data.conflicts.map((c) => (
        <p key={c.field}>
          {labels[c.field] ?? c.field} · Propuesto {c.proposed} · Registrado{' '}
          {c.registered ?? 'sin indicar'}
        </p>
      ))}
      {data.documents.map((d, i) => (
        <span className="mr-3 inline-block" key={i}>
          {labels[d.kind] ?? d.kind} {d.reference} · {labels[d.state] ?? d.state}
        </span>
      ))}
    </div>
  );
}
export function OperationReview({ input }: { input: Comparison }) {
  const check = useMutation({
    mutationFn: () => review(input),
    networkMode: 'always',
    retry: false,
  });
  return (
    <div className="space-y-2">
      <button
        type="button"
        className="text-link"
        disabled={check.isPending}
        onClick={() => check.mutate()}
      >
        {check.isPending ? 'Consultando…' : 'Comparar con registros guardados'}
      </button>
      {check.error && <p role="alert">{getApiErrorMessage(check.error)}</p>}
      <ReviewResult data={check.data} />
    </div>
  );
}
