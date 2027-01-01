import http from 'node:http';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createNebiusReader, MODEL, PROVIDER, MAX_REQUEST_BYTES, ReadError, validateReadInput } from './src/nebius.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' };

function headers(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
}
function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}
function checkLocal(req, port, requireOrigin = false) {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!hosts.includes(req.headers.host) || (req.socket.remoteAddress !== '127.0.0.1' && req.socket.remoteAddress !== '::ffff:127.0.0.1')) {
    throw new ReadError(403, 'local-only', 'Use this app through its local loopback address.');
  }
  const origin = req.headers.origin;
  if ((requireOrigin && !origin) || (origin && !hosts.map(host => `http://${host}`).includes(origin))
    || (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site']))) {
    throw new ReadError(403, 'origin', 'A request from the local app origin is required.');
  }
}
function bodyJSON(req) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/iu.test(req.headers['content-type'] ?? '') || req.headers['content-encoding']) {
    throw new ReadError(415, 'content-type', 'Send uncompressed application/json.');
  }
  if (Number(req.headers['content-length']) > MAX_REQUEST_BYTES) throw new ReadError(413, 'request-too-large', 'Request exceeds the image size limit.');
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    req.on('data', chunk => {
      if (settled) return;
      size += chunk.length;
      if (size > MAX_REQUEST_BYTES) {
        settled = true;
        reject(new ReadError(413, 'request-too-large', 'Request exceeds the image size limit.'));
      } else chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try { resolveBody(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))); }
      catch { reject(new ReadError(400, 'json', 'Request must contain valid JSON.')); }
    });
    req.on('error', () => { if (!settled) { settled = true; reject(new ReadError(400, 'request', 'Request could not be read.')); } });
    req.on('aborted', () => { if (!settled) { settled = true; reject(new ReadError(400, 'request', 'Request was interrupted.')); } });
  });
}
function assetPath(rawURL) {
  if (typeof rawURL !== 'string' || !rawURL.startsWith('/') || rawURL.startsWith('//')) return null;
  const path = rawURL.split('?')[0];
  if (/[\\%\u0000-\u0020]/u.test(path) || path.split('/').some(part => part === '..' || part === '.')) return null;
  if (path === '/') return 'index.html';
  if (['/index.html', '/app.js', '/styles.css', '/designer.css', '/photos.html', '/photos.css', '/pin.html', '/pin.css', '/readings.html', '/readings.css'].includes(path)) return path.slice(1);
  if (/^\/src\/[A-Za-z0-9_-]+\.js$/u.test(path) && path.toLowerCase() !== '/src/nebius.js') return path.slice(1);
  if (/^\/public\/[A-Za-z0-9_/-]+\.[A-Za-z0-9]+$/u.test(path)
    && !path.split('/').some(part => part.startsWith('.')) && TYPES[path.split('.').pop()]) return path.slice(1);
  return null;
}
async function asset(root, relative) {
  const parts = relative.split('/');
  let current = root;
  for (const part of parts) {
    current = join(current, part);
    const info = await lstat(current);
    if (info.isSymbolicLink()) throw new Error('Not an asset.');
  }
  if (!(await lstat(current)).isFile()) throw new Error('Not an asset.');
  return readFile(current);
}

/** Injectable transport/root exist for tests; production always uses the fixed Nebius endpoint. */
export function createAppServer({ rootDir = ROOT, apiKey = process.env.NEBIUS_API_KEY, fetchImpl = globalThis.fetch, timeoutMs = 20_000 } = {}) {
  const reader = createNebiusReader({ apiKey, fetchImpl, timeoutMs });
  const rootPromise = realpath(rootDir);
  let busy = false;
  let calls = 0;
  const recent = [];
  const server = http.createServer(async (req, res) => {
    headers(res);
    try {
      const port = server.address()?.port;
      checkLocal(req, port, req.method === 'POST');
      if (req.url === '/api/status' && req.method === 'GET') return json(res, 200, { ready: reader.ready, model: MODEL, provider: PROVIDER });
      if (req.url === '/api/read' && req.method === 'POST') {
        const input = validateReadInput(await bodyJSON(req));
        if (!reader.ready) throw new ReadError(503, 'not-configured', 'Set NEBIUS_API_KEY on the local server to enable photo reading.');
        const now = Date.now();
        while (recent.length && recent[0] <= now - 60_000) recent.shift();
        if (busy) throw new ReadError(429, 'busy', 'A photo reading is already in progress.');
        if (recent.length >= 6 || calls >= 32) throw new ReadError(429, 'local-budget', 'Local reading limit reached: 6 per minute and 32 per server session.');
        busy = true;
        calls += 1;
        recent.push(now);
        const controller = new AbortController();
        res.on('close', () => { if (!res.writableFinished) controller.abort(); });
        try { return json(res, 200, await reader.read(input, { signal: controller.signal })); }
        finally { busy = false; }
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new ReadError(405, 'method', 'Method not allowed.');
      const relative = assetPath(req.url);
      if (!relative) throw new ReadError(404, 'not-found', 'Asset not found.');
      let bytes;
      try { bytes = await asset(await rootPromise, relative); }
      catch { throw new ReadError(404, 'not-found', 'Asset not found.'); }
      res.writeHead(200, { 'Content-Type': TYPES[relative.split('.').pop()], 'Content-Length': bytes.length });
      res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch (error) {
      if (res.destroyed || res.writableEnded) return;
      const known = error instanceof ReadError;
      // A caller can still be writing when we reject an oversized upload.
      // Discard a bounded in-flight body without buffering so the client sees
      // the 413 response instead of a reset. Never wait for an unbounded stream.
      if (known && error.status === 413 && !req.complete
          && Number(req.headers['content-length']) <= MAX_REQUEST_BYTES * 2) {
        await new Promise(resolve => {
          const timer = setTimeout(finish, 1500);
          function finish() { clearTimeout(timer); resolve(); }
          req.once('end', finish).once('error', finish).once('aborted', finish);
          req.resume();
        });
        if (res.destroyed || res.writableEnded) return;
      }
      res.setHeader('Connection', 'close');
      json(res, known ? error.status : 500, { error: { code: known ? error.code : 'internal', message: known ? error.message : 'Local request failed.' } });
    }
  });
  server.headersTimeout = 5_000;
  server.requestTimeout = 10_000;
  server.keepAliveTimeout = 5_000;
  server.maxRequestsPerSocket = 100;
  server.on('clientError', (_error, socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); });
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT === undefined ? 4451 : Number(process.env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('PORT must be an integer from 1 to 65535.');
    process.exitCode = 1;
  } else {
    const server = createAppServer();
    server.once('error', () => { console.error('Local server could not start. Check whether PORT is already in use.'); process.exitCode = 1; });
    server.listen(port, '127.0.0.1', () => console.info(`Arrow Witness: http://127.0.0.1:${port}`));
  }
}
