// Localhost only. TLS certificates belong to the disposable Windows VM.
import { createServer } from 'node:https';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const read = (name) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), name));
const candidate = JSON.parse(read('latest.json'));
const url = new URL(candidate.platforms['windows-x86_64'].url);
if (
  url.origin !== 'https://localhost:8443' ||
  !/^\/updates\/LAB-\d+\.\d+\.\d+\.exe$/.test(url.pathname)
)
  throw Error('Solo laboratorio');
const bytes = read(url.pathname.split('/').pop());
if (process.argv.includes('--alter')) bytes[Math.floor(bytes.length / 2)] ^= 1;
createServer({ key: read('localhost-key.pem'), cert: read('localhost.pem') }, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.url === '/updates/latest.json')
    return res
      .writeHead(200, { 'Content-Type': 'application/json' })
      .end(JSON.stringify(candidate));
  if (req.url === url.pathname)
    return res
      .writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': bytes.length,
      })
      .end(bytes);
  res.writeHead(404).end();
}).listen(8443, '127.0.0.1', () => console.log('Laboratorio HTTPS en 127.0.0.1:8443'));
