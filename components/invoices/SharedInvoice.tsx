import { useMutation } from '@tanstack/react-query';
import { getProject } from '../../api/projects';
import { distribute } from '../../api/operations';
import { getApiErrorMessage } from '../../api/erpApi';
import { money } from '../dashboard/format';
import { Field } from '../ui/Field';
import { hasPendingEntry, preventImplicitSubmit } from '../ui/entryForm';
import { useFormState } from '../../context/sessionDraft';
import type { ProjectRecord } from '../../types/project.types';
const messages: Record<string, string> = {
  TOTAL_MISMATCH: 'La suma no coincide con el total.',
  DUPLICATE_PROJECT: 'Hay folios repetidos.',
  PROJECT_NOT_FOUND: 'Revisa los folios indicados.',
  RECEIVER_CONFLICT: 'Los folios pertenecen a receptores distintos.',
  SII_EXISTS: 'El número SII ya está registrado.',
};
export function SharedInvoice({ project }: { project: ProjectRecord }) {
  const [visible, toggle] = useFormState('split-visible', false);
  const [sii, setSii] = useFormState('split-sii', '');
  const [total, setTotal] = useFormState('split-total', '');
  const [rows, setRows] = useFormState('split-rows', [
    { folio: project.commercial_sheet, amount: '' },
    { folio: '', amount: '' },
  ]);
  const sum = rows.reduce((s, r) => s + Number(r.amount), 0);
  const check = useMutation({
    retry: false,
    networkMode: 'always',
    mutationFn: async () => {
      const allocations = [];
      for (const r of rows) {
        const p = r.folio === project.commercial_sheet ? project : await getProject(r.folio);
        allocations.push({ project_id: p.id, amount: Number(r.amount) });
      }
      return distribute(Number(sii), Number(total), allocations);
    },
  });
  const result = check.data;
  return (
    <details
      open={visible}
      onToggle={(e) => toggle(e.currentTarget.open)}
      className="card space-y-3"
    >
      <summary className="cursor-pointer font-semibold text-primary">
        Factura compartida · Solo validación
      </summary>
      <p>Comprueba el reparto entre folios. No se crearán facturas, pagos ni movimientos de IVA.</p>
      {visible && (
        <form
          onChangeCapture={() => check.reset()}
          onKeyDown={preventImplicitSubmit}
          onSubmit={(e) => {
            e.preventDefault();
            if (check.isPending || hasPendingEntry(e.currentTarget)) return;
            check.mutate();
          }}
        >
          <fieldset disabled={check.isPending} className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <Field
                required
                label="SII compartido"
                kind="identifier"
                value={sii}
                onValue={setSii}
              />
              <Field
                required
                label="Total compartido con IVA"
                kind="positivePesos"
                value={total}
                onValue={setTotal}
              />
            </div>
            {rows.map((row, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-2">
                <Field
                  label={'Folio ' + (i + 1)}
                  required
                  pattern="[0-9]+(-[0-9]+)?"
                  title="Folio o adicional, por ejemplo 4454-2"
                  value={row.folio}
                  onChange={(e) =>
                    setRows(
                      rows.map((r, j) => (j === i ? { ...r, folio: e.target.value.trim() } : r)),
                    )
                  }
                />
                <Field
                  label={'Asignación ' + (i + 1)}
                  required
                  kind="positivePesos"
                  value={row.amount}
                  onValue={(amount) =>
                    setRows(rows.map((r, j) => (j === i ? { ...r, amount } : r)))
                  }
                />
              </div>
            ))}
            <div className="toolbar">
              <button
                type="button"
                className="text-link"
                disabled={rows.length >= 100}
                onClick={() => {
                  check.reset();
                  setRows([...rows, { folio: '', amount: '' }]);
                }}
              >
                Agregar folio al reparto
              </button>
              {rows.length > 2 && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    check.reset();
                    setRows(rows.slice(0, -1));
                  }}
                >
                  Quitar último folio
                </button>
              )}
            </div>
            <p>
              Suma {money(sum)} · Diferencia {money(Number(total) - sum)}
            </p>
            <button className="btn">
              {check.isPending ? 'Consultando…' : 'Validar distribución'}
            </button>
          </fieldset>
        </form>
      )}
      {check.error && (
        <p className="notice" role="alert">
          {getApiErrorMessage(check.error)}
        </p>
      )}
      {result && (
        <div className="notice" role="status">
          <strong>
            {result.valid
              ? 'Distribución válida. Pendiente de revisión manual.'
              : 'Revisa la distribución.'}
          </strong>
          {result.issues.map((s) => (
            <p key={s}>{messages[s] ?? s}</p>
          ))}
          {result.existing && <p>Factura existente en folio {result.existing.folio}</p>}
          {result.allocations.map((a, i) => (
            <p key={i}>
              Folio {a.folio} · RUT {a.rut} · {money(a.amount)}
            </p>
          ))}
        </div>
      )}
    </details>
  );
}
