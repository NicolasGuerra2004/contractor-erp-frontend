import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { allNotifications, setPreference, type Alert } from '../../api/notifications';
import { dueDate, money } from '../dashboard/format';
import { Pager } from '../finance/Fields';
import { useClosure } from '../projects/closure';
import { Dialog } from '../ui/Dialog';
import { groupAlerts, identity, labels, priority, subject } from './alertRules';

const levels = ['Urgente', 'Prioritaria', 'Seguimiento'];

function AlertCheck({ alert: a }: { alert: Alert }) {
  const cache = useQueryClient();
  const [step, setStep] = useState<'choose' | 'hide'>();
  const mutation = useMutation({
    mutationFn: (state: 'active' | 'hidden' | 'seen') => setPreference(a.occurrence!, state),
    onError: () => cache.invalidateQueries({ queryKey: allNotifications.queryKey }),
    onSuccess: (_, state) => {
      cache.setQueryData(allNotifications.queryKey, (rows) =>
        rows?.map((row) =>
          row.occurrence === a.occurrence
            ? { ...row, state: state === 'active' ? null : state }
            : row,
        ),
      );
      setStep(undefined);
    },
  });
  function cancel() {
    if (!mutation.isPending) {
      mutation.reset();
      setStep(undefined);
    }
  }
  return (
    <>
      {a.state === 'hidden' ? (
        <button
          className="text-link"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate('active')}
        >
          Reactivar
        </button>
      ) : (
        <button
          className="btn btn-secondary"
          aria-label={'Gestionar aviso ' + subject(a)}
          onClick={() => setStep('choose')}
        >
          ✓{a.state === 'seen' ? ' Vista' : ''}
        </button>
      )}
      {step && (
        <Dialog label="Gestionar aviso" className="dialog-panel max-w-md" onDismiss={cancel}>
          <fieldset className="grid gap-3 p-4" disabled={mutation.isPending}>
            <h2 className="section-title">¿Qué quieres hacer con este aviso?</h2>
            <p>{subject(a)}</p>
            {step === 'choose' ? (
              <>
                <button className="btn" onClick={() => mutation.mutate('seen')}>
                  Marcar como vista
                </button>
                <button className="btn btn-secondary" onClick={() => setStep('hide')}>
                  No volver a recordarme este aviso
                </button>
              </>
            ) : (
              <>
                <p className="notice">
                  Se ocultará solo para tu cuenta. La obligación sigue pendiente. Puedes reactivar
                  el aviso en Ocultas.
                </p>
                <button className="btn" onClick={() => mutation.mutate('hidden')}>
                  Confirmar y ocultar
                </button>
              </>
            )}
            <button className="text-link" onClick={cancel}>
              Cancelar
            </button>
            {mutation.error && (
              <p role="alert">No se pudo guardar. Revisa si el aviso sigue vigente.</p>
            )}
          </fieldset>
        </Dialog>
      )}
      {!step && mutation.error && <span role="alert">No se pudo reactivar.</span>}
    </>
  );
}

function Action({ alert: a, close }: { alert: Alert; close?: () => void }) {
  const request = useClosure();
  const label = labels[a.kind];
  if (a.account)
    return (
      <Link
        className="text-link"
        to="/gastos"
        onClick={close}
        state={
          a.kind === 'account_missing' ? undefined : { period: a.account.period, accountId: a.id }
        }
      >
        {identity(a)} · {label}
      </Link>
    );
  if (a.kind === 'settled' || a.kind === 'adjustable')
    return (
      <button
        className="text-link"
        onClick={() => {
          close?.();
          request({ id: a.id });
        }}
      >
        {label}
      </button>
    );
  const collection = ['overdue', 'today', 'soon'].includes(a.kind);
  return (
    <Link
      className="text-link"
      to={'/folios/detalle/' + a.id}
      onClick={close}
      state={{
        addOrder: a.kind === 'missing_order',
        attachInvoice: a.kind === 'missing_pdf',
        invoiceId: a.invoice_id,
        pay: collection,
        installment: a.installment,
        billing: true,
        createInvoice: ['unbilled', 'partial'].includes(a.kind),
      }}
    >
      {label}
      {collection ? ' · Registrar pago' : ''}
    </Link>
  );
}

export function AlertList({
  rows,
  close,
  compact = false,
}: {
  rows: Alert[];
  close?: () => void;
  compact?: boolean;
}) {
  const groups = groupAlerts(rows);
  const [offset, move] = useState(0);
  const limit = compact ? 5 : 12;
  const start = Math.min(offset, Math.max(0, Math.floor((groups.length - 1) / limit) * limit));
  return (
    <div className="space-y-3">
      {!groups.length && <p className="text-muted">Sin avisos para esta selección.</p>}
      {groups.slice(start, start + limit).map((group) => (
        <section key={group[0].id} className="card space-y-2">
          {!group[0].account && <h3 className="font-bold">{identity(group[0])}</h3>}
          {group.map((a) => {
            const level = priority(a);
            const amount = a.account && 'amount' in a.account ? a.account.amount : a.amount;
            const date =
              a.account && 'due_date' in a.account ? a.account.due_date : a.expected_date;
            return (
              <div
                key={a.occurrence ?? subject(a)}
                className="toolbar border-t border-line py-2 text-sm"
              >
                <div className="min-w-0 space-y-1 wrap-anywhere">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={
                        [
                          'rounded bg-error-bg px-2 text-error',
                          'rounded bg-warning-bg px-2 text-warning',
                          'rounded bg-soft px-2 text-primary',
                        ][level]
                      }
                    >
                      {levels[level]}
                    </span>
                    {a.sii_number && <strong>Factura N.º {a.sii_number}</strong>}
                    {a.installment && <span>Cuota {a.installment}</span>}
                    {amount != null && a.kind !== 'settled' && (
                      <strong className="font-mono">{money(amount)}</strong>
                    )}
                  </div>
                  <Action alert={a} close={close} />
                  <p className="text-xs text-muted">
                    {date && dueDate(date)}{' '}
                    {a.days != null &&
                      a.days !== 0 &&
                      (a.days < 0 ? ' · Hace ' : ' · En ') +
                        Math.abs(a.days) +
                        (Math.abs(a.days) === 1 ? ' día' : ' días')}
                  </p>
                </div>
                {a.occurrence && <AlertCheck alert={a} />}
              </div>
            );
          })}
        </section>
      ))}
      <Pager offset={start} move={move} total={groups.length} limit={limit} />
    </div>
  );
}
