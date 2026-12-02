// Local copy of the free Cloudflare Pages version, for checking before it goes live:
//   node tools/build-static.js        (makes dist/)
//   node tools/cloudflare-local.mjs 4370
// Serves dist/ like Cloudflare Pages (with _headers) and runs functions/api/*.js the way Cloudflare
// Pages Functions do. The KV store "SIGNUPS" is kept in memory. Sign-ups go to the REAL Google Form.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(SITE, 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

export function memoryKV() {
  const m = new Map();
  return {
    _map: m,
    async get(k, type) { const v = m.get(k); if (v === undefined) return null; return type === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { m.set(k, String(v)); },
    async delete(k) { m.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) { return { keys: [...m.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })) }; }
  };
}

function readHeaders() {
  const rules = []; let cur = null;
  try {
    for (const line of fs.readFileSync(path.join(DIST, '_headers'), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      if (!/^\s/.test(line)) { cur = { pattern: line.trim(), headers: [] }; rules.push(cur); } else if (cur) { const i = line.indexOf(':'); cur.headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); }
    }
  } catch (e) { /* no headers file */ }
  return rules;
}

export async function createServer(env) {
  const register = await import(pathToFileURL(path.join(SITE, 'functions/api/register.js')).href);
  const token = await import(pathToFileURL(path.join(SITE, 'functions/api/token.js')).href);
  const rules = readHeaders();
  const pending = new Set();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
    try {
      if (url.pathname === '/api/register' || url.pathname === '/api/token') {
        const chunks = []; for await (const c of req) chunks.push(c);
        const request = new Request(url.href, { method: req.method, headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'), body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
        const ctx = { request, env, waitUntil: (p) => { pending.add(p); p.finally(() => pending.delete(p)); } };
        let out;
        if (url.pathname === '/api/register' && req.method === 'POST') out = await register.onRequestPost(ctx);
        else if (url.pathname === '/api/token' && req.method === 'GET') out = await token.onRequestGet(ctx);
        else out = new Response('Method not allowed', { status: 405 });
        res.writeHead(out.status, Object.fromEntries(out.headers));
        return res.end(Buffer.from(await out.arrayBuffer()));
      }
      let p = decodeURIComponent(url.pathname);
      if (p === '/') p = '/index.html'; else if (!path.extname(p)) p += '.html';
      let file = path.normalize(path.join(DIST, p)); let status = 200;
      if (!file.startsWith(DIST + path.sep) || !fs.existsSync(file) || p.startsWith('/_')) { file = path.join(DIST, '404.html'); status = 404; }
      const headers = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' };
      for (const r of rules) if (r.pattern === '/*' || (r.pattern.endsWith('/*') && url.pathname.startsWith(r.pattern.slice(0, -1))) || r.pattern === url.pathname) r.headers.forEach(([k, v]) => { headers[k] = v; });
      res.writeHead(status, headers); res.end(fs.readFileSync(file));
    } catch (e) { res.writeHead(500); res.end('error: ' + e.message); }
  });
  server.settle = () => Promise.all([...pending]);
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2]) || 4370;
  const env = { FORM_SECRET: process.env.FORM_SECRET || 'local-check-secret-please-change', SIGNUPS: memoryKV() };
  (await createServer(env)).listen(port, () => console.log('Free (Cloudflare) version on http://localhost:' + port + '  — sign-ups go to the real Google Form'));
}
