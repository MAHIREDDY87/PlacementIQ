import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const DIST = fileURLToPath(new URL('../../frontend/dist', import.meta.url));

/** What the pages may load. Reading scanned marksheets needs WebAssembly and a worker made from a blob. Company logos come from other sites. */
export const sitePolicy = {
  contentSecurityPolicy: {
    directives: {
      scriptSrc: ["'self'", "'wasm-unsafe-eval'", 'blob:'], workerSrc: ["'self'", 'blob:'], connectSrc: ["'self'", 'blob:', 'data:'], imgSrc: ["'self'", 'data:', 'blob:', 'https:'], fontSrc: ["'self'", 'data:'],
    },
  },
};

/** Sends the built frontend, so one service can host everything at one address. */
export function serveSite(app) {
  app.use(express.static(DIST, {
    index: false,
    // Built files have a hash in their name, so they never change.
    setHeaders: (res, file) => { if (path.basename(path.dirname(file)) === 'assets') res.set('Cache-Control', 'public, max-age=31536000, immutable'); },
  }));
  app.use((req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method) || req.path === '/api' || req.path.startsWith('/api/') || /\.[^/]*$/.test(req.path)) return next();
    return res.set('Cache-Control', 'no-cache').sendFile(path.join(DIST, 'index.html'));
  });
}
