import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';


// Read the saved layers too. A deleted file can still be present in an earlier layer.
export function inspectImageArchive(archive, imageId) {
  const tar = (args, input) => {
    const result = spawnSync('tar.exe', args, {
      input, windowsHide: true, maxBuffer: 256 * 1024 * 1024,
    });
    assert.ok(result.status === 0, 'No se pudieron inspeccionar las capas de Docker');
    return result.stdout;
  };
  const read = (file) => tar(['-xOf', archive, file]);
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.length, 1);
  const [{ Config, Layers }] = manifest;
  assert.ok(Layers.length > 0);
  const digest = (body) => 'sha256:' + createHash('sha256').update(body).digest('hex');
  const configId = digest(read(Config));
  // Docker Desktop uses the OCI index digest. Classic Docker uses the config digest.
  const blob = (id) => 'blobs/' + id.replace(':', '/');
  const verified = (id) => {
    assert.match(id, /^sha256:[0-9a-f]{64}$/);
    const data = read(blob(id));
    assert.equal(digest(data), id);
    return JSON.parse(data);
  };
  let manifestDigest;
  if (configId !== imageId) {
    const index = verified(imageId);
    const target = linuxManifest(index);
    manifestDigest = target?.digest ?? imageId;
    const image = target ? verified(target.digest) : index;
    assert.equal(image.config.digest, configId);
    assert.deepEqual(image.layers.map((layer) => blob(layer.digest)), Layers);
  }
  for (const layer of Layers) {
    const data = read(layer);
    if (layer.startsWith('blobs/sha256/')) assert.equal(blob(digest(data)), layer);
    const names = tar(['-tf', '-'], data).toString().split(/\r?\n/);
    for (const name of names) {
      if (!name || name.endsWith('/') || name === 'var/log/apk.log' || name === 'usr/local/lib/node_modules/npm/.npmrc') continue;
      assert.ok(
        !/(?:^|\/)(?:\.env(?:\.|$)|\.npmrc$|(?:uploads|backups|dumps|qa\.local|release\.local|credentials|secrets|\.git)\/)|\.(pdf|dump|sqlite3?|db|backup|log|sql|pfx|p12|key|bak)$|^app\/.*\.pem$/i.test(name),
        'Archivo privado o de prueba en una capa Docker',
      );
    }
  }
  console.log('Capas de Docker inspeccionadas', Layers.length);
  return manifestDigest;
}

export function linuxManifest(index) {
  if (!index.manifests) return undefined;
  const matches = index.manifests.filter((m) =>
    m.platform?.architecture === 'amd64' && m.platform.os === 'linux');
  assert.equal(matches.length, 1, 'Se requiere un único manifiesto Linux AMD64');
  assert.match(matches[0].digest, /^sha256:[a-f0-9]{64}$/);
  return matches[0];
}

export const assetsConfig = {
  name: 'contractor-erp',
  compatibility_date: '2026-01-01',
  workers_dev: true,
  assets: { directory: './site', not_found_handling: 'single-page-application' },
};

export function assertPublicBytes(bytes) {
  const text = bytes.toString('latin1');
  assert.ok(
    !/(?:%PDF-\d\.\d|JVBERi0xL|PGDMP|SQLite format 3|PostgreSQL database dump|-----BEGIN [A-Z ]*PRIVATE KEY|postgres(?:ql)?:\/\/|(?:DB_PASSWORD|JWT_SECRET|ADMIN_PASSWORD|B2_APPLICATION_KEY|TAURI_SIGNING_PRIVATE_KEY|TELEGRAM_BOT_TOKEN|CLOUDFLARE_API_TOKEN|AWS_SECRET_ACCESS_KEY)\s*["']?\s*[:=]|\.env\.production\.local)/i.test(text),
    'Contenido privado en el paquete. Publicación bloqueada.',
  );
}

export function inspectInstaller(file, compiled) {
  const tools = [
    process.env.ERP_7ZIP,
    join(process.env.ProgramFiles || 'C:\\Program Files', '7-Zip', '7z.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'NVIDIA Corporation/NVIDIA App/7z.exe'),
  ];
  const tool = tools.find((path) => path && existsSync(path)) || '7z.exe';
  const run = (args) => {
    const result = spawnSync(tool, args, { windowsHide: true, maxBuffer: 128 * 1024 * 1024 });
    assert.ok(result.status === 0, 'No se pudo inspeccionar NSIS. Configure ERP_7ZIP con la ruta de 7z.exe.');
    return result.stdout;
  };
  const list = run(['l', '-ba', '-slt', file]).toString().split(/\r?\n/)
    .filter((line) => line.startsWith('Path = ')).map((line) => line.slice(7).replaceAll('\\', '/'));
  const allowed = ['System.dll', 'modern-wizard.bmp', 'nsDialogs.dll', 'nsis_tauri_utils.dll', 'StartMenu.dll', 'NSISdl.dll'];
  assert.deepEqual(list.sort(), ['app.exe', ...allowed.map((s) => '$PLUGINSDIR/' + s)].sort(),
    'Contenido NSIS inesperado');
  const app = run(['e', '-so', file, 'app.exe']);
  assert.ok(app.subarray(0, 2).toString() === 'MZ');
  if (compiled) {
    // Tauri stamps the NSIS bundle type in the installer copy only.
    const expected = readFileSync(compiled);
    const marker = '__TAURI_BUNDLE_TYPE_VAR_UNK';
    const offset = expected.indexOf(marker);
    assert.ok(offset > 0 && expected.lastIndexOf(marker) === offset);
    expected.write('__TAURI_BUNDLE_TYPE_VAR_NSS', offset, 'ascii');
    assert.ok(app.equals(expected), 'El ejecutable empaquetado cambió');
  }
  assertPublicBytes(app);
  return app;
}

export function checkUpdate(instructions) {
  const deletion = instructions.match(/^\s*RmDir\s+\/r\s+.*$/gim) || [];
  assert.deepEqual(deletion.map((s) => s.trim()), [
    'RmDir /r "$APPDATA\\${BUNDLEID}"',
    'RmDir /r "$LOCALAPPDATA\\${BUNDLEID}"',
  ]);
  const guard = instructions.indexOf('${AndIf} $UpdateMode <> 1');
  const end = instructions.indexOf('${EndIf}', guard);
  assert.ok(guard >= 0 && deletion.every((line) => {
    const pos = instructions.indexOf(line);
    return pos > guard && pos < end;
  }), 'El actualizador podría eliminar datos locales');
}
