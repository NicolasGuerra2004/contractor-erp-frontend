import assert from 'node:assert/strict';

// Anonymous probes only. No credentials or valid resource IDs on the wire.
export async function verifyClientGate(api, origins, current, minimum) {
  const header = 'X-ERP-Client-Version';
  const request = (path, headers, method = 'GET') =>
    fetch(api + path, {
      method,
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
  assert.match(minimum, /^\d+\.\d+\.\d+$/);
  for (const origin of origins) {
    const res = await request('/reports/notifications', { Origin: origin, [header]: current });
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('access-control-allow-origin'), origin);
    const preflight = await request(
      '/projects/probe',
      {
        Origin: origin,
        'Access-Control-Request-Method': 'PATCH',
        'Access-Control-Request-Headers': 'authorization,content-type,x-erp-client-version',
      },
      'OPTIONS',
    );
    assert.ok(preflight.ok);
    assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
    assert.match(
      preflight.headers.get('access-control-allow-headers') || '',
      /\bx-erp-client-version\b/i,
    );
    assert.match(preflight.headers.get('access-control-allow-methods') || '', /\bPATCH\b/i);
    for (const headers of [{}, { [header]: '0.0.0' }]) {
      for (const [method, path] of [
        ['GET', '/auth/check-status'],
        ['PATCH', '/projects/probe'],
        ['POST', '/invoices'],
      ]) {
        const rejected = await request(path, { Origin: origin, ...headers }, method);
        assert.equal(rejected.status, 426, 'Falta el bloqueo de clientes antiguos');
        assert.equal(rejected.headers.get('access-control-allow-origin'), origin);
        const body = await rejected.json();
        assert.equal(body.code, 'CLIENT_UPDATE_REQUIRED');
        assert.equal(body.minimum, minimum);
      }
    }
  }
}
