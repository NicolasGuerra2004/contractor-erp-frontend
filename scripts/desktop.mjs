import { checkUpdate, inspectInstaller } from './isolation.mjs';
import { manifest } from './manifest.mjs';
import { crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { loadEnv } from 'vite';

const release = process.argv.includes('--signed');
const base = JSON.parse(readFileSync('src-tauri/tauri.conf.json'));
const env = release ? process.env : loadEnv('production', process.cwd(), 'VITE_');
const api = new URL(env.VITE_API_URL || 'http://localhost:3000/api/v1');
const local = ['localhost', '127.0.0.1'].includes(api.hostname);
if ((!local && api.protocol !== 'https:') || api.username || api.password || api.search || api.hash)
  throw Error('URL de API inválida');
const csp = base.app.security.csp.replace(
  'http://localhost:3000 http://127.0.0.1:3000',
  api.origin,
);
const dist = 'dist-' + base.version;
const target = resolve('src-tauri/target/erp-' + base.version);
const config = { build: { frontendDist: '../' + dist }, app: { security: { csp } } };
if (release) {
  process.env.ERP_ISOLATED_BUILD = '1';
  if (!process.env.ERP_UPDATE_PACKAGE_URL?.startsWith('https://'))
    throw Error('Falta URL HTTPS del paquete firmado');
  const endpoint = new URL(process.env.ERP_UPDATE_URL);
  if (
    local ||
    endpoint.protocol !== 'https:' ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash
  )
    throw Error('Configura orígenes HTTPS públicos');
  const pubkey = readFileSync(process.env.ERP_UPDATE_PUBLIC_KEY, 'utf8').trim();
  if (
    !Buffer.from(pubkey, 'base64').toString().startsWith('untrusted comment: minisign public key')
  )
    throw Error('Se requiere clave pública Minisign');
  if (!process.env.TAURI_SIGNING_PRIVATE_KEY) throw Error('Falta la clave de firma');
  config.build = {
    ...config.build,
    devUrl: null,
    beforeDevCommand: null,
    beforeBuildCommand: 'npm run build && node scripts/release.mjs check-assets',
  };
  config.bundle = { createUpdaterArtifacts: true };
  config.plugins = { updater: { pubkey, endpoints: [endpoint.href], requireSignedVersion: true } };
}
const cli = spawnSync(
  process.execPath,
  [
    'node_modules/@tauri-apps/cli/tauri.js',
    'build',
    '--bundles',
    'nsis',
    '--config',
    JSON.stringify(config),
  ],
  {
    stdio: 'inherit',
    windowsHide: true,
    env: { ...process.env, CARGO_TARGET_DIR: target, ERP_BUILD_DIR: dist },
  },
);
if (cli.status !== 0) process.exit(cli.status ?? 1);
const root = join(target, 'release');
const bundle = join(root, 'bundle', 'nsis');
const file = join(bundle, base.productName + '_' + base.version + '_x64-setup.exe');
const bytes = readFileSync(file);
const nsis = bytes.indexOf('NullsoftInst');
assert.ok(nsis > 512 && bytes.subarray(0, 2).toString() === 'MZ');
assert.equal(bytes.readUInt32LE(nsis + 16), bytes.length - nsis + 8);
assert.equal(crc32(bytes.subarray(512, -4)), bytes.readUInt32LE(bytes.length - 4));
const instructions = readFileSync(join(root, 'nsis', 'x64', 'installer.nsi'), 'utf8');
assert.deepEqual(
  instructions
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^File\s/i.test(line)),
  ['File "${MAINBINARYSRCPATH}"'],
  'NSIS contiene archivos adicionales',
);
checkUpdate(instructions);
if (release) inspectInstaller(file, join(root, 'app.exe'));
for (const [key, value] of Object.entries({
  BUNDLEID: base.identifier,
  VERSION: base.version,
  INSTALLMODE: 'currentUser',
})) {
  assert.ok(instructions.includes('!define ' + key + ' "' + value + '"'));
}
console.log(
  'NSIS x64 verificado. Versión ' +
    base.version +
    ', identificador, instalación por usuario y CRC correctos.',
);
if (release) {
  if (bytes.length > 25 * 1024 * 1024) throw Error('El instalador supera los 25 MiB');
  const result = manifest(
    bytes,
    readFileSync(file + '.sig', 'utf8'),
    config.plugins.updater.pubkey,
    base.version,
    process.env.ERP_UPDATE_PACKAGE_URL,
  );
  writeFileSync(join(bundle, 'latest.json'), JSON.stringify(result, null, 2) + '\n');
  console.log('Firma y versión verificadas. Manifiesto local generado.');
}
