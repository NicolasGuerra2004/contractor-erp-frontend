import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { manifest } from '../scripts/manifest.mjs';

test('Tauri verifies signatures and rejects tampering, false versions and insecure transport', () => {
  const previous = process.env.ERP_TEST_PREVIOUS_UPDATES;
  if (previous) {
    const name = 'contractor-erp-0.2.2-x64.exe';
    return checkSignature(
      readFileSync(join(previous, name)),
      readFileSync(join(previous, '../..', name + '.sig'), 'utf8'),
      readFileSync(join(previous, '../../updater.pub'), 'utf8'),
      '0.2.2',
    );
  }
  const root = mkdtempSync(join(tmpdir(), 'erp-test-'));
  const key = join(root, 'test.key'),
    file = join(root, 'sample.txt');
  const { version } = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'));
  assert.equal(version, JSON.parse(readFileSync('package.json', 'utf8')).version);
  const run = (...args) => {
    const cli = spawnSync(
      process.execPath,
      ['node_modules/@tauri-apps/cli/tauri.js', 'signer', ...args],
      {
        stdio: 'ignore',
        windowsHide: true,
        timeout: 30000,
        env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' },
      },
    );
    assert.equal(cli.status, 0);
  };
  try {
    writeFileSync(file, 'test only');
    run('generate', '--ci', '-w', key);
    run('sign', '-f', key, '--app-version', version, file);
    const body = readFileSync(file),
      signature = readFileSync(file + '.sig', 'utf8'),
      pub = readFileSync(key + '.pub', 'utf8');
    checkSignature(body, signature, pub, version);
  } finally {
    for (const path of [key, key + '.pub', file, file + '.sig']) {
      try {
        unlinkSync(path);
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
    }
    rmdirSync(root);
  }
});

function checkSignature(body, signature, pub, version) {
  const url = 'https://example.invalid/test.exe';
  assert.ok(
    Buffer.from(pub, 'base64').toString().startsWith('untrusted comment: minisign public key'),
  );
  assert.equal(manifest(body, signature, pub, version, url).version, version);
  assert.throws(() => manifest(Buffer.from('other'), signature, pub, version, url));
  assert.throws(() => manifest(body, signature, pub, version + '-alterada', url));
  assert.throws(() => manifest(body, signature, pub, version, 'http://example.invalid/'));
  assert.throws(() => manifest(body, signature.slice(0, 60), pub, version, url));
}
