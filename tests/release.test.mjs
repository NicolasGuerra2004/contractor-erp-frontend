import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('web and installer reject stale and disguised files before signing', () => {
  const root = mkdtempSync(join(tmpdir(), 'erp-assets-'));
  const api = 'https://contractor-erp-api-835510744986.us-east4.run.app/api/v1';
  const valid = {
    'index.html': 'html',
    'favicon.svg': 'svg',
    'icons.svg': 'svg',
    _headers: new URL(api).origin,
    'assets/main-12345678.js': api,
  };
  const fonts = 'fonts/ibm-plex-serif';
  const fontNames = ['IBMPlexSerif-Bold.woff2', 'IBMPlexSerif-Regular.woff2', 'IBMPlexSerif-SemiBold.woff2', 'LICENSE.txt'];
  for (const name of fontNames) valid[fonts + '/' + name] = readFileSync(join('public', fonts, name));
  const check = () =>
    spawnSync(process.execPath, ['scripts/release.mjs', 'check-assets', root], {
      windowsHide: true,
      stdio: 'pipe',
    }).status;
  mkdirSync(join(root, 'assets'));
  mkdirSync(join(root, fonts), { recursive: true });
  try {
    for (const [name, content] of Object.entries(valid)) writeFileSync(join(root, name), content);
    assert.equal(check(), 0);
    const font = fonts + '/' + fontNames[0];
    writeFileSync(join(root, font), 'substituted');
    assert.equal(check(), 1);
    writeFileSync(join(root, font), valid[font]);
    for (const [name, body] of [
      [fonts + '/unknown.woff2', ''],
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
    rmdirSync(join(root, fonts));
    rmdirSync(join(root, 'fonts'));
    rmdirSync(join(root, 'assets'));
    rmdirSync(root);
  }
});
