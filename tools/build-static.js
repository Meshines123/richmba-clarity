// Build the free Cloudflare Pages version into dist/ (run by Cloudflare on every GitHub push, or by hand):
//   node tools/build-static.js
// It starts this website's own server for a moment on a temporary empty data folder, saves the finished
// pages (so the design stays exactly the same), copies the pictures, videos and styles, and writes the
// security headers. Sign-ups are handled by functions/api/register.js (Cloudflare Pages Functions).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');

const SITE = path.resolve(__dirname, '..');
const DIST = path.join(SITE, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(SITE, 'config.json'), 'utf8'));

// 1. settings for the sign-up function (no secrets in here: the form secret is a Cloudflare setting)
fs.writeFileSync(path.join(SITE, 'lib', 'site-config.mjs'),
  '// Made by tools/build-static.js from config.json. Do not edit by hand.\nexport default ' + JSON.stringify({
    whatsappCommunity: cfg.whatsappCommunity, eventStart: cfg.eventStart || '', durationMinutes: cfg.durationMinutes || 60,
    googleForm: { formResponse: (cfg.googleForm || {}).formResponse || '', fields: (cfg.googleForm || {}).fields || {} }
  }, null, 2) + ';\n');

const get = (port, p) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port, path: p, headers: { Host: 'localhost' } }, (res) => {
    let b = ''; res.setEncoding('utf8'); res.on('data', (c) => { b += c; }); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: b }));
  }).on('error', reject);
});
const freePort = () => new Promise((r) => { const s = http.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const copyDir = (from, to) => {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b);
  }
};
const sha = (code) => "'sha256-" + crypto.createHash('sha256').update(code, 'utf8').digest('base64') + "'";

(async () => {
  const port = await freePort();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-build-'));
  const child = spawn(process.execPath, [path.join(SITE, 'server.js'), '--data-dir=' + tmp], { env: Object.assign({}, process.env, { PORT: String(port), SITE_CACHE: '', TRUST_PROXY: '', RC_TEST_MODE: '' }), stdio: 'ignore' });
  try {
    for (let i = 0; i < 80; i++) { try { await get(port, '/healthz'); break; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
    const home = await get(port, '/'); const privacy = await get(port, '/privacy'); const missing = await get(port, '/this-page-does-not-exist');
    if (home.status !== 200 || privacy.status !== 200) throw new Error('could not render the pages');

    // 2. the page: no per-visit code (form code comes from /api/token), the phone fills the Friday date
    let html = home.body
      .replace(/ nonce="[^"]*"/g, '')
      .replace(/(<input type="hidden" name="t" value=")[^"]*(")/, '$1$2');
    if (!cfg.eventStart) html = html.replace('<body ', '<body data-auto="1" ');
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => sha(m[1]));
    let pageCsp = String(home.headers['content-security-policy'] || '').replace(/'nonce-[^']*'/g, inline.join(' '));
    if (!/script-src/.test(pageCsp)) throw new Error('no security policy on the page');

    fs.rmSync(DIST, { recursive: true, force: true });
    fs.mkdirSync(DIST, { recursive: true });
    fs.writeFileSync(path.join(DIST, 'index.html'), html);
    fs.writeFileSync(path.join(DIST, 'privacy.html'), privacy.body);
    fs.writeFileSync(path.join(DIST, '404.html'), missing.body);
    copyDir(path.join(SITE, 'assets'), path.join(DIST, 'assets'));
    for (const f of ['favicon.svg', 'og-image.jpg', 'robots.txt']) fs.copyFileSync(path.join(SITE, f), path.join(DIST, f));

    // 3. security headers (same as the server sends) + long caching for pictures, videos, styles
    const keep = ['x-content-type-options', 'referrer-policy', 'permissions-policy', 'x-frame-options', 'cross-origin-opener-policy', 'cross-origin-resource-policy'];
    const base = keep.filter((h) => home.headers[h]).map((h) => '  ' + h + ': ' + home.headers[h]);
    // one policy for every page (Cloudflare would send two if rules overlapped, and browsers then apply both)
    fs.writeFileSync(path.join(DIST, '_headers'), [
      '/*', ...base, '  Strict-Transport-Security: max-age=15552000', '  Content-Security-Policy: ' + pageCsp, '',
      '/assets/*', '  Cache-Control: public, max-age=31536000, immutable', ''
    ].join('\n'));
    fs.writeFileSync(path.join(DIST, '_redirects'), '/admin /privacy 302\n');
    const size = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
    console.log('Built dist/ (' + Math.round(size(DIST) / 1048576) + ' MB): index.html, privacy.html, 404.html, assets, _headers. Sign-ups: functions/api/register.js');
  } finally {
    child.kill();
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }
})().catch((e) => { console.error('Build failed: ' + e.message); process.exit(1); });
