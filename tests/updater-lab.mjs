// Run manually, in a separate build directory. Never install on a company PC.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmdirSync,
  unlinkSync,
} from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { manifest } from '../scripts/manifest.mjs';

// Build the current source under its real version. The previous installer is historical.
const versions = [JSON.parse(readFileSync('package.json', 'utf8')).version];
const lab = resolve('release.local', 'LAB-' + Date.now());
const work = join(lab, '.build');
const root = 'https://localhost:8443/updates/';
const keyDir = mkdtempSync(join(tmpdir(), 'erp-lab-'));
const key = join(keyDir, 'temp.key');
const cli = resolve('node_modules/@tauri-apps/cli/tauri.js');
const env = {
  ...process.env,
  ERP_ISOLATED_BUILD: '1',
  VITE_API_URL: 'http://127.0.0.1:3000/api/v1',
  CARGO_ENCODED_RUSTFLAGS: '--remap-path-prefix=' + homedir() + '=user',
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '',
};
delete env.TAURI_SIGNING_PRIVATE_KEY;
const run = (args, cwd, hidden = false) => {
  const result = spawnSync(process.execPath, args, {
    cwd,
    env,
    windowsHide: true,
    stdio: hidden ? 'ignore' : 'inherit',
  });
  assert.equal(result.status, 0);
};
try {
  console.log(lab);
  mkdirSync(join(work, 'src-tauri'), { recursive: true });
  for (const path of [
    'src',
    'icons',
    'capabilities',
    'Cargo.toml',
    'Cargo.lock',
    'build.rs',
    'tauri.conf.json',
  ])
    cpSync(join('src-tauri', path), join(work, 'src-tauri', path), { recursive: true });
  copyFileSync('package.json', join(work, 'package.json'));
  run(['node_modules/vite/bin/vite.js', 'build', '--outDir', join(work, 'dist')]);
  run([cli, 'signer', 'generate', '--ci', '-w', key], process.cwd(), true);
  env.TAURI_SIGNING_PRIVATE_KEY = key;
  const pubkey = readFileSync(key + '.pub', 'utf8').trim();
  const hashes = {};
  for (const version of versions) {
    const config = {
      version,
      identifier: 'com.contractorerp.updaterlab',
      build: { beforeBuildCommand: null },
      bundle: { createUpdaterArtifacts: true },
      plugins: {
        updater: { pubkey, endpoints: [root + 'latest.json'], requireSignedVersion: true },
      },
    };
    run([cli, 'build', '--bundles', 'nsis', '--config', JSON.stringify(config)], work);
    const target = join(work, 'src-tauri/target/release');
    const file = join(target, 'bundle/nsis/Contractor ERP_' + version + '_x64-setup.exe');
    const bin = readFileSync(join(target, 'app.exe'));
    assert.ok(bin.includes(pubkey) && bin.includes(root + 'latest.json'));
    assert.ok(!bin.includes('contractor-erp.guerranicolas7.workers.dev'));
    const bytes = readFileSync(file);
    const sig = readFileSync(file + '.sig', 'utf8');
    const name = 'LAB-' + version + '.exe';
    const data = manifest(bytes, sig, pubkey, version, root + name);
    hashes[name] = createHash('sha256').update(bytes).digest('hex');
    writeFileSync(join(lab, name), bytes);
    writeFileSync(join(lab, name + '.sig'), sig);
    if (version === versions.at(-1)) writeFileSync(join(lab, 'latest.json'), JSON.stringify(data));
    bytes[Math.floor(bytes.length / 2)] ^= 1;
    assert.throws(() => manifest(bytes, sig, pubkey, version, root + name), /Firma inválida/);
  }
  writeFileSync(join(lab, 'sha256.json'), JSON.stringify(hashes, null, 2));
  writeFileSync(join(lab, 'lab.pub'), pubkey);
  copyFileSync('tests/serve-lab.mjs', join(lab, 'serve-lab.mjs'));
  console.log('Instalador de laboratorio verificado. Uso solo en VM.');
} finally {
  for (const f of [key, key + '.pub']) if (existsSync(f)) unlinkSync(f);
  rmdirSync(keyDir);
}
