// Build and verify only. No cloud writes, installations or database connections.
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve, sep } from 'node:path';
import {
  copyFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmdirSync,
  lstatSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { get } from 'node:https';
import { buffer } from 'node:stream/consumers';
import assert from 'node:assert/strict';
import {
  assetsConfig,
  assertPublicBytes,
  inspectInstaller,
  inspectImageArchive,
} from './isolation.mjs';
import { verifyClientGate } from './verify-client.mjs';
import { manifest } from './manifest.mjs';

const api = 'https://contractor-erp-api-835510744986.us-east4.run.app/api/v1';
const web = 'https://contractor-erp.guerranicolas7.workers.dev';
function registry() {
  return createRequire(import.meta.url)(join(backendRoot, 'scripts/release-target.cjs'))().registry;
}
const backendRoot = resolve(process.env.ERP_API_DIR || '../contractor-erp-api');
const [action, ...args] = process.argv.slice(2);
const frontendOnly = args.includes('--frontend-only');
const argument = args.find((a) => a !== '--frontend-only');
const password = process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD;
delete process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD;
delete process.env.TAURI_SIGNING_PRIVATE_KEY;
const read = (file) => readFileSync(file, 'utf8');
const json = (file) => JSON.parse(read(file));
const releaseConfig = json(join(backendRoot, 'release.config.json'));
const previousVersion = releaseConfig.previousVersion;
const previousName = releaseConfig.previousInstaller.filename;
const previousHash = releaseConfig.previousInstaller.sha256;
const historical = [releaseConfig.legacyInstaller, releaseConfig.intermediateInstaller, ...(releaseConfig.additionalInstallers ?? [])];
const historicalNames = historical.map((item) => item.filename);
const isolated = ['preflight', 'frontend-only-compatible'].includes(action) && args.includes('--isolated');
const save = (file, data) =>
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
const { version, productName, identifier } = json('src-tauri/tauri.conf.json');
const dist = 'dist-' + version;
const target = resolve('src-tauri/target/erp-' + version, 'release');
const filename = 'contractor-erp-' + version + '-x64.exe';
const publicKey = join(homedir(), '.tauri/contractor-erp.key.pub');
const requiredOrigins = [web, 'https://tauri.localhost', 'http://tauri.localhost'];
const download = web + '/updates/' + filename;
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
function sourceSnapshot() {
  const result = {};
  for (const [name, root] of [
    ['api', backendRoot],
    ['frontend', resolve('.')],
  ]) {
    const listed = spawnSync(
      'git',
      ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
      { cwd: root, windowsHide: true },
    );
    assert.equal(listed.status, 0, 'No se pudo inventariar el código fuente');
    const paths = new Set(listed.stdout.toString().split('\0').filter(Boolean));
    for (const path of [...paths].sort()) {
      const file = resolve(root, path);
      assert.ok(file.startsWith(root + sep), 'Ruta fuente fuera del repositorio');
      const key = name + '/' + path.replaceAll('\\', '/');
      if (!existsSync(file)) {
        result[key] = 'DELETED';
        continue;
      }
      assert.ok(lstatSync(file).isFile(), 'El código fuente contiene una ruta no regular');
      result[key] = sha(readFileSync(file));
    }
  }
  return result;
}
const sourceDigest = (files) => sha(Buffer.from(JSON.stringify(files)));
async function hash(file) {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(file)) h.update(chunk);
  return h.digest('hex');
}
function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, { stdio: 'inherit', windowsHide: true, ...options });
  if (result.status !== 0) throw Error('Falló ' + basename(cmd) + '. No publicar.');
  return result.stdout?.toString().trim();
}
function files(root) {
  assert.ok(lstatSync(root).isDirectory(), 'Se esperaba un directorio sin enlaces');
  return readdirSync(root, { recursive: true })
    .filter((name) => {
      const path = join(root, name);
      assert.ok(!lstatSync(path).isSymbolicLink());
      return statSync(path).isFile();
    })
    .map((name) => name.replaceAll('\\', '/'))
    .sort();
}

function sign(rehearsal, out) {
  const bundle = join(target, 'bundle/nsis');
  const setup = join(bundle, productName + '_' + version + '_x64-setup.exe');
  const temp = rehearsal ? mkdtempSync(join(tmpdir(), 'erp-rehearsal-')) : null;
  const key = join(temp ?? join(homedir(), '.tauri'), 'contractor-erp.key');
  const previous = new Map();
  if (temp) {
    for (const file of [setup, setup + '.sig', join(bundle, 'latest.json')])
      previous.set(file, existsSync(file) ? readFileSync(file) : null);
  }
  try {
    if (temp) {
      run(
        process.execPath,
        ['node_modules/@tauri-apps/cli/tauri.js', 'signer', 'generate', '--ci', '-w', key],
        {
          stdio: 'ignore',
          env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' },
        },
      );
    } else if (!password) throw Error('Use Prepare-Release.ps1');
    run(process.execPath, ['scripts/desktop.mjs', '--signed'], {
      env: {
        ...process.env,
        CARGO_ENCODED_RUSTFLAGS: '--remap-path-prefix=' + homedir() + '=user',
        VITE_API_URL: api,
        VITE_WEB_URL: web,
        ERP_UPDATE_URL: web + '/updates/latest.json',
        ERP_UPDATE_PACKAGE_URL: download,
        ERP_UPDATE_PUBLIC_KEY: key + '.pub',
        TAURI_SIGNING_PRIVATE_KEY: key,
        TAURI_SIGNING_PRIVATE_KEY_PASSWORD: temp ? '' : password,
      },
    });
    const pub = read(key + '.pub').trim();
    const bytes = readFileSync(setup);
    const signature = read(setup + '.sig').trim();
    const candidate = manifest(bytes, signature, pub, version, download);
    assert.deepEqual(json(join(bundle, 'latest.json')), candidate);
    const altered = Buffer.from(bytes);
    altered[Math.floor(bytes.length / 2)] ^= 1;
    assert.throws(() => manifest(altered, signature, pub, version, download), /Firma inválida/);
    console.log('Firma válida. Se rechazó el instalador con un byte alterado.');
    const binary = readFileSync(join(target, 'app.exe'));
    for (const text of [pub, web + '/updates/latest.json', new URL(api).origin])
      assert.ok(binary.includes(text), 'Falta configuración de producción en app.exe');
    assert.ok(!binary.includes(homedir() + '\\.cargo'), 'Se detectó una ruta local de Cargo');
    const secret = read(key).trim();
    for (const data of [binary, bytes])
      for (const unsafe of [
        secret,
        'http://localhost:5173',
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        '.env.production.local',
      ])
        assert.ok(!data.includes(unsafe), 'Revisar contenido de escritorio');
    writeFileSync(join(out, 'site/updates', filename), bytes, { flag: 'wx' });
    writeFileSync(join(out, filename + '.sig'), signature + '\n', { flag: 'wx' });
    writeFileSync(join(out, 'updater.pub'), pub + '\n', { flag: 'wx' });
    save(join(out, 'latest.json'), candidate);
  } finally {
    if (temp) {
      for (const file of [key, key + '.pub']) if (existsSync(file)) unlinkSync(file);
      rmdirSync(temp);
      for (const [file, body] of previous) {
        if (body) writeFileSync(file, body);
        else if (existsSync(file)) unlinkSync(file);
      }
    }
  }
}

// The optional typeface and its license are the only fixed assets besides the icons.
const fontFiles = {
  'fonts/ibm-plex-serif/IBMPlexSerif-Bold.woff2':
    '3b9eb99793dd9fed419aaf1af03559ea28bac17b7cb6146e7f8fc3db813621fe',
  'fonts/ibm-plex-serif/IBMPlexSerif-Regular.woff2':
    '024ebce13cec984b46e350dd85fa7c01105c777e116bfe95f097ad7fa93f39f2',
  'fonts/ibm-plex-serif/IBMPlexSerif-SemiBold.woff2':
    '030d808e82f99ebe5c21d50745bd06e5ce16ad9e94b360f5adcc19362beb5344',
  'fonts/ibm-plex-serif/LICENSE.txt':
    '7e6b2818edbd8f6a01ae80641cc8f16a51080d08fb4e532be3a0b6f74adb07da',
};
function checkAssets(root, staged = false) {
  const approved = ['favicon.svg', 'icons.svg', ...Object.keys(fontFiles)].sort();
  assert.deepEqual(files('public'), approved);
  const list = files(root).filter((name) => !staged || !name.startsWith('updates/'));
  for (const required of ['_headers', 'index.html', ...approved])
    assert.ok(list.includes(required));
  let hasApi = false;
  for (const name of list) {
    if (Object.hasOwn(fontFiles, name)) {
      assert.equal(sha(readFileSync(join(root, name))), fontFiles[name], name);
    } else assert.match(
      name,
      /^(?:index\.html|_headers|(?:favicon|icons)\.svg|assets\/[\w.-]+-[\w-]{8}\.(?:m?js|css|woff2))$/,
    );
    const bytes = readFileSync(join(root, name));
    assertPublicBytes(bytes);
    assert.ok(
      !/(?:^|[./_-])(?:tests?|spec|fixtures?|backups?|dumps?|uploads?|logs?|credentials|secrets?|env|sqlite3?|db|screenshot|captura|informe|reporte)(?:[./_-]|$)/i.test(
        name,
      ),
    );
    assert.ok(!bytes.includes('SQLite format 3') && !bytes.includes('PGDMP'));
    assert.ok(bytes.length <= 25 * 1024 * 1024);
    assert.ok(
      !/(?:https?:\/\/(?:localhost|127\.0\.0\.1):(?:3000|5173)|BEGIN [A-Z ]*PRIVATE KEY|B2_APPLICATION_KEY|DB_PASSWORD|TAURI_SIGNING_PRIVATE_KEY|\.env\.production\.local|%PDF-\d\.\d\r?\n)/i.test(
        bytes.toString('latin1'),
      ),
      'Revisar activos web',
    );
    if (name.endsWith('.js') && bytes.includes(api)) hasApi = true;
  }
  assert.ok(hasApi && read(join(root, '_headers')).includes(new URL(api).origin));
  return list;
}

async function checkPrevious(previous) {
  assert.ok(previous, 'Indique la carpeta site/updates de la versión anterior publicada.');
  const prior = resolve(previous, '../..');
  const old = json(join(prior, 'release.json'));
  assert.equal(old.version, previousVersion);
  assert.equal(old.rehearsal, false);
  assert.equal(
    await hash(join(prior, 'sha256.json')),
    releaseConfig.previousPackage,
    'Unknown previous package',
  );
  assert.equal(old.frontendOnly, false);
  assert.equal(old.id, releaseConfig.previousApiImage.index);
  assert.equal(old.manifestDigest, releaseConfig.previousApiImage.linuxAmd64);
  const sums = json(join(prior, 'sha256.json'));
  for (const file of [
    'api.tar',
    'release.json',
    'updater.pub',
    'latest.json',
    previousName + '.sig',
    'site/updates/' + previousName,
  ])
    assert.equal(await hash(join(prior, file)), sums[file], file);
  assert.ok(existsSync(join(prior, 'source.json')));
  {
    assert.equal(await hash(join(prior, 'source.json')), sums['source.json'], 'source.json');
    const sources = json(join(prior, 'source.json'));
    assert.equal(sources.sha256, sourceDigest(sources.files));
    assert.equal(old.sourceHash, sources.sha256);
    const original = Object.keys(sources.files).filter((k) =>
      k.startsWith('api/src/database/migrations/'),
    );
    assert.equal(original.length, 11);
    for (const key of original)
      assert.equal(await hash(join(backendRoot, key.slice(4))), sources.files[key], key);
  }
  assert.equal(await hash(join(previous, previousName)), previousHash);
  const pub = read(isolated ? join(prior, 'updater.pub') : publicKey).trim();
  assert.ok(
    read(join(prior, 'updater.pub')).trim() === pub,
    'Clave pública distinta de la publicada.',
  );
  const installed = inspectInstaller(join(previous, previousName));
  for (const text of [pub, web + '/updates/latest.json', new URL(api).origin])
    assert.ok(
      installed.includes(text),
      'El cliente distribuido no contiene la configuración esperada',
    );
  const signature = read(join(prior, previousName + '.sig'));
  const signed = manifest(
    readFileSync(join(previous, previousName)),
    signature,
    pub,
    previousVersion,
    web + '/updates/' + previousName,
  );
  assert.deepEqual(json(join(prior, 'latest.json')), signed);
  const active = existsSync(join(previous, 'latest.json'));
  assert.ok(active, 'Se requiere el manifiesto anterior activo');
  const updateFiles = files(previous);
  assert.ok(
    [...historicalNames, previousName, 'latest.json'].every((name) => updateFiles.includes(name)),
  );
  assert.ok(
    updateFiles.every(
      (name) => name === 'latest.json' || /^contractor-erp-\d+\.\d+\.\d+-x64\.exe$/.test(name),
    ),
  );
  for (const item of historical)
    assert.equal(await hash(join(previous, item.filename)), item.sha256);
  if (active) assert.deepEqual(json(join(previous, 'latest.json')), signed);
  console.log(
    previousVersion +
      ' verificada mediante SHA-256, firma permanente y URL del instalador. Manifiesto en site:',
    active,
  );
}

async function frontendOnlyCompatible(previous) {
  await checkPrevious(previous);
  const prior = resolve(previous, '../..');
  const sourcePath = join(prior, 'source.json');
  if (!existsSync(sourcePath)) return false;
  const previousFiles = json(sourcePath).files;
  const currentFiles = sourceSnapshot();
  const sameAt = (key) => previousFiles[key] === currentFiles[key];
  const stable = (key) =>
    key.startsWith('api/') && key !== 'api/release.config.json'
      ? true
      : /^(?:frontend\/(?:api|types|context|src|utils)\/)/.test(key);
  for (const key of new Set([...Object.keys(previousFiles), ...Object.keys(currentFiles)])) {
    if (stable(key) && !sameAt(key)) return false;
  }
  const changed = new Set([...Object.keys(previousFiles), ...Object.keys(currentFiles)]);
  for (const key of changed) {
    if (sameAt(key)) continue;
    if (
      /^(?:frontend\/(?:components|pages|tests)\/|frontend\/package(?:-lock)?\.json$|frontend\/src-tauri\/(?:tauri\.conf\.json|Cargo\.(?:toml|lock))$|api\/release\.config\.json$)/.test(
        key,
      )
    )
      continue;
    return false;
  }
  return true;
}

function stageSite(out, previous, root = dist) {
  const site = join(out, 'site');
  const updates = join(site, 'updates');
  const list = checkAssets(root);
  mkdirSync(join(site, 'assets'), { recursive: true });
  mkdirSync(join(site, 'fonts/ibm-plex-serif'), { recursive: true });
  for (const name of list) copyFileSync(join(root, name), join(site, name));
  for (const name of historicalNames) copyFileSync(join(previous, name), join(updates, name));
  copyFileSync(join(previous, previousName), join(updates, previousName));
  assert.equal(sha(readFileSync(join(updates, previousName))), previousHash);
  // Preserve the public state. A private manifest in the previous release is never staged.
  const old = join(previous, 'latest.json');
  if (existsSync(old)) {
    copyFileSync(old, join(out, 'previous.json'));
    copyFileSync(old, join(updates, 'latest.json'));
  }
  save(join(out, 'wrangler.json'), assetsConfig);
  checkSite(out, existsSync(join(updates, filename)));
  return list.reduce((sum, name) => sum + statSync(join(root, name)).size, 0);
}

function checkSite(out, current) {
  assert.deepEqual(
    json(join(out, 'wrangler.json')),
    assetsConfig,
    'Configuración Cloudflare inesperada',
  );
  const site = join(out, 'site');
  const updates = join(site, 'updates');
  const installers = [...historicalNames, previousName, ...(current ? [filename] : [])];
  assert.deepEqual(files(updates), [...installers, 'latest.json'].sort());
  for (const item of historical)
    assert.equal(sha(readFileSync(join(updates, item.filename))), item.sha256);
  assert.equal(sha(readFileSync(join(updates, previousName))), previousHash);
  for (const name of installers) inspectInstaller(join(updates, name));
  assertPublicBytes(readFileSync(join(updates, 'latest.json')));
  checkAssets(site, true);
}

function versions() {
  assert.equal(identifier, 'com.contractorerp.desktop');
  assert.match(version, /^\d+\.\d+\.\d+$/);
  for (const file of [
    'package.json',
    'package-lock.json',
    ...(frontendOnly
      ? []
      : [join(backendRoot, 'package.json'), join(backendRoot, 'package-lock.json')]),
  ]) {
    const pkg = json(file);
    assert.equal(pkg.version, version);
    if (file.endsWith('package-lock.json')) assert.equal(pkg.packages[''].version, version);
  }
  assert.equal(version, releaseConfig.targetVersion);
  assert.match(read('src-tauri/Cargo.lock'), /^name = "app"\r?\nversion = "[^"]+"/m);
  assert.equal(
    read('src-tauri/Cargo.lock').match(/^name = "app"\r?\nversion = "([^"]+)"/m)[1],
    version,
  );
  assert.ok(read('src-tauri/Cargo.toml').includes('version = "' + version + '"'));
  assert.notEqual(version, previousVersion);
  const tauri = json('src-tauri/tauri.conf.json');
  assert.ok(!tauri.bundle.resources && !tauri.bundle.externalBin);
  assert.ok(!tauri.bundle.windows?.nsis?.installerHooks && !tauri.bundle.windows?.nsis?.template);
  assert.ok(
    !existsSync('src-tauri/tauri.windows.conf.json'),
    'Revisar la configuración adicional de Windows',
  );
  assert.equal(tauri.plugins.updater.requireSignedVersion, true);
}

// Runs inside the runtime image without network, a DB connection or an application process.
function checkRuntime(expected, modules) {
  const fs = require('node:fs');
  const assert = require('node:assert/strict');
  const crypto = require('node:crypto');
  assert.deepEqual(fs.readdirSync('.').sort(), [
    'dist',
    'node_modules',
    'package-lock.json',
    'package.json',
    'static',
  ]);
  for (const [name, digest] of Object.entries(expected)) {
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(name)).digest('hex'), digest);
  }
  const code = fs.readdirSync('dist', { recursive: true }).filter((n) => {
    const item = fs.lstatSync('dist/' + n);
    assert.ok(item.isFile() || item.isDirectory());
    return item.isFile();
  });
  assert.deepEqual(code.sort(), modules.sort());
  for (const name of code) {
    assert.match(name, /^[\w/-]+(?:\.[\w-]+)*\.js$/);
    const js = fs.readFileSync('dist/' + name, 'utf8');
    assert.ok(
      !/BEGIN [A-Z ]*PRIVATE KEY|postgres(?:ql)?:\/\/[^/\s:]+:[^/\s@]+@|SQLite format 3|PGDMP|PostgreSQL database dump|JVBERi0xL|%PDF-\d\.\d/i.test(
        js,
      ),
    );
    assert.ok(
      !/(?:^|[./_-])(?:tests?|spec|fixtures?|__tests__|secrets|backups?|capturas?|local|credentials|dumps?|uploads?|seeds?|logs?)(?:[./_-]|$)/i.test(
        name,
      ),
    );
  }
  const migrations = code.filter((n) => n.startsWith('database/migrations/'));
  const db = require('./dist/database/release-schema');
  db.checkReleaseFiles();
  assert.equal(db.sourceVersion, '0.2.4');
  assert.equal(db.targetVersion, '0.2.5');
  assert.equal(db.previous.length, 11);
  assert.deepEqual(db.pending, ['CommercialDecisions1798000000000', 'OperationRecovery1798100000000']);
  assert.equal(migrations.length, db.current.length);
  assert.ok(migrations.includes('database/migrations/1797360000000-PaymentPlans.js'));
  assert.ok(migrations.includes('database/migrations/1797350000000-FolioWorkflow.js'));
  for (const path of ['main.js', 'database/run-migrations.js', 'database/release-schema.js'])
    assert.ok(code.includes(path));
  for (const file of migrations) {
    const [stamp, ...name] = file.split('/').at(-1).slice(0, -3).split('-');
    assert.ok(db.current.includes(name.join('') + stamp));
  }
  assert.ok(
    fs
      .readdirSync('static', { recursive: true })
      .every((n) => fs.lstatSync('static/' + n).isDirectory()),
  );
  assert.ok(
    !fs
      .readdirSync('node_modules', { recursive: true })
      .some((n) =>
        /(?:^|\/)\.env(?:\.|$)|\.(?:db|sqlite3?|pdf|key|pem|pfx|dump|backup|sql|log|bak)$/i.test(n),
      ),
  );
  console.log('Contenido de API aprobado. Migraciones verificadas', migrations.length);
}

function verifyImage(image) {
  const [info] = JSON.parse(run('docker', ['image', 'inspect', image], { stdio: 'pipe' }));
  assert.equal(info.Config.User, 'node');
  assert.equal(info.Architecture, 'amd64');
  assert.ok(
    info.Config.Env.every((pair) => /^(PATH|NODE_VERSION|YARN_VERSION|NODE_ENV|PORT)=/.test(pair)),
  );
  assert.ok(info.Config.Env.includes('NODE_ENV=production'));
  const backend = backendRoot;
  const expected = Object.fromEntries(
    ['package.json', 'package-lock.json'].map((f) => [f, sha(readFileSync(join(backend, f)))]),
  );
  const modules = files(join(backend, 'src'))
    .filter((f) => f.endsWith('.ts') && !/(?:spec|\.test|\.d)\.ts$/.test(f))
    .map((f) => f.slice(0, -3) + '.js');
  // The coordinator runs migrations from the host. Require exactly the tested image code.
  const dbFiles = files(join(backend, 'dist/database')).map((p) => 'database/' + p);
  assert.deepEqual(dbFiles.sort(), modules.filter((p) => p.startsWith('database/')).sort());
  for (const name of dbFiles) {
    const path = 'dist/' + name;
    expected[path] = sha(readFileSync(join(backend, path)));
  }
  run('docker', [
    'run',
    '--pull=never',
    '--rm',
    '--read-only',
    '--network',
    'none',
    '--entrypoint',
    'node',
    image,
    '-e',
    '(' +
      checkRuntime.toString() +
      ')(' +
      JSON.stringify(expected) +
      ',' +
      JSON.stringify(modules) +
      ')',
  ]);
  return info;
}

async function preflight() {
  versions();
  if (frontendOnly) assert.ok(await frontendOnlyCompatible(argument), 'Compatibilidad no demostrada');
  else await checkPrevious(argument);
  const parent = resolve('qa.local', 'preparacion-' + version);
  mkdirSync(parent, { recursive: true });
  const out = mkdtempSync(join(parent, 'web-'));
  const root = join(out, 'dist');
  run(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], {
    env: {
      ...process.env,
      ERP_ISOLATED_BUILD: '1',
      VITE_API_URL: api,
      VITE_WEB_URL: web,
      ERP_BUILD_DIR: root,
    },
  });
  mkdirSync(join(out, 'site/updates'), { recursive: true });
  stageSite(out, argument, root);
  if (!frontendOnly) {
    const cached = 'contractor-erp-api-rehearsal:' + version + '-isolation';
    const offline = isolated && process.env.ERP_OFFLINE_RUNTIME === '1';
    const image = offline ? cached + '-offline' : cached;
    if (offline) {
      // Reuse the laboratory runtime only. verifyImage checks both dependency manifests.
      const [base] = JSON.parse(run('docker', ['image', 'inspect', cached], { stdio: 'pipe' }));
      assert.match(base.Id, /^sha256:[a-f0-9]{64}$/);
      const local = 'localhost/erp-lab:' + base.Id.slice(7);
      run('docker', ['image', 'tag', cached, local]);
      const compiled = join(backendRoot, 'dist');
      for (const name of files(compiled)) assert.match(name, /^[\w/.-]+\.js$/);
      run('docker', ['build', '--network=none', '--platform', 'linux/amd64', '-t', image, '-f', '-', compiled], {
        stdio: ['pipe', 'inherit', 'inherit'],
        input: 'FROM ' + local + '\nCOPY . /app/dist/\n',
      });
      console.log('Ensayo local con dependencias en caché y módulos recién compilados.');
    } else {
      run('docker', ['build', '--platform', 'linux/amd64', '-t', image, backendRoot]);
    }
    const info = verifyImage(image);
    const archive = join(out, 'api.tar');
    try {
      run('docker', ['image', 'save', '-o', archive, image]);
      inspectImageArchive(archive, info.Id);
    } finally {
      if (existsSync(archive)) unlinkSync(archive);
    }
  }
  console.log('Verificación local sin firma ni publicación.', out);
}

async function build(rehearsal) {
  versions();
  if (frontendOnly) assert.ok(await frontendOnlyCompatible(argument), 'Compatibilidad no demostrada');
  else await checkPrevious(argument);
  const sources = sourceSnapshot();
  const tag =
    version +
    '-' +
    new Date().toISOString().replace(/\D/g, '').slice(0, 14) +
    '-' +
    randomUUID().slice(0, 8);
  const out = resolve('release.local', (rehearsal ? 'ENSAYO-' : '') + tag);
  const image =
    (rehearsal ? 'contractor-erp-api-rehearsal' : frontendOnly ? '' : registry()) + ':' + tag;
  mkdirSync(join(out, 'site/updates'), { recursive: true });
  console.log(out);
  sign(rehearsal, out);
  const webBytes = stageSite(out, argument);
  let apiBuild = {};
  if (!frontendOnly) {
    run('docker', ['build', '--platform', 'linux/amd64', '-t', image, backendRoot]);
    const info = verifyImage(image);
    run('docker', ['image', 'save', '-o', join(out, 'api.tar'), image]);
    const manifestDigest = inspectImageArchive(join(out, 'api.tar'), info.Id);
    if (!rehearsal)
      assert.ok(manifestDigest, 'Se requiere una imagen con manifiesto OCI verificable.');
    apiBuild = { image, id: info.Id, manifestDigest, imageBytes: info.Size };
  }
  const report = {
    rehearsal,
    version,
    frontendOnly,
    sourceHash: sourceDigest(sources),
    ...apiBuild,
    webBytes,
    installerBytes: statSync(join(out, 'site/updates', filename)).size,
  };
  assert.deepEqual(sourceSnapshot(), sources, 'El código cambió durante la preparación');
  save(join(out, 'source.json'), { files: sources, sha256: sourceDigest(sources) });
  save(join(out, 'release.json'), report);
  const sums = {};
  for (const file of files(out)) sums[file] = await hash(join(out, file));
  save(join(out, 'sha256.json'), sums);
  console.log(report);
  console.log(rehearsal ? 'ENSAYO. No distribuir ni publicar.' : 'Listo para revisión privada.');
}

async function validate(out, phase) {
  assert.ok(lstatSync(out).isDirectory());
  const sums = json(join(out, 'sha256.json'));
  assert.ok(
    Object.keys(sums).every((p) => !p.includes('..') && /^[\w./-]+$/.test(p)),
    'Ruta de paquete inválida',
  );
  assert.ok(
    !readdirSync(out).some((name) => /^\.(?:env|dev\.vars)(?:\.|$)/i.test(name)),
    'Configuración privada junto a Wrangler',
  );
  const sources = json(join(out, 'source.json'));
  assert.equal(sources.sha256, sourceDigest(sources.files));
  assert.deepEqual(
    sources.files,
    sourceSnapshot(),
    'El código fuente ya no coincide con el paquete preparado',
  );
  assert.equal(json(join(out, 'release.json')).sourceHash, sources.sha256);
  const staged = phase === 'staged' || phase === 'live';
  for (const [name, expected] of Object.entries(sums)) {
    if (name === 'site/updates/latest.json' && staged) continue;
    assert.equal(await hash(join(out, name)), expected, name);
  }
  const site = join(out, 'site');
  const listed = Object.keys(sums)
    .filter((p) => p.startsWith('site/'))
    .map((p) => p.slice(5));
  if (phase === 'live' && !listed.includes('updates/latest.json'))
    listed.push('updates/latest.json');
  assert.deepEqual(files(site), listed.sort(), 'Activos adicionales o ausentes');
  const meta = json(join(out, 'release.json'));
  assert.equal(meta.version, version);
  assert.equal(await hash(join(site, 'updates', previousName)), previousHash);
  assert.equal(sums['site/updates/' + previousName], previousHash);
  checkSite(out, true);
  if (!staged && !existsSync(join(site, 'updates/latest.json')))
    throw Error('Falta el manifiesto publicado anterior');
  if (!staged && existsSync(join(site, 'updates/latest.json'))) {
    const previous = json(join(site, 'updates/latest.json'));
    assert.equal(previous.version, previousVersion);
    assert.deepEqual(
      previous,
      manifest(
        readFileSync(join(site, 'updates', previousName)),
        previous.platforms['windows-x86_64'].signature,
        read(publicKey),
        previousVersion,
        web + '/updates/' + previousName,
      ),
    );
  }
  const body = readFileSync(join(site, 'updates', filename));
  const data = manifest(
    body,
    read(join(out, filename + '.sig')),
    read(join(out, 'updater.pub')),
    version,
    download,
  );
  assert.deepEqual(json(join(out, 'latest.json')), data);
  if (!meta.frontendOnly) {
    const id = run('docker', ['image', 'inspect', meta.image, '--format', '{{.Id}}'], {
      stdio: 'pipe',
    });
    assert.equal(meta.id, id);
    const digest = inspectImageArchive(join(out, 'api.tar'), id);
    if (!meta.rehearsal) {
      assert.ok(digest, 'No se comprobó el manifiesto de la API');
      assert.equal(meta.manifestDigest, digest, 'El manifiesto no corresponde a esta imagen');
    }
    if (phase === 'ready' || phase === 'staged') verifyImage(meta.image);
  } else assert.ok(!meta.image && !sums['api.tar']);
  if (phase === 'check' && meta.rehearsal) {
    console.log('Integridad del ensayo correcta. No publicar.');
    return;
  }
  assert.ok(
    !meta.rehearsal &&
      (meta.frontendOnly || meta.image.startsWith(registry() + ':' + version + '-')),
    'No publicar ensayos',
  );
  assert.equal(
    read(join(out, 'updater.pub')).trim(),
    read(join(homedir(), '.tauri/contractor-erp.key.pub')).trim(),
  );
  if (phase === 'check' || phase === 'ready') {
    if (!meta.frontendOnly && phase === 'check') verifyImage(meta.image);
    console.log('Paquete ' + version + ' comprobado. El manifiesto nuevo sigue privado.');
    return;
  }
  if (staged) assert.equal(await hash(join(site, 'updates/latest.json')), sums['latest.json']);
  if (phase === 'staged') return;
  const request = (url, options = {}) =>
    fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000), ...options });
  await verifyApi();

  for (const route of ['/', '/folios', '/gastos']) {
    // fetch replaces Sec-Fetch-Mode with cors. SPA routing requires a navigation.
    const res = await new Promise((resolveResponse, reject) => {
      get(
        web + route,
        {
          headers: { Accept: 'text/html', 'Sec-Fetch-Mode': 'navigate' },
          signal: AbortSignal.timeout(30000),
        },
        resolveResponse,
      ).on('error', reject);
    });
    assert.equal(res.statusCode, 200);
    assert.ok(res.headers['content-security-policy']?.includes(new URL(api).origin), 'Revisar CSP');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(sha(await buffer(res)), sums['site/index.html'], 'SPA');
  }
  for (const name of listed.filter(
    (n) =>
      n.startsWith('updates/') || n.endsWith('.js') || n.endsWith('.mjs') || n.endsWith('.css'),
  )) {
    if (name === 'updates/latest.json' && phase !== 'live') {
      const old = await request(web + '/' + name);
      assert.equal(old.status, 200);
      assert.deepEqual(await old.json(), json(join(out, 'previous.json')));
      continue;
    }
    const res = await request(web + '/' + name);
    assert.equal(res.status, 200, name);
    if (name === 'updates/latest.json') {
      assert.match(res.headers.get('content-type') || '', /application\/json/i);
      assert.match(res.headers.get('cache-control') || '', /no-store/i);
      assert.deepEqual(await res.json(), data);
    } else assert.equal(sha(Buffer.from(await res.arrayBuffer())), sums['site/' + name], name);
  }
  if (phase === 'live') {
    console.log('Descarga manual verificada', download);
    console.log(
      'SHA-256 para comunicar por un canal independiente',
      sums['site/updates/' + filename],
    );
  }
  if (phase === 'enable-manifest') {
    copyFileSync(join(out, 'latest.json'), join(site, 'updates/latest.json'));
    console.log('Manifiesto habilitado solo en la carpeta local. Falta la segunda publicación.');
  }
}

async function verifyApi() {
  await verifyClientGate(api, requiredOrigins, version, releaseConfig.minimumClientVersion);
}

if (action === 'origins') console.log(JSON.stringify(requiredOrigins));
else if (action === 'source') console.log(sourceDigest(sourceSnapshot()));
else if (action === 'frontend-only-compatible')
  console.log((await frontendOnlyCompatible(argument)) ? 'true' : 'false');
else if (action === 'api') await verifyApi();
else if (action === 'previous') await checkPrevious(argument);
else if (action === 'check-assets') checkAssets(argument ?? dist);
else if (action === 'preflight') await preflight();
else if (['check', 'ready', 'staged', 'published', 'enable-manifest', 'live'].includes(action))
  await validate(resolve(argument), action);
else if (action === 'prepare' || action === 'rehearsal') await build(action === 'rehearsal');
else throw Error('Acción desconocida');
