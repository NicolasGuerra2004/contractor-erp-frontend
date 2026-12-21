import test from 'node:test';
import assert from 'node:assert/strict';
import { groupAlerts, subject } from '../components/layout/alertRules.ts';

test('keeps every invoice, additional project and service in priority order', () => {
  const base = { id: 'project', sheet: 346, kind: 'unbilled' };
  const overdue = { ...base, invoice_id: 'first', sii_number: 501, kind: 'overdue', days: -3 };
  const second = { ...base, invoice_id: 'second', sii_number: 502, kind: 'today', days: 0 };
  const additional = {
    ...base,
    id: 'additional',
    commercial_sheet: '346-1',
    kind: 'missing_order',
  };
  const account = {
    id: 'account',
    kind: 'account_soon',
    days: 3,
    account: { service_type: 'LUZ', provider: 'Company' },
  };
  const result = groupAlerts([account, additional, second, overdue]);
  assert.deepEqual(result, [[overdue, second], [account], [additional]]);
  assert.match(subject(additional), /346-1.*Solicitar OC/);
  assert.match(subject(overdue), /501/);
  assert.match(subject(account), /Company/);
});
