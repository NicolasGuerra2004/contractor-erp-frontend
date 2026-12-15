import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatRut, validRut } from '../components/clients/rut.ts';
import {
  initialDraft,
  itemTotal,
  projectChanges,
  projectInput,
  validateBudget,
  validateGeneral,
} from '../components/projects/budget.ts';

const item = {
  item_number: 1,
  description: 'Revestimiento',
  quantity: '12,35',
  unit: 'M2',
  unit_price: '31950',
};
const draft = {
  ...initialDraft(),
  client: { id: 'cliente', name: 'Cliente de prueba', rut: '12345678-5' },
  sheet: '4321',
  title: 'Obra de prueba',
  date: '2026-12-14',
  total_net: '1490000',
};

test('RUT con puntos, sin separadores y con verificador K', () => {
  assert.equal(formatRut('123456785'), '12.345.678-5');
  assert.equal(formatRut('76000006k'), '76.000.006-K');
  assert.equal(validRut('76.000.006-k'), true);
  assert.equal(validRut('12345678-5'), true);
  for (const value of ['12.345.678-4', '12345-2', '123A45678-5', ''])
    assert.equal(validRut(value), false);
});

test('folio manual positivo, cliente y título obligatorios', () => {
  assert.equal(validateGeneral(draft), undefined);
  for (const sheet of ['', '0', '-10', '3.5', '2147483648'])
    assert.ok(validateGeneral({ ...draft, sheet }));
  assert.ok(validateGeneral({ ...draft, client: null }));
  assert.ok(validateGeneral({ ...draft, date: '2026-04-31' }));
  assert.ok(validateGeneral({ ...draft, title: '   ' }));
});

test('cantidades decimales con punto o coma y redondeo de pesos', () => {
  assert.equal(itemTotal(item), 394583);
  const fraction = { ...item, quantity: '0,29', unit_price: '50' };
  assert.equal(itemTotal(fraction), 15);
  assert.equal(
    JSON.stringify(projectInput({ ...draft, details: [fraction] })).includes('"total":15'),
    true,
  );
  assert.equal(itemTotal({ ...item, quantity: '99999999.99', unit_price: '2147483647' }), null);
  assert.equal(itemTotal({ ...item, quantity: '1', unit_price: '2147483647' }), 2147483647);
  assert.equal(itemTotal({ ...item, quantity: '12.35' }), 394583);
  assert.equal(itemTotal({ ...item, quantity: '0.01', unit_price: '50' }), 1);
  for (const quantity of ['0', '1.005', '100000000', '2e2', '-2'])
    assert.equal(itemTotal({ ...item, quantity }), null);
  for (const unit_price of ['3.2', '-1', '2147483647'])
    assert.equal(itemTotal({ ...item, unit_price }), null);
});

test('presupuesto simple y cuadratura independiente de la suma de partidas', () => {
  assert.equal(validateBudget(draft), undefined);
  assert.ok(validateBudget({ ...draft, total_net: '' }));
  assert.ok(validateBudget({ ...draft, total_net: '13.8' }));
  const full = {
    ...draft,
    total_cost: '1100000',
    general_expenses: '130000',
    utilities: '260000',
    details: [item],
  };
  assert.equal(validateBudget(full), undefined);
  assert.ok(validateBudget({ ...full, total_net: '1489999' }));
  assert.ok(validateBudget({ ...full, details: [{ ...item, description: '  ' }] }));
});

test('la edición omite el folio, las partidas equivalentes y los campos sin cambios', () => {
  const original = { ...draft, details: [item], work_place: 'Centro' };
  const edited = {
    ...original,
    sheet: '123',
    title: 'Otro título',
    details: [{ ...item, quantity: '12.35' }],
  };
  assert.deepEqual(projectChanges(original, projectInput(edited)), { title: 'Otro título' });
  assert.deepEqual(projectChanges(original, projectInput({ ...original, work_place: '' })), {
    work_place: null,
  });
  assert.deepEqual(projectChanges(original, projectInput(original)), {});
});

test('solo un cambio efectivo reemplaza la colección completa de partidas', () => {
  const original = { ...draft, details: [item, { ...item, item_number: 2 }] };
  const edited = { ...original, details: [{ ...item, quantity: '2' }, original.details[1]] };
  const changes = projectChanges(original, projectInput(edited));
  assert.deepEqual(Object.keys(changes), ['details']);
  assert.equal(changes.details.length, 2);
  assert.equal(changes.details[0].total, 63900);
  assert.equal(changes.details[1].total, 394583);
  assert.deepEqual(projectChanges(original, projectInput({ ...original, details: [] })), {
    details: [],
  });
});
