import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Tauri wraps Minisign text in base64. Verify both the prehashed payload and
// the authenticated version before a manifest can be written.
export function manifest(bytes, signature, pubkey, version, download) {
  const url = new URL(download);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
    throw Error('Se requiere una URL HTTPS pública y estable');
  const decode = (s) => Buffer.from(s, 'base64').toString('utf8').trim().split(/\r?\n/);
  const key = Buffer.from(decode(pubkey)[1], 'base64');
  const [, raw, comment, global] = decode(signature);
  const sig = Buffer.from(raw, 'base64');
  if (
    key.length !== 42 ||
    sig.length !== 74 ||
    key.toString('ascii', 0, 2) !== 'Ed' ||
    sig.toString('ascii', 0, 2) !== 'ED' ||
    !key.subarray(2, 10).equals(sig.subarray(2, 10)) ||
    !comment.startsWith('trusted comment: ')
  )
    throw Error('Clave o firma inválida');
  const publicKey = createPublicKey({
    key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), key.subarray(10)]),
    type: 'spki',
    format: 'der',
  });
  const trusted = comment.slice('trusted comment: '.length);
  const digest = createHash('blake2b512').update(bytes).digest();
  const proof = Buffer.concat([sig.subarray(10), Buffer.from(trusted)]);
  if (
    !verify(null, digest, publicKey, sig.subarray(10)) ||
    !verify(null, proof, publicKey, Buffer.from(global, 'base64'))
  )
    throw Error('Firma inválida');
  if (trusted.split('\t').find((s) => s.startsWith('version:')) !== 'version:' + version)
    throw Error('Versión sin firmar o distinta');
  return {
    version,
    platforms: { 'windows-x86_64': { url: url.href, signature: signature.trim() } },
  };
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [file, key, url] = process.argv.slice(2);
  const { version } = JSON.parse(
    readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url)),
  );
  const result = manifest(
    readFileSync(file),
    readFileSync(file + '.sig', 'utf8'),
    readFileSync(key, 'utf8'),
    version,
    url,
  );
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}
