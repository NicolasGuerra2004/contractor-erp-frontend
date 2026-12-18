import test from 'node:test';
import assert from 'node:assert/strict';
import { assertPublicBytes, checkUpdate } from '../scripts/isolation.mjs';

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
