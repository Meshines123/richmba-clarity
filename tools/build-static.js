// Build the free GitHub Pages version into docs/ (GitHub publishes that folder):
//   node tools/build-static.js
// It starts this website's own server for a moment on a temporary empty data folder, saves the finished
// pages (so the design stays exactly the same), copies the pictures, videos and styles, and adds:
//   - the Google Form settings, so the phone sends each sign-up straight to the company Google Form
//     (= a row in the Google Sheet) and then opens WhatsApp;
//   - a strict security policy in the page itself (GitHub Pages cannot send security headers);
//   - "data-auto", so the phone fills in the next Friday's date itself.
// Address: with a custom domain (config.json → githubPages.customDomain) the site lives at the root;
// otherwise at https://<user>.github.io/<repoName>/, so links get that folder in front.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');

const SITE = path.resolve(__dirname, '..');
const OUT = path.join(SITE, 'docs');
const cfg = JSON.parse(fs.readFileSync(path.join(SITE, 'config.json'), 'utf8'));
const gp = cfg.githubPages || {};
const domain = String(gp.customDomain || '').trim();
const BASE = domain ? '' : '/' + String(gp.repoName || 'richmba-clarity').replace(/^\/|\/$/g, '');
const form = cfg.googleForm || {};
const KEYS = ['id', 'registered', 'event', 'name', 'phone', 'company', 'field', 'teamSize', 'turnover', 'times', 'utm_source', 'utm_medium', 'utm_campaign', 'from_ad'];
if (!/^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/formResponse$/.test(form.formResponse || '') || !KEYS.every((k) => /^entry\.\d+$/.test((form.fields || {})[k] || ''))) {
  console.error('Build stopped: config.json → googleForm needs the formResponse link and all 14 entry ids.'); process.exit(1);
}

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
// Smaller files for phones (only in docs/; the source files stay readable). Careful, simple rules:
// nothing inside quotes is changed except in CSS, where only comments and spaces go.
const minCss = (s) => s
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .replace(/\s*([{};,>])\s*/g, '$1')
  .replace(/:\s+/g, ':')
  .replace(/;}/g, '}')
  .trim();
const minJs = (s) => {
  // whole-line comments and indentation only (no code is rewritten, so nothing can break)
  const out = []; let inBlock = false;
  for (let line of s.split(/\r?\n/)) {
    let t = line.trim();
    if (inBlock) { if (t.includes('*/')) { inBlock = false; t = t.slice(t.indexOf('*/') + 2).trim(); } else continue; }
    if (t.startsWith('/*')) { const e = t.indexOf('*/'); if (e < 0) { inBlock = true; continue; } t = t.slice(e + 2).trim(); }
    if (!t || t.startsWith('//')) continue;
    out.push(t);
  }
  return out.join('\n') + '\n';
};
const minHtml = (s) => s
  .replace(/<!--(?!\[)[\s\S]*?-->/g, '')
  .split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join('\n');
const sha = (code) => "'sha256-" + crypto.createHash('sha256').update(code, 'utf8').digest('base64') + "'";
// links inside the site get the GitHub folder in front (only when there is no custom domain)
const rebase = (html) => (BASE ? html
  .replace(/(["'\s,(])\/assets\//g, '$1' + BASE + '/assets/')
  .replace(/(href|src|content)="\/(favicon\.svg|og-image\.jpg|privacy)"/g, '$1="' + BASE + '/$2"')
  .replace(/href="\/(#[^"]*)?"/g, 'href="' + BASE + '/$1"')
  .replace(/href="\/(#register)"/g, 'href="' + BASE + '/$1"') : html);
const metaCsp = (html, extraConnect) => {
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => sha(m[1]));
  const csp = ["default-src 'self'", "script-src 'self' " + inline.join(' ') + ' https://connect.facebook.net', "style-src 'self'", "img-src 'self' data: https://www.facebook.com",
    "font-src 'self'", "media-src 'self'", "connect-src 'self' https://www.facebook.com https://connect.facebook.net" + (extraConnect || ''), "frame-src https://www.youtube-nocookie.com https://drive.google.com",
    "base-uri 'self'", "form-action 'self'", "object-src 'none'"].join('; ');
  return html.replace('<head>', '<head>\n<meta http-equiv="Content-Security-Policy" content="' + csp + '">\n<meta name="referrer" content="strict-origin-when-cross-origin">');
};

(async () => {
  const port = await freePort();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-build-'));
  const child = spawn(process.execPath, [path.join(SITE, 'server.js'), '--data-dir=' + tmp], { env: Object.assign({}, process.env, { PORT: String(port), SITE_CACHE: '', TRUST_PROXY: '', RC_TEST_MODE: '' }), stdio: 'ignore' });
  try {
    for (let i = 0; i < 80; i++) { try { await get(port, '/healthz'); break; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
    const home = await get(port, '/'); const privacy = await get(port, '/privacy'); const join = await get(port, '/join'); const missing = await get(port, '/this-page-does-not-exist');
    if (home.status !== 200 || privacy.status !== 200 || join.status !== 200) throw new Error('could not render the pages');

    let html = home.body
      .replace(/ nonce="[^"]*"/g, '')
      .replace(/\s*<input type="hidden" name="t" value="[^"]*">/, '')
      .replace('<form id="reg" method="post" action="/api/register" novalidate>', '<form id="reg" action="#" novalidate>');
    if (!/<form id="reg" action="#"/.test(html)) throw new Error('form tag not found');
    if (!cfg.eventStart) html = html.replace('<body ', '<body data-auto="1" ');
    const settings = { formResponse: form.formResponse, fields: form.fields, whatsapp: cfg.whatsappCommunity };
    html = html.replace(/(<script src="[^"]*site\.js[^"]*")/, '<script id="rc-cfg" type="application/json">' + JSON.stringify(settings).replace(/</g, '\\u003c') + '</script>\n$1');
    if (!/id="rc-cfg"/.test(html)) throw new Error('page script tag not found');
    html = metaCsp(minHtml(rebase(html)), ' https://docs.google.com');

    fs.rmSync(OUT, { recursive: true, force: true });
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, 'index.html'), html);
    fs.writeFileSync(path.join(OUT, 'privacy.html'), metaCsp(minHtml(rebase(privacy.body))));
    fs.writeFileSync(path.join(OUT, 'join.html'), metaCsp(minHtml(rebase(join.body)))); // /join: WhatsApp group page for the Meta instant form
    fs.writeFileSync(path.join(OUT, '404.html'), metaCsp(minHtml(rebase(missing.body))));
    copyDir(path.join(SITE, 'assets'), path.join(OUT, 'assets'));
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    for (const f of walk(path.join(OUT, 'assets'))) {
      if (f.endsWith('.css')) fs.writeFileSync(f, minCss(fs.readFileSync(f, 'utf8')));
      else if (f.endsWith('.js')) fs.writeFileSync(f, minJs(fs.readFileSync(f, 'utf8')));
    }
    // leave out files no page uses (admin styles/scripts, spare logo files, unused small photo copies)
    const used = ['index.html', 'privacy.html', 'join.html', '404.html', 'assets/css/site.css', 'assets/js/site.js'].map((p) => fs.readFileSync(path.join(OUT, p), 'utf8')).join('\n');
    let dropped = 0;
    for (const f of walk(path.join(OUT, 'assets'))) { if (!used.includes(path.basename(f))) { fs.rmSync(f); dropped++; } }
    if (dropped) console.log('Left out ' + dropped + ' unused files');
    for (const f of ['favicon.svg', 'og-image.jpg', 'robots.txt']) fs.copyFileSync(path.join(SITE, f), path.join(OUT, f));
    const qr = path.join(SITE, 'assets/img/wa-qr.svg');
    if (!fs.existsSync(qr) || !fs.readFileSync(qr, 'utf8').includes('<!-- ' + cfg.whatsappCommunity + ' -->')) console.warn('WARNING: the WhatsApp QR code is not for the current community link. Run: python tools/make-wa-qr.py, then build again.');
    fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
    if (domain) fs.writeFileSync(path.join(OUT, 'CNAME'), domain + '\n');
    const size = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
    console.log('Built docs/ (' + Math.round(size(OUT) / 1048576) + ' MB) for ' + (domain ? 'https://' + domain + '/' : 'https://<github-user>.github.io' + BASE + '/'));
  } finally {
    child.kill();
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }
})().catch((e) => { console.error('Build failed: ' + e.message); process.exit(1); });
