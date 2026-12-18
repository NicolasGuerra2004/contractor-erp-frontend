import test from 'node:test';
import assert from 'node:assert/strict';
import { planAmounts, invoiceNetAmounts, amountsError } from '../components/finance/forms.ts';

test('cuota y pago único conservan los pesos previstos, incluso con redondeo', () => {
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
