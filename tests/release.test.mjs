import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('la web y el instalador rechazan residuos locales y archivos encubiertos antes de firmar', () => {
  const root = mkdtempSync(join(tmpdir(), 'erp-assets-'));
  const api = 'https://contractor-erp-api-835510744986.us-east4.run.app/api/v1';
  const valid = {
    'index.html': 'html',
    'favicon.svg': 'svg',
    'icons.svg': 'svg',
    _headers: new URL(api).origin,
    'assets/main-12345678.js': api,
  };
  const check = () =>
    spawnSync(process.execPath, ['scripts/release.mjs', 'check-assets', root], {
      windowsHide: true,
      stdio: 'pipe',
    }).status;
  mkdirSync(join(root, 'assets'));
  try {
    for (const [name, content] of Object.entries(valid)) writeFileSync(join(root, name), content);
    assert.equal(check(), 0);
    for (const [name, body] of [
      ['local.sqlite', ''],
      ['cuenta.pdf', ''],
      ['.env', ''],
      ['clave.key', ''],
      ['respaldo.dump', ''],
      ['assets/captura-12345678.png', ''],
      ['assets/mock.test-12345678.js', ''],
      ['assets/app-12345678.js', 'DB_PASSWORD'],
      ['assets/app-12345678.js', '%PDF-1.7\n'],
      ['assets/app-12345678.js', 'SQLite format 3'],
      ['assets/main-abcdef12.js', 'PGDMP'],
    ]) {
      const file = join(root, name);
      writeFileSync(file, body);
      try {
        assert.equal(check(), 1, name);
      } finally {
        unlinkSync(file);
      }
    }
  } finally {
    for (const name of Object.keys(valid)) unlinkSync(join(root, name));
    rmdirSync(join(root, 'assets'));
    rmdirSync(root);
  }
});
