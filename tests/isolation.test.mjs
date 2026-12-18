import test from 'node:test';
import assert from 'node:assert/strict';
import { assertPublicBytes, checkUpdate, linuxManifest } from '../scripts/isolation.mjs';

test('blocks private data even in a permitted asset type', () => {
  for (const marker of [
    '%PDF-1.7', 'JVBERi0xLjQ=', 'PGDMP', 'SQLite format 3',
    '-- PostgreSQL database dump', '-----BEGIN PRIVATE KEY-----',
    'B2_APPLICATION_KEY=synthetic', 'JWT_SECRET=synthetic', 'postgresql://external.invalid',
  ]) assert.throws(() => assertPublicBytes(Buffer.from(marker)), /privado/);
  assertPublicBytes(Buffer.from('export default "ERP"'));
});

test('app data deletion must be excluded from NSIS updates', () => {
  const script = [
    '${AndIf} $UpdateMode <> 1',
    'RmDir /r "$APPDATA\\${BUNDLEID}"',
    'RmDir /r "$LOCALAPPDATA\\${BUNDLEID}"',
    '${EndIf}',
  ].join('\n');
  checkUpdate(script);
  assert.throws(() => checkUpdate(script.replace('<>', '=')));
  assert.throws(() => checkUpdate(script + '\nRmDir /r "$DOCUMENTS"'));
});

test('selects exactly one immutable Linux AMD64 manifest', () => {
  const linux = { platform: { os: 'linux', architecture: 'amd64' }, digest: 'sha256:' + 'a'.repeat(64) };
  const other = { platform: { os: 'linux', architecture: 'arm64' } };
  assert.equal(linuxManifest({ manifests: [other, linux] }), linux);
  for (const manifests of [[other], [linux, linux], [{ ...linux, digest: 'latest' }]])
    assert.throws(() => linuxManifest({ manifests }));
});
