import { test } from 'node:test';
import assert from 'node:assert/strict';
import { santiagoToday } from '../utils/values.ts';
import {
  debtError,
  debtInput,
  debtPatch,
  defaults,
  draftFor,
  filterDebts,
  groupServices,
  paymentFields,
  statusOf,
  summarize,
  totalOf,
  types,
} from '../components/debts/model.ts';

const today = '2026-12-14';
const month = '2026-12';
const water = {
  id: 'agua',
  provider: 'Aguas del Valle',
  account_number: '0007',
  service_type: 'AGUA',
  period: month,
  amount: 21000,
  due_date: today,
  description: 'Bodega',
  receipt_path: '/files/debts/a.pdf',
  is_paid: false,
  paid_at: null,
  created_at: '2026-12-01T08:00:00Z',
  updated_at: '2026-12-02T08:00:00Z',
};
const power = {
  ...water,
  id: 'luz',
  provider: 'Energía Central',
  account_number: null,
  service_type: 'LUZ',
  amount: 34000,
  due_date: '2026-12-12',
};
const paid = {
  ...water,
  id: 'pago',
  service_type: 'INTERNET',
  provider: 'Internet Sur',
  amount: 42000,
  due_date: '2026-12-02',
  is_paid: true,
  paid_at: '2026-11-30',
};
const debts = [water, paid, power];

test('Santiago dates include the due day and respect paid status', () => {
  const here = santiagoToday(new Date('2026-12-15T02:59:00Z'));
  assert.equal(here, today);
  assert.equal(statusOf(water, here), 'Pendiente');
  assert.equal(statusOf(water, santiagoToday(new Date('2026-12-15T03:01:00Z'))), 'Vencido');
  assert.equal(statusOf(power, here), 'Vencido');
  assert.equal(statusOf(paid, here), 'Pagado');
});

test('period summaries include cross-month payments and separate prior outstanding debts', () => {
  const old = { ...water, period: '2026-11', amount: 8000 };
  const rows = [...debts, old, { ...water, period: '2027-01' }];
  assert.deepEqual(
    summarize(
      rows.filter((d) => d.period === month),
      today,
    ),
    {
      total: 97000,
      paid: 42000,
      pending: 55000,
      overdue: 34000,
      paidCount: 1,
      pendingCount: 2,
      overdueCount: 1,
      todayCount: 1,
    },
  );
  assert.equal(totalOf(rows.filter((d) => d.period < month && !d.is_paid)), 8000);
  assert.equal(summarize([], today).total, 0);
});

test('history groups by type, provider and account with newest periods first', () => {
  const old = {
    ...water,
    provider: ' AGUAS   DEL VALLE ',
    period: '2026-11',
    due_date: '2027-01-01',
    amount: 7500,
  };
  const history = groupServices([
    old,
    water,
    { ...water, provider: 'Aguas del Sur' },
    { ...water, account_number: '0008' },
    paid,
    power,
    { ...power, period: '2026-10' },
  ]);
  assert.equal(history.length, 5);
  const entry = history.find((g) => g.latest === water);
  assert.deepEqual(entry.entries, [water, old]);
  assert.equal(entry.latest.amount, 21000);
  assert.equal(history.find((g) => g.latest === power).entries.length, 2);
});

test('OTRO preserves obligations with matching services and periods', () => {
  const older = { ...power, service_type: 'OTRO', provider: null };
  const newer = { ...older, id: 'otro', created_at: '2026-12-03T08:00:00Z' };
  const [group] = groupServices([older, newer]);
  assert.equal(group.latest.id, newer.id);
  assert.equal(group.entries.length, 2);
  assert.equal(totalOf(group.entries), 68000);
});

test('references omit dates, amounts, status, notes and attachments', () => {
  const draft = draftFor({ kind: 'copy', debt: paid });
  assert.deepEqual(draft, {
    recurrence: 'MONTHLY',
    service_type: 'INTERNET',
    provider: 'Internet Sur',
    account_number: '0007',
    period: '',
    amount: '',
    due_date: '',
    paid_at: '',
    description: '',
    is_paid: false,
  });
  assert.ok(debtError(draft));
  const input = debtInput({ ...draft, period: '2027-01', amount: '1200', due_date: '2027-02-01' });
  assert.equal(input.amount, 1200);
  assert.equal(input.paid_at, null);
  assert.ok(!('receipt_path' in input));
});

test('the form requires service, period, due date, positive CLP amount and valid optional dates', () => {
  const draft = { ...draftFor({ kind: 'new', period: month }), amount: '3500', due_date: today };
  assert.ok(debtError(draft));
  assert.equal(types.length, 8);
  for (const service_type of types) {
    const filled = { ...draft, service_type };
    assert.equal(debtError(filled), undefined);
    assert.equal(debtInput(filled).account_number, null);
    assert.equal(debtInput(filled).provider, null);
  }
  for (const patch of [
    { period: '2026-13' },
    { period: '2026-2' },
    { due_date: '' },
    { amount: '0' },
    { amount: '1.5' },
    { amount: '-200' },
    { amount: '2147483648' },
    { provider: 'a'.repeat(101) },
    { account_number: 'a'.repeat(51) },
    { is_paid: true, paid_at: '2026-04-31' },
    { due_date: '2026-02-30' },
  ])
    assert.ok(debtError({ ...draft, service_type: 'TAG', ...patch }));
});

test('editing sends only changes and allows optional fields to be cleared', () => {
  const draft = draftFor({ kind: 'edit', debt: water });
  assert.deepEqual(debtPatch(water, debtInput(draft)), {});
  assert.deepEqual(
    debtPatch(water, debtInput({ ...draft, account_number: '  ', provider: '', description: '' })),
    { account_number: null, provider: null, description: null },
  );
  assert.equal(debtInput(draft).account_number, '0007');
});

test('reversals omit paid_at and creation accepts an optional Santiago date', () => {
  assert.deepEqual(paymentFields(false, today), { is_paid: false });
  assert.deepEqual(paymentFields(true, ''), { is_paid: true, paid_at: null });
  assert.deepEqual(paymentFields(true, today), { is_paid: true, paid_at: today });
  const draft = draftFor({ kind: 'edit', debt: paid });
  assert.deepEqual(debtPatch(paid, debtInput({ ...draft, is_paid: false })), {
    is_paid: false,
  });
  assert.deepEqual(debtPatch(paid, debtInput({ ...draft, paid_at: today })), {
    is_paid: true,
    paid_at: today,
  });
  const inconsistent = { ...paid, is_paid: false };
  const repaired = debtInput(draftFor({ kind: 'edit', debt: inconsistent }));
  assert.deepEqual(debtPatch(inconsistent, repaired), { is_paid: false });
  const groups = groupServices(
    [' 001  A ', '001 A', '001 a', '1 A', '', ' '].map((account_number) => ({
      ...water,
      account_number,
    })),
  );
  assert.equal(groups.length, 4);
});

test('filters and sorts apply to the full selection without mutating the list', () => {
  const filter = (patch) => filterDebts(debts, { ...defaults, ...patch }, today);
  assert.deepEqual(filter({ status: 'Pendientes' }), [power, water]);
  assert.deepEqual(filter({ status: 'Vencidas' }), [power]);
  assert.deepEqual(filter({ status: 'Pagadas' }), [paid]);
  assert.deepEqual(filter({ search: 'enerGIA', type: 'LUZ' }), [power]);
  assert.deepEqual(filter({ search: '0007', type: 'AGUA' }), [water]);
  assert.deepEqual(filter({ search: 'BODEGA', status: 'Pagadas' }), [paid]);
  assert.deepEqual(filter({ search: 'sur', type: 'AGUA' }), []);
  for (const [order, first] of Object.entries({ due: paid, latest: water, high: paid, low: water }))
    assert.equal(filter({ order })[0], first);
  assert.deepEqual(debts, [water, paid, power]);
});
