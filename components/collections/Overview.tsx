import { CalendarCheck, CalendarClock, ChartNoAxesColumn, HandCoins, MailPlus } from 'lucide-react';
import { useState } from 'react';
import type { CollectionItem, CollectionsReport } from '../../api/reports';
import { money, quantity } from '../dashboard/format';
import { SummaryCard } from '../ui/ModuleParts';
import type { Open } from './FollowUp';
import { byAge, invoiceName, paymentName } from './portfolio';
import { projectFolio } from '../../types/project.types';

export function Overview({ summary: s }: { summary: CollectionsReport['summary'] }) {
  const within = s.total_receivable - s.total_overdue;
  return (
    <section aria-label="Cartera global" className="grid gap-2 grid-cols-2 xl:grid-cols-12">
      <div className="card flex flex-col justify-between gap-3 border-primary bg-primary text-card col-span-2 xl:col-span-5">
        <div className="toolbar">
          <h2 className="flex items-center gap-2 font-semibold">
            <HandCoins size={18} />
            Total pendiente de cobro
          </h2>
          <span className="rounded bg-white/15 px-2 py-1 text-xs">
            {quantity(s.pending_count, 'factura')}
          </span>
        </div>
        <div className="flex flex-wrap items-baseline gap-2">
          <strong className="font-mono text-[clamp(1.3rem,2vw,1.8rem)] leading-tight tracking-tight">
            {money(s.total_receivable)}
          </strong>
          <span className="text-xs">CLP con IVA</span>
        </div>
        <div className="toolbar border-t border-white/25 pt-2 text-xs">
          <span>
            Neto <strong className="font-mono">{money(s.total_receivable_net)}</strong>
          </span>
          <span>
            IVA <strong className="font-mono">{money(s.total_receivable_iva)}</strong>
          </span>
        </div>
      </div>
      <SummaryCard
        title="Cartera vencida"
        icon={CalendarClock}
        className="max-sm:p-2 xl:col-span-4"
        tone={s.overdue_count ? 'error' : 'primary'}
        value={money(s.total_overdue)}
        unit="CLP con IVA"
        caption={
          <div className="space-y-1">
            <strong className={s.overdue_count ? 'text-error' : 'text-primary'}>
              {quantity(s.overdue_count, 'factura vencida', 'facturas vencidas')}
            </strong>
            <div className="toolbar gap-y-0 text-muted">
              <span>
                Neto <span className="font-mono">{money(s.total_overdue_net)}</span>
              </span>
              <span>
                IVA <span className="font-mono">{money(s.total_overdue_iva)}</span>
              </span>
            </div>
          </div>
        }
      />
      <SummaryCard
        title="Dentro del plazo"
        icon={CalendarCheck}
        className="max-sm:p-2 xl:col-span-3"
        value={money(within)}
        unit="CLP con IVA"
        caption={
          <div className="space-y-1">
            <strong className="text-primary">
              {quantity(s.pending_count - s.overdue_count, 'factura')}
            </strong>
            <p className="text-muted">Incluye las que vencen hoy.</p>
          </div>
        }
      />
    </section>
  );
}

export function Aging({
  items,
  selected,
  choose,
}: {
  items: CollectionItem[];
  selected?: number;
  choose: (index: number) => void;
}) {
  const groups = byAge(items);
  const max = Math.max(1, ...groups.map((g) => g.total));
  return (
    <section className="card space-y-2 lg:col-span-7">
      <div className="toolbar">
        <h2 className="section-title">
          <ChartNoAxesColumn className="text-primary" size={17} />
          Antigüedad de la deuda
        </h2>
        <span className="text-xs text-muted">Cartera global · con IVA</span>
      </div>
      <div>
        {groups.map((group, index) => (
          <button
            type="button"
            key={group.label}
            aria-pressed={selected === index}
            disabled={!group.count}
            onClick={() => choose(index)}
            className="grid min-h-8 w-full grid-cols-[6rem_1fr_1.4rem_minmax(5rem,auto)] items-center gap-1 sm:grid-cols-[7rem_1fr_2rem_minmax(6rem,auto)] sm:gap-2 rounded px-1 text-left text-xs enabled:hover:bg-sidebar disabled:text-muted aria-pressed:bg-soft"
          >
            <span>{group.label}</span>
            <span className="h-2 overflow-hidden rounded-sm bg-sidebar">
              <span
                className={'block h-full rounded-sm ' + group.color}
                style={{ width: (100 * group.total) / max + '%' }}
              />
            </span>
            <span className="text-right font-mono text-muted">
              {group.count}
              <span className="sr-only"> facturas</span>
            </span>
            <strong className="text-right font-mono">{money(group.total)}</strong>
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">Selecciona un tramo para consultar sus facturas.</p>
    </section>
  );
}

export function QuickReminder({ items, open }: { items: CollectionItem[]; open: Open }) {
  const [id, setId] = useState('');
  const item = items.find((i) => i.invoice_id === id) ?? items[0];
  if (!item)
    return (
      <section className="card lg:col-span-5">
        <h2 className="section-title">Recordatorio rápido</h2>
        <p className="mt-2 text-xs text-muted">Ajusta los filtros para elegir una factura.</p>
      </section>
    );
  return (
    <section className="card flex flex-col gap-3 lg:col-span-5">
      <h2 className="section-title">
        <MailPlus size={17} className="text-primary" />
        Recordatorio rápido
      </h2>
      <label className="text-xs font-medium">
        Factura pendiente
        <select
          className="field mt-1.5 text-xs"
          aria-label="Factura pendiente"
          value={item.invoice_id}
          onChange={(e) => setId(e.target.value)}
        >
          {items.map((i) => (
            <option key={i.invoice_id} value={i.invoice_id}>
              {projectFolio(i.project)} · {invoiceName(i)} · {paymentName(i)} · {i.client.name}
            </option>
          ))}
        </select>
      </label>
      <div className="rounded bg-surface p-2 text-xs">
        <p className="font-semibold">{item.client.name}</p>
        <p className="text-muted">
          {item.client.email || 'Sin correo registrado'} · {money(item.total_amount)} con IVA
        </p>
      </div>
      <p className="text-xs text-muted">
        Revisa y edita el mensaje antes de copiarlo o abrirlo en tu aplicación de correo.
      </p>
      <button className="btn mt-auto self-start" onClick={() => open('reminder', item)}>
        <MailPlus size={15} />
        Crear borrador
      </button>
    </section>
  );
}
