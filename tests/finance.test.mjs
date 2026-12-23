import { test } from 'node:test';
import assert from 'node:assert/strict';
import { civilDate, santiagoToday } from '../utils/values.ts';
import {
  amountsError,
  canDelete,
  changedFields,
  creditError,
  creditInput,
  distributed,
  invoiceDraft,
  invoiceError,
  invoiceInput,
  isOverdue,
  purchaseDraft,
  purchaseError,
  purchaseInput,
} from '../components/finance/forms.ts';

const project = { id: 'a', sheet: 101, title: 'Obra A', payment_modality: 'INSTALLMENTS' };
const second = { id: 'b', sheet: 102, title: 'Obra B', payment_modality: 'SINGLE_PAYMENT' };
const amounts = { net_amount: 100000, iva_amount: 19000, total_amount: 119000 };
const purchase = {
  id: 'purchase',
  ...amounts,
  document_type: 'INVOICE',
  document_number: 'A-100',
  purchase_date: '2026-12-01',
  supplier_rut: '12345678-5',
  receipt_path: '/files/purchases/test.pdf',
  allocations: [
    { id: 'row1', project, description: 'Cobre', net_amount: 60000 },
    { id: 'row2', project: second, description: 'Uniones', net_amount: 40000 },
  ],
};
const invoice = {
  ...amounts,
  project,
  id: 'invoice',
  issue_date: '2026-12-01',
  due_date: '2026-12-14',
  installment_number: 2,
  status: 'PENDING',
  sii_number: 42,
  is_draft: false,
  pdf_path: '/files/invoices/test.pdf',
};

test('only net amounts are allocated and IVA stays on the original document', () => {
  const draft = purchaseDraft(project, purchase);
  assert.equal(purchaseError(draft), undefined);
  assert.equal(distributed(draft), 100000);
  const input = purchaseInput(draft);
  assert.equal(input.iva_amount, 19000);
  assert.equal('receipt_path' in input, false);
  assert.deepEqual(input.allocations, [
    { project_id: 'a', description: 'Cobre', net_amount: 60000 },
    { project_id: 'b', description: 'Uniones', net_amount: 40000 },
  ]);
});
test('purchase edits preserve unrelated allocations and omit unchanged collections', () => {
  const draft = purchaseDraft(project, purchase);
  const original = purchaseInput(draft);
  draft.notes = '  Nueva observación ';
  assert.deepEqual(changedFields(original, purchaseInput(draft)), { notes: 'Nueva observación' });
  draft.allocations[0].description = 'Tubería de cobre';
  const patch = changedFields(original, purchaseInput(draft));
  assert.equal(patch.allocations.length, 2);
  assert.deepEqual(patch.allocations[1], original.allocations[1]);
});
test('allocations require project, description, positive amount and balanced totals', () => {
  const draft = purchaseDraft(project, purchase);
  for (const patch of [
    { project: null },
    { description: ' ' },
    { net_amount: '0' },
    { net_amount: '39999' },
    { net_amount: '40001' },
  ]) {
    assert.ok(
      purchaseError({
        ...draft,
        allocations: [draft.allocations[0], { ...draft.allocations[1], ...patch }],
      }),
    );
  }
  assert.ok(purchaseError({ ...draft, allocations: [] }));
  assert.ok(purchaseError({ ...draft, supplier_rut: '12345678-2' }));
  assert.ok(purchaseError({ ...draft, supplier_rut: '' }));
  assert.ok(purchaseError({ ...draft, document_type: undefined, supplier_rut: '' }));
  for (const document_type of ['RECEIPT', 'DISPATCH_GUIDE', 'OTHER']) {
    const optional = { ...draft, document_type, supplier_rut: ' ' };
    assert.equal(purchaseError(optional), undefined);
    assert.ok(purchaseError({ ...optional, supplier_rut: '12345678-2' }));
    assert.ok(!('supplier_rut' in purchaseInput(optional)));
    assert.equal(purchaseInput(optional, true).supplier_rut, null);
  }
});
test('integer peso amounts allow editable IVA without a fixed rate', () => {
  const values = { net_amount: '100', iva_amount: '0', total_amount: '100' };
  assert.equal(amountsError(values), undefined);
  assert.equal(amountsError({ ...values, iva_amount: '12', total_amount: '112' }), undefined);
  for (const iva_amount of ['', '-1', '0.00', '15', '2147483648'])
    assert.ok(amountsError({ ...values, iva_amount }));
});
test('all financial forms use civil dates', () => {
  for (const date of ['2024-02-29', '2000-02-29', '0001-01-01', '9999-12-31'])
    assert.ok(civilDate(date));
  for (const date of [
    '2026-02-30',
    '2026-04-31',
    '2025-02-29',
    '1900-02-29',
    '0000-01-01',
    '2024-13-01',
    '2024-01-00',
    '2024-03-01T00:00:00Z',
  ]) {
    assert.ok(!civilDate(date));
    assert.ok(purchaseError({ ...purchaseDraft(project, purchase), purchase_date: date }));
    assert.ok(creditError({ number: '10', date, reason: '' }, '0001-01-01'));
    for (const field of ['issue_date', 'due_date', 'paid_at'])
      assert.ok(invoiceError({ ...invoiceDraft(project, invoice), status: 'PAID', [field]: date }));
  }
});

test('the business day follows Santiago and overdue status starts the next day', () => {
  assert.equal(santiagoToday(new Date('2026-12-15T01:30:00Z')), '2026-12-14');
  assert.equal(isOverdue(invoice, '2026-12-14'), false);
  assert.equal(isOverdue(invoice, '2026-12-15'), true);
  for (const status of ['PAID', 'CANCELLED'])
    assert.equal(isOverdue({ ...invoice, status }, '2026-12-15'), false);
});
test('new invoices require an SII number, including pending invoices', () => {
  const draft = invoiceDraft(project, invoice);
  for (const sii_number of ['', '  '])
    assert.equal(invoiceError({ ...draft, sii_number }), 'Ingresa el número SII de la factura.');
  for (const sii_number of ['0', 'abc', '2147483648'])
    assert.ok(invoiceError({ ...draft, sii_number }));
  assert.equal(invoiceError(draft), undefined);
});
test('legacy drafts retain amounts and status and let the server assign missing due dates', () => {
  const draft = invoiceDraft(project, { ...invoice, is_draft: true, sii_number: null });
  draft.due_date = '';
  const data = JSON.parse(JSON.stringify(invoiceInput(draft)));
  assert.equal(data.status, 'PENDING');
  assert.equal(isOverdue({ ...invoice, is_draft: true, sii_number: null }, '2027-01-01'), false);
  for (const status of ['PAID', 'CANCELLED']) assert.ok(invoiceError({ ...draft, status }));
  assert.equal(data.net_amount, 100000);
  for (const field of ['sii_number', 'due_date', 'pdf_path', 'paid_at', 'credit_note_date'])
    assert.equal(field in data, false);
});
test('installment limits, due date and previously assigned SII number', () => {
  const draft = invoiceDraft(project, invoice);
  assert.equal(invoiceError(draft, invoice), undefined);
  for (const patch of [
    { project: second },
    { installment_number: 4 },
    { due_date: '2026-11-30' },
    { sii_number: '' },
  ])
    assert.ok(invoiceError({ ...draft, ...patch }, invoice));
  assert.equal(
    invoiceError({ ...draft, project: second, installment_number: 1 }, invoice),
    undefined,
  );
  const advance = { ...project, payment_modality: 'DOWN_PAYMENT' };
  const third = { ...draft, project: advance, installment_number: 3 };
  assert.ok(invoiceError(third, invoice));
  assert.ok(invoiceError(third));
  assert.equal(invoiceError({ ...third, installment_number: 2 }), undefined);
  assert.equal(
    invoiceError(third, { ...invoice, project: advance, installment_number: 3 }),
    undefined,
  );
});
test('only pending invoices without SII numbers may be physically deleted', () => {
  assert.equal(canDelete(invoice), false);
  assert.equal(canDelete({ ...invoice, is_draft: true, sii_number: null }), true);
  for (const status of ['PAID', 'CANCELLED'])
    assert.equal(canDelete({ ...invoice, is_draft: true, sii_number: null, status }), false);
});
test('cancellation requires a number and valid date but permits an empty reason', () => {
  const note = { number: '9', date: invoice.issue_date, reason: '' };
  assert.equal(creditError(note, invoice.issue_date), undefined);
  assert.deepEqual(creditInput(note), {
    credit_note_number: 9,
    credit_note_date: invoice.issue_date,
    credit_note_reason: null,
  });
  for (const patch of [{ number: '' }, { number: '0' }, { date: '' }, { date: '2026-11-30' }])
    assert.ok(creditError({ ...note, ...patch }, invoice.issue_date));
});
test('editing a cancelled invoice preserves its amounts, project and status', () => {
  const original = invoiceDraft(project, {
    ...invoice,
    status: 'CANCELLED',
    credit_note_number: 12,
    credit_note_date: '2026-12-02',
  });
  const edited = { ...original, credit: { ...original.credit, reason: 'Corrección' } };
  assert.deepEqual(changedFields(invoiceInput(original), invoiceInput(edited)), {
    credit_note_reason: 'Corrección',
  });
});
