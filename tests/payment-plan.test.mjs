import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  initialDraft,
  paymentRows,
  paymentIssue,
  projectChanges,
  projectInput,
  editPayment,
  withVat,
} from '../components/projects/budget.ts';
import {
  missingMonthly,
  groupServices,
  defaults,
  filterDebts,
  draftFor,
  debtInput,
} from '../components/debts/model.ts';

const base = { ...initialDraft(), client: { id: 'client' }, total_net: '100' };

test('un pago, anticipo o tres cuotas suman exactamente el total bruto, incluso al redondear', () => {
  for (const [mode, count] of [
    ['SINGLE_PAYMENT', 1],
    ['DOWN_PAYMENT', 2],
    ['INSTALLMENTS', 3],
  ]) {
    for (const net of [3, 50, 100, 101, 1020000, 2147483647]) {
      const draft = { ...base, payment_modality: mode, total_net: String(net) };
      const payments = projectInput(draft).payment_plan;
      assert.equal(paymentIssue(draft), undefined);
      assert.equal(payments.length, count);
      assert.equal(
        payments.reduce((sum, p) => sum + p.amount, 0),
        withVat(net),
      );
      assert.ok(payments.every((p) => p.expected_date === null && Number.isInteger(p.amount)));
      assert.ok(payments[0].amount - payments.at(-1).amount <= 1);
    }
  }
});

test('anticipo editable por porcentaje o pesos, fechas y saldo sin redondear dos veces', () => {
  const advance = { ...base, payment_modality: 'DOWN_PAYMENT', advanceRate: '30,01' };
  assert.deepEqual(
    paymentRows(advance).map((p) => p.amount),
    ['36', '83'],
  );
  const fixed = { ...advance, advanceRate: undefined, ...editPayment(advance, 0, '40') };
  fixed.payment_plan[0].expected_date = '2027-03-01';
  assert.deepEqual(projectInput(fixed).payment_plan, [
    { amount: 40, expected_date: '2027-03-01' },
    { amount: 79, expected_date: null },
  ]);
  for (const advanceRate of ['0', '100', '30,333', 'x'])
    assert.ok(paymentIssue({ ...advance, advanceRate }));
  for (const amount of ['0', '119', '-10', '20.5', ''])
    assert.ok(paymentIssue({ ...fixed, ...editPayment(fixed, 0, amount) }));
  fixed.payment_plan[0].expected_date = '2027-02-29';
  assert.ok(paymentIssue(fixed));
});

test('cada cuota se puede ajustar, persiste al editar y no produce cambios espurios', () => {
  let draft = { ...base, payment_modality: 'INSTALLMENTS' };
  assert.deepEqual(
    paymentRows(draft).map((p) => p.amount),
    ['40', '40', '39'],
  );
  for (const [i, amount] of [
    [0, '20'],
    [1, '35'],
    [2, '50'],
  ])
    draft = { ...draft, ...editPayment(draft, i, amount) };
  assert.deepEqual(
    paymentRows(draft).map((p) => p.amount),
    ['20', '49', '50'],
  );
  draft.payment_plan[1].expected_date = '2027-04-21';
  const saved = projectInput(draft);
  const reopened = initialDraft({ ...saved, client: base.client });
  assert.equal(reopened.payment_modality, draft.payment_modality);
  assert.deepEqual(projectInput(reopened).payment_plan, saved.payment_plan);
  assert.deepEqual(projectChanges(reopened, projectInput(reopened)), {});
  assert.ok(paymentIssue({ ...draft, ...editPayment(draft, 2, 'xyz') }));
  assert.ok(paymentIssue({ ...draft, total_net: '1' }));
  const historical = initialDraft({ ...saved, client: base.client, payment_plan: null });
  assert.deepEqual(paymentRows(historical), []);
  assert.deepEqual(
    projectChanges(historical, projectInput({ ...historical, title: 'Actualizado' })),
    { title: 'Actualizado' },
  );
});

test('solo se recuerda el mes anterior, incluso de diciembre a enero, sin arrastrar pagos únicos', () => {
  const last = {
    id: 'a',
    recurrence: 'MONTHLY',
    service_type: 'LUZ',
    provider: 'Luz Sur',
    period: '2026-12',
    amount: 100,
    due_date: '2026-12-27',
    is_paid: true,
  };
  const once = { ...last, id: 'b', recurrence: 'ONE_TIME', is_paid: false };
  const rows = [once, last, { ...last, provider: 'Otra empresa', period: '2026-11' }];
  const groups = groupServices(rows);
  assert.deepEqual(missingMonthly(groups, '2027-01'), [last]);
  const copy = draftFor({ kind: 'copy', debt: last, period: '2027-01' });
  assert.equal(copy.amount, '');
  assert.equal(copy.due_date, '');
  assert.equal(copy.is_paid, false);
  const input = debtInput({
    ...copy,
    amount: '90',
    due_date: '2027-01-10',
    provider: ' luz  sur ',
  });
  assert.deepEqual(missingMonthly(groupServices([...rows, input]), '2027-01'), []);
  assert.deepEqual(
    filterDebts(rows, { ...defaults, recurrence: 'ONE_TIME', status: 'Vencidas' }, '2027-01-01'),
    [once],
  );
});
