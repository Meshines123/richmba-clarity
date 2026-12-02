// Look at the GitHub Pages version on this PC before uploading:
//   node tools/build-static.js
//   node tools/preview-docs.js 4370      → http://localhost:4370/richmba-clarity/
// Serves docs/ the way GitHub Pages does (under /<repoName>/ unless a custom domain is set).
// Sign-ups go to the REAL Google Form, like the live site.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const SITE = path.resolve(__dirname, '..');
const DOCS = path.join(SITE, 'docs');
const cfg = JSON.parse(fs.readFileSync(path.join(SITE, 'config.json'), 'utf8'));
const gp = cfg.githubPages || {};
const BASE = gp.customDomain ? '' : '/' + (gp.repoName || 'richmba-clarity');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const port = Number(process.argv[2]) || 4370;

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/' && BASE) { res.writeHead(302, { Location: BASE + '/' }); return res.end(); }
  if (BASE && !p.startsWith(BASE + '/')) p = '/404.html'; else p = p.slice(BASE.length) || '/';
  if (p.endsWith('/')) p += 'index.html'; else if (!path.extname(p)) p += '.html';
  let file = path.normalize(path.join(DOCS, p)); let status = 200;
  if (!file.startsWith(DOCS + path.sep) || !fs.existsSync(file)) { file = path.join(DOCS, '404.html'); status = 404; }
  const data = fs.readFileSync(file); const type = TYPES[path.extname(file)] || 'application/octet-stream';
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && status === 200) { // videos (phones ask for parts)
    const start = range[1] ? Number(range[1]) : 0; const end = range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': 'bytes ' + start + '-' + end + '/' + data.length, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
    return res.end(data.subarray(start, end + 1));
  }
  res.writeHead(status, { 'Content-Type': type, 'Accept-Ranges': 'bytes' }); res.end(data);
}).listen(port, () => console.log('GitHub Pages preview: http://localhost:' + port + BASE + '/'));
