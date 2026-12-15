import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Check, Copy, Mail, MailPlus, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RecordChangedError } from '../../api/erpApi';
import { getInvoice } from '../../api/invoices';
import type { CollectionItem } from '../../api/reports';
import { useFormState } from '../../context/sessionDraft';
import { formatRut } from '../clients/rut';
import { money, dueDate, quantity } from '../dashboard/format';
import { refreshFinance } from '../finance/actions';
import { PaymentDialog } from '../invoices/InvoiceDialogs';
import { DownloadButton } from '../projects/Documents';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { QueryFeedback } from '../ui/QueryFeedback';
import { confirmDiscard, useFormGuard } from '../ui/useFormGuard';
import { invoiceName, invoiceText, mailto, makeReminder, sameInvoice } from './portfolio';

export type Action = 'detail' | 'pay' | 'reminder';
export type Open = (kind: Action, item: CollectionItem) => void;

function CopyButton({
  value,
  label,
  compact = false,
}: {
  value: string;
  label: string;
  compact?: boolean;
}) {
  const [result, setResult] = useState<'copied' | 'manual'>();
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult('copied');
    } catch {
      setResult('manual');
    }
  }
  return (
    <>
      <button
        type="button"
        title={label}
        aria-label={label}
        className={compact ? 'icon-btn size-7 text-primary' : 'btn btn-secondary'}
        onClick={copy}
        onBlur={() => {
          if (result === 'copied') setResult(undefined);
        }}
      >
        {result === 'copied' ? <Check size={15} /> : <Copy size={14} />}
        <span role="status" className={compact ? 'sr-only' : ''}>
          {result === 'copied' ? 'Copiado' : label}
        </span>
      </button>
      {result === 'manual' && (
        <Dialog
          label="Copia manual"
          className="dialog-panel max-w-md"
          onDismiss={() => setResult(undefined)}
        >
          <div className="space-y-3 p-4">
            <p>El navegador no permitió copiar. Selecciona el texto y usa la opción Copiar.</p>
            <textarea
              aria-label="Texto para copiar"
              className="field h-36 py-2"
              readOnly
              value={value}
              onFocus={(e) => e.target.select()}
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setResult(undefined)}
            >
              Cerrar
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

export function Contact({ email }: { email?: string | null }) {
  return email?.trim() ? (
    <div className="flex min-w-0 items-center gap-1 text-xs text-muted">
      <span className="min-w-0 wrap-anywhere xl:text-caption 2xl:text-xs" title={email}>
        {email}
      </span>
      <CopyButton compact label="Copiar correo" value={email} />
    </div>
  ) : (
    <span className="text-xs text-muted">Sin correo registrado</span>
  );
}

function Panel({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog label={title} className="dialog-panel max-w-xl" onDismiss={close}>
      <header className="form-bar border-b">
        <h2 className="section-title">{title}</h2>
        <button type="button" className="icon-btn" aria-label="Cerrar" onClick={close}>
          <X size={17} />
        </button>
      </header>
      <div className="space-y-3 p-4 wrap-anywhere">{children}</div>
    </Dialog>
  );
}

function Reminder({ item, close }: { item: CollectionItem; close: () => void }) {
  const initial = makeReminder(item);
  const [subject, setSubject] = useFormState('collection-subject', initial.subject);
  const [body, setBody] = useFormState('collection-body', initial.body);
  const dirty = subject !== initial.subject || body !== initial.body;
  const href = mailto(item.client.email, subject, body);
  useFormGuard(dirty, false);
  return (
    <Panel
      title="Preparar recordatorio"
      close={() => {
        if (!dirty || confirmDiscard()) close();
      }}
    >
      <div className="rounded bg-sidebar p-3">
        <p className="font-semibold">
          {item.client.name} · Folio #{item.project.sheet}
        </p>
        <Contact email={item.client.email} />
      </div>
      {!href && (
        <p className="notice">
          Este cliente no tiene correo. Puedes copiar el mensaje para compartirlo por otro canal.
        </p>
      )}
      <Field label="Asunto" value={subject} onChange={(e) => setSubject(e.target.value)} />
      <label className="block font-medium">
        Mensaje
        <textarea
          aria-label="Mensaje"
          className="field mt-1.5 h-auto py-2 font-normal leading-relaxed"
          rows={10}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </label>
      <p className="text-xs text-muted">
        Solo tú decides cuándo enviarlo. El ERP no envía correos ni guarda un historial de mensajes.
      </p>
      <div className="toolbar border-t border-line pt-3">
        <CopyButton key={body} label="Copiar mensaje" value={body} />
        {href && (
          <a className="btn" href={href}>
            <Mail size={16} />
            Abrir correo
          </a>
        )}
      </div>
    </Panel>
  );
}

function InvoiceDetail({
  item,
  open,
  close,
}: {
  item: CollectionItem;
  open: Open;
  close: () => void;
}) {
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ['invoices', 'collection-detail', item.invoice_id],
    queryFn: ({ signal }) => getInvoice(item.invoice_id, signal),
    gcTime: 0,
    networkMode: 'always',
    retry: false,
  });
  const invoice = query.data;
  return (
    <Panel title="Detalle de factura" close={close}>
      {!invoice || query.error ? (
        <QueryFeedback error={query.error} retry={query.refetch} />
      ) : !sameInvoice(item, invoice) ? (
        <>
          <p className="notice">
            Esta factura cambió o ya no está pendiente. Actualiza la cartera antes de continuar.
          </p>
          <button
            className="btn"
            onClick={() => {
              refreshFinance(cache);
              close();
            }}
          >
            Actualizar cartera
          </button>
        </>
      ) : (
        <>
          <div className="toolbar">
            <strong className="text-base">{invoiceName(item)}</strong>
            <span className={item.is_overdue ? 'font-semibold text-error' : 'text-primary'}>
              {item.is_overdue
                ? quantity(item.days_overdue, 'día') + ' de atraso'
                : 'Dentro del plazo'}
            </span>
          </div>
          <div className="space-y-1 rounded bg-sidebar p-3">
            <Link className="text-link" to={'/folios/detalle/' + item.project.id}>
              Folio #{item.project.sheet} · {item.project.title}
              <ArrowUpRight size={15} className="shrink-0" />
            </Link>
            <p>
              {item.client.name} · {formatRut(item.client.rut)}
            </p>
            <Contact email={item.client.email} />
          </div>
          <dl className="grid grid-cols-2 gap-3">
            {[
              ['Orden de compra', item.purchase_order_number || 'Sin informar'],
              ['Cuota', item.installment_number],
              ['Emisión', dueDate(item.issue_date)],
              ['Vencimiento', dueDate(item.due_date)],
              ['Neto', money(item.net_amount)],
              ['IVA', money(item.iva_amount)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="eyebrow">{label}</dt>
                <dd className="font-mono text-xs">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="toolbar border-y border-line py-2">
            <strong>Total con IVA</strong>
            <strong className="font-mono text-lg text-primary">{money(item.total_amount)}</strong>
          </div>
          <div className="toolbar">
            {invoice.pdf_path ? (
              <DownloadButton path={invoice.pdf_path} folder="invoices" />
            ) : (
              <p className="text-xs text-muted">Sin documento adjunto.</p>
            )}
            <CopyButton label="Copiar datos de factura" value={invoiceText(item)} />
          </div>
          <div className="toolbar">
            <button className="btn btn-secondary" onClick={() => open('reminder', item)}>
              <MailPlus size={15} />
              Preparar recordatorio
            </button>
            <button className="btn" onClick={() => open('pay', item)}>
              Registrar pago
            </button>
          </div>
        </>
      )}
    </Panel>
  );
}

interface Props {
  action: { kind: Action; item: CollectionItem };
  open: Open;
  close: () => void;
  done: (message: string) => void;
}

export function FollowUp({ action: { kind, item }, open, close, done }: Props) {
  if (kind === 'reminder') return <Reminder item={item} close={close} />;
  if (kind === 'detail') return <InvoiceDetail item={item} open={open} close={close} />;
  return (
    <PaymentDialog
      invoice={{ ...item, id: item.invoice_id }}
      close={close}
      done={done}
      beforePay={async () => {
        const latest = await getInvoice(item.invoice_id);
        if (!sameInvoice(item, latest))
          throw new RecordChangedError(
            'La factura cambió o ya no está pendiente. No se registró el pago. Cierra el diálogo y revisa la cartera actualizada.',
          );
      }}
    />
  );
}
