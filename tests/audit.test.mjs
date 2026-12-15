import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { AxiosError, isCancel } from 'axios';
import { getClientDirectory } from '../api/clients.ts';
import {
  cancelSessionRequests,
  erpApi,
  getApiErrorMessage,
  onSessionExpired,
  RecordChangedError,
} from '../api/erpApi.ts';
import { checkInvoice } from '../api/invoices.ts';
import { checkPurchase } from '../api/materials.ts';

// Este proceso de prueba usa un adaptador local y nunca envía solicitudes HTTP.
let token = 'primera';
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => token } });
afterEach(() => {
  token = 'primera';
});

function respond(data) {
  erpApi.defaults.adapter = async (config) => ({ config, data });
}

test('un cambio de cuenta descarta respuestas tardías y permite consultar con la nueva sesión', async () => {
  erpApi.defaults.adapter = async (config) => {
    token = 'segunda';
    return { config };
  };
  await assert.rejects(erpApi.post('/debts'), isCancel);
  erpApi.defaults.adapter = async (config) => {
    cancelSessionRequests();
    return { config };
  };
  await assert.rejects(erpApi.post('/auth/login'), isCancel);
  respond('vigente');
  assert.equal((await erpApi.get('/clients')).data, 'vigente');
});

test('una contraseña actual incorrecta no invalida la sesión, un JWT rechazado sí', async () => {
  let expired = 0;
  const eject = onSessionExpired(() => expired++);
  try {
    erpApi.defaults.adapter = async (config) => {
      const message = config.url === '/auth/change-password' ? 'Current password is incorrect' : 'Unauthorized';
      throw new AxiosError('401', undefined, config, null, { status: 401, data: { message } });
    };
    await assert.rejects(erpApi.patch('/auth/change-password'), (error) =>
      getApiErrorMessage(error).includes('contraseña actual'),
    );
    assert.equal(expired, 0);
    await assert.rejects(erpApi.get('/clients'));
    assert.equal(expired, 1);
  } finally {
    eject();
  }
});

test('la búsqueda distingue un directorio vacío de páginas truncadas o repetidas', async () => {
  const signal = new AbortController().signal;
  respond({ data: [], meta: { offset: 0, total: 0 } });
  assert.deepEqual(await getClientDirectory(signal), []);
  respond({ data: [], meta: { offset: 0, total: 2 } });
  await assert.rejects(getClientDirectory(signal), RecordChangedError);
  for (const repeat of [true, false]) {
    erpApi.defaults.adapter = async (config) => {
      const { offset } = config.params;
      const data = [{ id: repeat ? '0' : String(offset) }];
      return { config, data: { data, meta: { offset, total: 2 } } };
    };
    if (repeat) await assert.rejects(getClientDirectory(signal), RecordChangedError);
    else assert.equal((await getClientDirectory(signal)).length, 2);
  }
});

test('la ficha comprueba importe, estado y versión de la factura antes de confirmar', async () => {
  const invoice = {
    id: 'a', status: 'PENDING', total_amount: 119000, updated_at: 'v1',
    issue_date: '2026-11-01', due_date: '2026-12-01', project: { id: 'p', client: { id: 'c' } },
  };
  respond(invoice);
  await checkInvoice(invoice);
  for (const change of [{ total_amount: 238000 }, { status: 'PAID' }, { updated_at: 'v2' }]) {
    respond({ ...invoice, ...change });
    await assert.rejects(checkInvoice(invoice), RecordChangedError);
  }
});

test('reordenar asignaciones no bloquea una compra, reemplazarlas sí', async () => {
  const allocation = (id) => ({ id, project: { id: 'p' } });
  const doc = { id: 'c', updated_at: 'v1', allocations: [allocation('a'), allocation('b')] };
  respond({ ...doc, allocations: [...doc.allocations].reverse() });
  await checkPurchase(doc);
  respond({ ...doc, allocations: [allocation('a'), allocation('c')] });
  await assert.rejects(checkPurchase(doc), RecordChangedError);
});
