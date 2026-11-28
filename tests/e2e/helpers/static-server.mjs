/**
 * Built-in node:http static server over dist/ bound to 127.0.0.1:0.
 * Zero Set-Cookie headers, clean 404, directory index.html resolution, traversal guard.
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function resolveStaticPath(distRoot, rawUrlPath) {
  let cleanPath;
  try {
    cleanPath = decodeURIComponent(rawUrlPath.split('?')[0]);
  } catch {
    return null;
  }

  const normalized = path.posix.normalize(cleanPath);
  if (normalized.includes('..')) {
    return null;
  }

  const rel = normalized.replace(/^\/+/, '');
  const candidate = path.resolve(distRoot, rel);
  const distPrefix = distRoot.endsWith(path.sep) ? distRoot : `${distRoot}${path.sep}`;

  if (candidate !== distRoot && !candidate.startsWith(distPrefix)) {
    return null;
  }

  if (fs.existsSync(candidate)) {
    const stat = fs.statSync(candidate);
    if (stat.isFile()) return candidate;
    if (stat.isDirectory()) {
      const indexFile = path.join(candidate, 'index.html');
      if (fs.existsSync(indexFile) && fs.statSync(indexFile).isFile()) {
        return indexFile;
      }
    }
  }

  if (!path.extname(candidate)) {
    const htmlSibling = `${candidate}.html`;
    if (fs.existsSync(htmlSibling) && fs.statSync(htmlSibling).isFile()) {
      return htmlSibling;
    }
    const indexSibling = path.join(candidate, 'index.html');
    if (fs.existsSync(indexSibling) && fs.statSync(indexSibling).isFile()) {
      return indexSibling;
    }
  }

  return null;
}

export async function startStaticServer(distDir) {
  const distRoot = path.resolve(distDir);
  if (!fs.existsSync(distRoot) || !fs.statSync(distRoot).isDirectory()) {
    throw new Error(`dist/ directory does not exist at ${distRoot}`);
  }

  const server = http.createServer((req, res) => {
    const method = req.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    const filePath = resolveStaticPath(distRoot, req.url || '/');
    if (!filePath) {
      const notFoundHtml = path.join(distRoot, '404.html');
      if (fs.existsSync(notFoundHtml) && fs.statSync(notFoundHtml).isFile()) {
        const body = fs.readFileSync(notFoundHtml);
        res.writeHead(404, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': String(body.length),
          'Cache-Control': 'no-store',
        });
        if (method === 'HEAD') res.end();
        else res.end(body);
        return;
      }
      const msg = Buffer.from('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>404</title></head><body>404 Not Found</body></html>');
      res.writeHead(404, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': String(msg.length),
        'Cache-Control': 'no-store',
      });
      if (method === 'HEAD') res.end();
      else res.end(msg);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const data = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': String(data.length),
      'Cache-Control': 'no-store',
    });
    if (method === 'HEAD') res.end();
    else res.end(data);
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    server,
    port,
    baseUrl,
    async close() {
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
