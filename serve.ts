// Tumbleworks — a development-only static server for game/ (Node 22,
// standard library only). `node serve.ts` serves the game on
// http://localhost:8080 so it can be played in a desktop browser with no
// build step. It only ever serves files from game/.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameRoot = resolve(fileURLToPath(new URL('./game', import.meta.url)));
const requestedPort = Number(process.argv[process.argv.indexOf('--port') + 1]);
const port = Number.isInteger(requestedPort) && requestedPort > 0 && requestedPort < 65536
  ? requestedPort
  : 8080;

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  let pathname = '/';
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400).end('bad request');
    return;
  }
  const file = resolve(join(gameRoot, normalize(pathname).replace(/^(\.\.[/\\])+/, '')));
  if (!file.startsWith(gameRoot + sep) && file !== gameRoot) {
    response.writeHead(403).end('forbidden');
    return;
  }
  const target = file === gameRoot ? join(gameRoot, 'index.html') : file;
  let stat;
  try {
    stat = statSync(target);
  } catch {
    response.writeHead(404).end('not found');
    return;
  }
  if (!stat.isFile()) {
    response.writeHead(404).end('not found');
    return;
  }
  response.writeHead(200, {
    'content-type': types[extname(target)] ?? 'application/octet-stream',
    'content-length': stat.size,
  });
  createReadStream(target).pipe(response);
}).listen(port, () => {
  console.log(`Tumbleworks at http://localhost:${port}/`);
});
