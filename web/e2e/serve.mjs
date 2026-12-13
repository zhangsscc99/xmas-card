/**
 * Minimal zero-dependency Node static file server for web/ (used for dev & Playwright E2E).
 * Supports both `/` and `/xmas/` mount prefixes, serves strict MIME types (`text/javascript`
 * for `.js`), and returns strict 404 for unknown paths (no SPA fallback).
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

function resolveFilePath(urlPathname) {
  let cleanPath = decodeURIComponent(urlPathname);
  if (cleanPath === '/xmas') {
    return { redirect: '/xmas/' };
  }
  if (cleanPath.startsWith('/xmas/')) {
    cleanPath = cleanPath.slice('/xmas'.length);
  }
  if (cleanPath === '/') {
    cleanPath = '/index.html';
  }

  // Only allow serving index.html and assets/* (never leak package.json / e2e / node_modules)
  const isAllowed = cleanPath === '/index.html' || cleanPath.startsWith('/assets/');
  if (!isAllowed) {
    return null;
  }

  const normalized = path.normalize(cleanPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.join(WEB_ROOT, normalized);
  if (!fullPath.startsWith(WEB_ROOT)) {
    return null;
  }
  return { fullPath };
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const resolved = resolveFilePath(url.pathname);

  if (!resolved) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }

  if (resolved.redirect) {
    res.writeHead(302, { Location: resolved.redirect + url.search });
    res.end();
    return;
  }

  fs.stat(resolved.fullPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }

    const ext = path.extname(resolved.fullPath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': stats.size,
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(resolved.fullPath).pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[xmas-card-web] static server listening at http://${HOST}:${PORT}/ (and /xmas/)`);
});
