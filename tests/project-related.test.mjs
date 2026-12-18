import assert from 'node:assert/strict';
import test from 'node:test';
import { additionalProjectDraft, nextAvailableAdditionalNumber } from '../components/projects/budget.ts';
import {
  compareInvoiceProject,
  isAmbiguousBaseReference,
  isExactInvoiceProjectMatch,
} from '../components/invoices/project-selection.ts';
import { projectFolio } from '../types/project.types.ts';

const original = {
  id: 'original',
  sheet: 4454,
  additional_number: 0,
  commercial_sheet: '4454',
  title: 'Reparación',
  client: { id: 'client', name: 'Cliente', rut: '1-9' },
  related_projects: [
    { id: 'additional-1', sheet: 4454, additional_number: 1, commercial_sheet: '4454-1' },
    { id: 'additional-3', sheet: 4454, additional_number: 3, commercial_sheet: '4454-3' },
  ],
};

test('commercial identifiers preserve originals and identify additional folios', () => {
  assert.equal(projectFolio(original), '4454');
  assert.equal(projectFolio(original.related_projects[0]), '4454-1');
});

test('a base-only invoice reference is ambiguous when additional folios exist', () => {
  assert.equal(isAmbiguousBaseReference('4454', original), true);
  assert.equal(isExactInvoiceProjectMatch('4454', original), false);
  assert.equal(
    isExactInvoiceProjectMatch('4454-1', original.related_projects[0]),
    true,
  );
});

test('additional folios suggest the next free number without copying financial data', () => {
  assert.equal(nextAvailableAdditionalNumber([1, 3]), 2);
  const draft = additionalProjectDraft(original);
  assert.equal(draft.sheet, '4454');
  assert.equal(draft.additional_number, 2);
  assert.equal(draft.parent_project_id, 'original');
  assert.equal(draft.client?.id, 'client');
  assert.deepEqual(draft.details, []);
  assert.equal(draft.total_net, '');
  assert.equal(draft.payment_plan, undefined);
});

test('invoice matching requires a valid RUT and distinguishes the selected client from a suggestion', () => {
  const client = { rut: '12.345.678-5', name: 'Cliente' };
  const item = { ...original, client, related_projects: [] };
  const fields = { sheet: '4454', rut: '123456785', customer: ' cliente ' };
  const exact = compareInvoiceProject(fields, item, item);
  assert.equal(exact.match, item);
  assert.equal(exact.different, false);
  assert.equal(compareInvoiceProject(fields, original, item).ambiguousBase, true);
  assert.equal(compareInvoiceProject({ ...fields, rut: '' }, item, item).match, undefined);
  assert.equal(compareInvoiceProject(fields, item, original).different, true);
  assert.equal(compareInvoiceProject(fields, item, { ...item, commercial_sheet: '4454-1', additional_number: 1 }).otherSheet, true);
});
