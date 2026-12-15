import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { AxiosError, isCancel } from 'axios';
import { getClients } from '../api/clients.ts';
import {
  cancelSessionRequests,
  erpApi,
  getApiErrorMessage,
  onSessionExpired,
  isVersionConflict,
} from '../api/erpApi.ts';
import { updateInvoice, deleteInvoice } from '../api/invoices.ts';
import { uploadDocument } from '../api/files.ts';
import { updateProject, deleteProject } from '../api/projects.ts';
import { updatePurchase, deletePurchase } from '../api/materials.ts';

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
      const message =
        config.url === '/auth/change-password' ? 'Current password is incorrect' : 'Unauthorized';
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

test('la búsqueda pide solo la página del servidor con señal de cancelación', async () => {
  const signal = new AbortController().signal;
  const calls = [];
  erpApi.defaults.adapter = async (config) => {
    assert.equal(config.signal, signal);
    calls.push(config.params);
    return { config, data: { data: [], meta: { total: 100 } } };
  };
  for (const search of ['Sur', '12.345', '12345']) await getClients(0, 20, signal, search);
  assert.deepEqual(
    calls,
    ['Sur', '12.345', '12345'].map((search) => ({ search, limit: 20, offset: 0 })),
  );
});

test('las versiones viajan en el cuerpo de la edición y en la URL del borrado y del archivo', async () => {
  const record = { id: 'r', version: 4 };
  const file = new File(['PDF'], 'ensayo.pdf', { type: 'application/pdf' });
  const calls = [];
  erpApi.defaults.adapter = async (config) => {
    calls.push(config);
    return {
      config,
      data: {
        id: 'r',
        version: 5,
        url: 'ruta',
        entity: config.url.includes('debts') ? 'debt' : 'invoice',
      },
    };
  };
  for (const [update, remove] of [
    [updateProject, deleteProject],
    [updateInvoice, deleteInvoice],
    [updatePurchase, deletePurchase],
  ]) {
    await update(record, {});
    assert.deepEqual(JSON.parse(calls.at(-1).data), { expected_version: 4 });
    await remove(record);
    assert.deepEqual(calls.at(-1).params, { expected_version: 4 });
    assert.equal(calls.at(-1).data, undefined);
    for (const version of [0, 1.5, 2147483648, '4', undefined])
      await assert.rejects(remove({ ...record, version }));
  }
  assert.equal((await uploadDocument('r', file, 'invoices', 4)).version, 5);
  assert.deepEqual(calls.at(-1).params, { expected_version: 4 });
  await uploadDocument('r', file, 'debts');
  assert.equal(calls.at(-1).params, undefined);
});

test('409 de concurrencia se distingue de cuotas, documentos, clientes y obligaciones duplicadas', () => {
  for (const url of ['/projects', '/invoices', '/materials', '/clients', '/debts']) {
    const error = new AxiosError('409', undefined, { url }, null, { status: 409, data: {} });
    const duplicate = getApiErrorMessage(error);
    assert.equal(isVersionConflict(error), false);
    error.response.data.code = 'VERSION_CONFLICT';
    assert.equal(isVersionConflict(error), true);
    assert.notEqual(getApiErrorMessage(error), duplicate);
  }
});
