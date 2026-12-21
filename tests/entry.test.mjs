import test from 'node:test';
import assert from 'node:assert/strict';
import { displayEntry, entryIssue, parseEntry } from '../components/ui/entry.ts';
import { paymentRows, paymentIssue, initialDraft } from '../components/projects/budget.ts';

test('Chilean pesos use exact whole amounts, without rounding or guessing partial groups', () => {
  for (const raw of ['20.000', '$ 20.000', '00020000', '20000', '20.000,00']) {
    const amount = parseEntry('pesos', raw);
    assert.equal(amount, '20000');
    assert.equal(displayEntry('pesos', amount, false), '20.000');
    assert.equal(displayEntry('pesos', amount, true), '20000');
  }
  assert.equal(parseEntry('pesos', '0'), '0');
  for (const text of ['.000', '$ .000', '0.001', '20,', ',00', '0..000'])
    assert.equal(parseEntry('pesos', text), null);
  assert.equal(parseEntry('pesos', ''), '');
  for (const text of ['-200', '1e2', '2a3', '+5', '10 20'])
    assert.equal(parseEntry('pesos', text), undefined);
  for (const text of ['2.', '20.00', '20..000', '2000.000', '.123', '20,30'])
    assert.equal(parseEntry('pesos', text), null);
  assert.equal(entryIssue('pesos', '0'), undefined);
  assert.ok(entryIssue('positivePesos', '0'));
  assert.equal(entryIssue('pesos', '2147483647'), undefined);
  assert.ok(entryIssue('pesos', '2147483648'));
  assert.equal(entryIssue('payment', '2555505540'), undefined);
  assert.ok(entryIssue('payment', '2555505541'));
});

test('quantities and percentages use a decimal comma and round-trip with two decimals', () => {
  for (const [raw, expected] of [
    ['1.234,50', '1234.5'],
    ['20.000', '20000'],
    [',05', '0.05'],
    ['01,00', '1'],
    ['00,10', '0.1'],
  ]) {
    const value = parseEntry('quantity', raw);
    assert.equal(value, expected);
    assert.equal(parseEntry('quantity', displayEntry('quantity', value, false)), value);
  }
  for (const kind of ['quantity', 'advance', 'markup']) {
    assert.equal(parseEntry(kind, '1.25'), '1.25');
    assert.equal(parseEntry(kind, '0.01'), '0.01');
    assert.equal(parseEntry(kind, '1.234,50'), '1234.5');
    assert.equal(parseEntry(kind, '0.125'), null);
    assert.equal(parseEntry(kind, '1.2345'), null);
    assert.equal(parseEntry(kind, '1,234.5'), undefined);
  }
  for (const raw of ['1,2,3', '1,234', '1,2.3', '10%', '10e1'])
    assert.equal(parseEntry('advance', raw), undefined);
  assert.ok(entryIssue('quantity', '0'));
  assert.equal(entryIssue('quantity', '99999999.99'), undefined);
  assert.ok(entryIssue('quantity', '100000000'));
  assert.equal(entryIssue('markup', '0'), undefined);
  assert.equal(entryIssue('markup', '125.55'), undefined);
  assert.ok(entryIssue('markup', '1000000'));
  for (const rate of ['0', '100', '101']) {
    const draft = {
      ...initialDraft(),
      total_net: '20000',
      payment_modality: 'DOWN_PAYMENT',
      advanceRate: rate,
    };
    assert.ok(entryIssue('advance', rate));
    assert.ok(paymentIssue(draft));
    assert.deepEqual(
      paymentRows(draft).map((p) => p.amount),
      ['', ''],
    );
  }
});

test('field limits match integer columns, detail precision and plan limits', () => {
  for (const kind of ['identifier', 'positivePesos', 'payment']) {
    assert.equal(entryIssue(kind, ''), undefined);
    assert.ok(entryIssue(kind, '0'));
    assert.equal(entryIssue(kind, '1'), undefined);
  }
  for (const kind of ['identifier', 'positivePesos']) {
    assert.equal(entryIssue(kind, '2147483647'), undefined);
    assert.ok(entryIssue(kind, '2147483648'));
  }
  assert.equal(entryIssue('quantity', '0.01'), undefined);
  assert.equal(entryIssue('advance', '99.99'), undefined);
  assert.equal(entryIssue('markup', '999999.99'), undefined);
  assert.ok(entryIssue('markup', '999999.999'));
  assert.equal(parseEntry('phone', '1'.repeat(21)), undefined);
  assert.equal(parseEntry('item', '1'.repeat(51)), undefined);
});

test('identifiers retain their own rules, including additional folios, items, RUT and telephone', () => {
  for (const raw of ['1.000', '1e4', '-10', 'RUT', '12-3', '1,5'])
    assert.equal(parseEntry('identifier', raw), undefined);
  assert.equal(parseEntry('identifier', '000123'), '123');
  assert.ok(entryIssue('identifier', '0'));
  assert.equal(parseEntry('reference', '4484-1'), '4484-1');
  assert.equal(parseEntry('item', '1.1.2'), '1.1.2');
  assert.equal(parseEntry('rut', '12.345.678-X'), undefined);
  assert.equal(displayEntry('rut', parseEntry('rut', '12345670k'), false), '12.345.670-K');
  assert.equal(entryIssue('rut', '12345670k'), undefined);
  assert.ok(entryIssue('rut', '123456789'));
  assert.equal(parseEntry('phone', '+56 9 1234-5678'), '+56 9 1234-5678');
  assert.equal(parseEntry('phone', '9+01234'), undefined);
  assert.equal(parseEntry('phone', '9abcdef'), undefined);
  assert.ok(entryIssue('phone', '()'));
});
