import test from 'node:test';
import assert from 'node:assert/strict';
import {
  remainingToInvoice,
  planAmounts,
  invoiceNetAmounts,
  amountsError,
} from '../components/finance/forms.ts';

test('installments and single payments preserve planned pesos across rounding', () => {
  for (const amount of [1, 101, 289884, 798728, 2147483647]) {
    const suggestion = planAmounts(amount);
    assert.equal(amountsError(suggestion), undefined);
    assert.equal(Number(suggestion.total_amount), amount);
  }
  assert.deepEqual(planAmounts(798728), invoiceNetAmounts('671200'));
  assert.equal(invoiceNetAmounts('50').iva_amount, '10');
  assert.ok(amountsError({ ...planAmounts(289884), iva_amount: '46283' }));
  assert.equal(
    amountsError({ ...planAmounts(289884), iva_amount: '46283', total_amount: '289883' }),
    undefined,
  );
});

test('only live issued invoices consume the plan and the project budget', () => {
  const first = {
    id: 'a',
    installment_number: 1,
    sii_number: 10,
    total_amount: 600000,
    status: 'PAID',
  };
  const rows = [
    first,
    { ...first, id: 'b', sii_number: 11, total_amount: 200000 },
    { ...first, id: 'c', sii_number: null, status: 'PENDING' },
    { ...first, id: 'd', status: 'CANCELLED' },
  ];
  assert.equal(remainingToInvoice(rows, 1, 1000000, 1000000), 200000);
  assert.equal(remainingToInvoice(rows, 1, 1000000, 1000000, 'a'), 800000);
  assert.equal(remainingToInvoice(rows, 2, 400000, 1000000), 200000);
  assert.equal(remainingToInvoice(rows, 1, 400000, 1000000), 0);
});
