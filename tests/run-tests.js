// Rich MBA · Business Clarity — automatic test run (no packages needed).
//
//   node Website/richmba-clarity/tests/run-tests.js
//
// Safety: starts its OWN copy of the site on a free port with a brand-new temporary data folder,
// a test admin password and a fake Google Sheet. It never reads or writes the real data/ folder.
// Writes qa/results.json and qa/TEST_RESULTS.md. Exit code 1 if any test fails.
'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const vm = require('vm');
const { spawn } = require('child_process');

const SITE = path.resolve(__dirname, '..');
const OUT = path.join(SITE, 'qa');
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-test-'));
const ADMIN_KEY = 'test-' + crypto.randomBytes(9).toString('hex');
const FORM_KEY = crypto.createHash('sha256').update('rc-form:' + ADMIN_KEY).digest();
if (path.resolve(DATA).startsWith(path.join(SITE, 'data'))) { console.error('Refusing to run: test data folder is inside the real data folder.'); process.exit(2); }

const results = [];
let seq = 0;
function rec(area, name, ok, detail) {
  const id = 'T' + String(++seq).padStart(3, '0');
  results.push({ id, area, name, status: ok ? 'PASS' : 'FAIL', detail: String(detail == null ? '' : detail).slice(0, 300) });
  process.stdout.write((ok ? '  PASS ' : '  FAIL ') + id + ' ' + area + ' · ' + name + (ok ? '' : '  -> ' + detail) + '\n');
}
async function t(area, name, fn) {
  try { const r = await fn(); if (r === true || r === undefined) rec(area, name, true, ''); else rec(area, name, false, r); } catch (e) { rec(area, name, false, e && e.stack ? e.message : e); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((res) => { const s = http.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });

// ---- fake Google Form: each accepted answer becomes a row of the linked "sheet" ----
const FORM_KEYS = ['id', 'registered', 'event', 'name', 'phone', 'company', 'field', 'teamSize', 'turnover', 'times', 'utm_source', 'utm_medium', 'utm_campaign', 'from_ad'];
const sheet = { posts: 0, fail: false, signin: false, rows: [] };
const sheetServer = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    if (sheet.fail) { res.writeHead(500); return res.end('down'); }
    if (sheet.signin) { res.writeHead(302, { Location: 'https://accounts.google.com/' }); return res.end(); }
    if (req.url !== '/formResponse' || !/x-www-form-urlencoded/.test(req.headers['content-type'] || '')) { res.writeHead(400); return res.end('bad'); }
    sheet.posts++;
    const q = new URLSearchParams(b);
    sheet.rows.push([new Date().toISOString()].concat(FORM_KEYS.map((k, i) => q.get('entry.' + (1000 + i)))));
    res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<html>Your response has been recorded.</html>');
  });
});
// row layout like a form-linked sheet: [Timestamp, Registration ID, Registered, Event, Name, WhatsApp, Company, ...]
const sheetRows = () => sheet.rows;
const sheetRowOf = (company) => sheet.rows.find((r) => r[6] === company || r[6] === "'" + company);
const waitFor = async (fn, ms) => { const end = Date.now() + (ms || 6000); while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(100); } return fn(); };

let PORT, child, HOST;
function startSite(extraEnv) {
  return new Promise((resolve, reject) => {
    child = spawn(process.execPath, [path.join(SITE, 'server.js'), '--data-dir=' + DATA], {
      env: Object.assign({}, process.env, { PORT: String(PORT), ADMIN_KEY, TRUST_PROXY: '1', RC_TEST_MODE: '1', RC_FORM_URL: 'http://127.0.0.1:' + sheetServer.address().port + '/formResponse', SITE_CACHE: '' }, extraEnv || {}),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    child.stdout.on('data', () => {}); child.stderr.on('data', () => {});
    const t0 = Date.now();
    (function wait() {
      http.get({ host: '127.0.0.1', port: PORT, path: '/healthz' }, (r) => { r.resume(); resolve(); }).on('error', () => { if (Date.now() - t0 > 8000) reject(new Error('site did not start')); else setTimeout(wait, 120); });
    })();
  });
}
function stopSite() { return new Promise((r) => { if (!child) return r(); child.once('exit', () => r()); child.kill(); }); }

let ipN = 0;
const newIp = () => '10.9.' + Math.floor(++ipN / 250) + '.' + (ipN % 250 + 1);
function req(method, p, opts) {
  opts = opts || {};
  return new Promise((resolve, reject) => {
    const headers = Object.assign({ Host: HOST, 'X-Forwarded-For': opts.ip || '10.0.0.1' }, opts.headers || {});
    let body = opts.body;
    if (body && typeof body !== 'string' && !Buffer.isBuffer(body)) { body = JSON.stringify(body); headers['Content-Type'] = headers['Content-Type'] || 'application/json'; }
    if (body) headers['Content-Length'] = Buffer.byteLength(body);
    const r = http.request({ host: '127.0.0.1', port: PORT, method, path: p, headers }, (res) => {
      const chunks = []; res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        let buf = Buffer.concat(chunks);
        if (res.headers['content-encoding'] === 'gzip') buf = zlib.gunzipSync(buf);
        const text = buf.toString('utf8'); let j = null; try { j = JSON.parse(text); } catch (e) { /* not json */ }
        resolve({ status: res.statusCode, headers: res.headers, text, json: j, bytes: Buffer.concat(chunks).length });
      });
    });
    r.on('error', reject);
    if (body) r.write(body);
    r.end();
  });
}
const ORIGIN = () => ({ Origin: 'http://' + HOST });
function token(ageMs) { const ts = String(Date.now() - (ageMs == null ? 5000 : ageMs)); return ts + '.' + crypto.createHmac('sha256', FORM_KEY).update(ts).digest('base64url').slice(0, 24); }
let phoneN = 0;
const newPhone = () => '9' + String(800000000 + (++phoneN)).padStart(9, '0');
function person(extra) { return Object.assign({ name: 'Test Person', phone: newPhone(), company: 'QA Test Co', field: 'Manufacturing', teamSize: '11–50', turnover: '₹1–5 Cr', t: token() }, extra || {}); }
const post = (body, opts) => req('POST', '/api/register', Object.assign({ body, headers: Object.assign(ORIGIN(), (opts && opts.headers) || {}) }, opts || {}, { headers: Object.assign(ORIGIN(), (opts && opts.headers) || {}) }));
const dataRows = () => { try { return fs.readFileSync(path.join(DATA, 'registrations.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
let cookie = '';

(async function main() {
  await new Promise((r) => sheetServer.listen(0, '127.0.0.1', r));
  PORT = await freePort(); HOST = '127.0.0.1:' + PORT;
  console.log('Isolated test site on ' + HOST + ', temporary data: ' + DATA);
  await startSite();

  // ---------------- Page ----------------
  const page = await req('GET', '/', { headers: { 'Accept-Encoding': 'gzip' } });
  const html = page.text;
  await t('Page', 'Home page loads (200, HTML)', () => page.status === 200 && /text\/html/.test(page.headers['content-type']) || page.status);
  await t('Page', 'Compressed (gzip) for phones', () => page.headers['content-encoding'] === 'gzip' || 'no gzip');
  await t('Page', 'No template code left on the page ({{…}})', () => !/\{\{[A-Z_]+\}\}/.test(html) || html.match(/\{\{[A-Z_]+\}\}/)[0]);
  await t('Page', 'First line says 100% online · live Zoom session', () => /100% online<\/b> · Live Zoom session/.test(html) || 'missing');
  await t('Page', 'Old price ₹1,499 struck, new price ₹0', () => (/<s class="strike">₹1,499<\/s>/.test(html) && /<strong>₹0<\/strong>/.test(html)) || 'price markup missing');
  await t('Page', 'Event name "Business Clarity" in the main heading', () => /<h1[^>]*>[\s\S]*Business Clarity[\s\S]*<\/h1>/.test(html) || 'h1 missing');
  await t('Page', 'Friday and start time 7:00 PM IST shown (no end time)', () => /Friday, \d{1,2} \w{3}/.test(html) && /class="tk-time">[\s\S]{0,80}7:00 PM <small>IST/.test(html) && !/7 – 8 PM/.test(html) || 'date/time wrong');
  await t('Page', 'Hero video uses the Rich MBA film (light silent preview first, full film with sound on tap)', () => /<video id="hv"[^>]+src="\/assets\/media\/rich-mba-preview\.mp4" data-full="\/assets\/media\/rich-mba\.mp4"/.test(html) || 'video missing');
  await t('Page', '23 member logos, repeated once for the endless scroll', () => { const n = (html.match(/<li><img src="\/assets\/media\/logos\//g) || []).length; const h = (html.match(/<li aria-hidden="true"><img src="\/assets\/media\/logos\//g) || []).length; return (n === 23 && h === 23) || n + '/' + h; });
  await t('Page', 'Instagram section after the offer: @rich.mba, Follow link, stats, the 12 newest reels in pages of 6 with arrows, each opening the Instagram account', () => { const a = html.indexOf('id="of-h"'), b = html.indexOf('id="ig-h"'), c = html.indexOf('id="fq-h"'); const reels = (html.match(/class="igt" href="https:\/\/www\.instagram\.com\/rich\.mba\/" target="_blank"/g) || []).length; return (a > 0 && b > a && c > b && /@rich\.mba</.test(html) && /class="ig-follow" href="https:\/\/www\.instagram\.com\/rich\.mba\/"/.test(html) && reels === 12 && (html.match(/<div class="ig-page">/g) || []).length === 2 && /id="igNext"/.test(html) && /<b>47<\/b>Posts/.test(html)) || [a, b, c, reels].join(','); });
  await t('Page', 'All 12 member story videos, owner\'s pick (05) first', () => { const m = [...new Set((html.match(/stories\/story-(\d\d)\.mp4/g) || []).map((x) => x.slice(14, 16)))].join(','); return m === '05,06,09,10,03,08,01,04,07,11,12,13' || m; });
  await t('Page', 'WhatsApp community link is NOT on the page before sign-up', () => !/chat\.whatsapp\.com/.test(html) || 'link visible');
  await t('Page', 'Form: business field 14, team size 5, turnover 5 choices', () => { const f = html.match(/id="f-field"[\s\S]*?<\/select>/)[0], tm = html.match(/id="f-team"[\s\S]*?<\/select>/)[0], tv = html.match(/id="f-turnover"[\s\S]*?<\/select>/)[0]; const c = (s) => (s.match(/<option value="[^"]+"/g) || []).length; return (c(f) === 14 && c(tm) === 5 && c(tv) === 5) || c(f) + '/' + c(tm) + '/' + c(tv); });
  await t('Page', 'Turnover is a required dropdown in the form', () => /<label for="f-turnover">Annual turnover<\/label>\s*<select id="f-turnover" name="turnover" required/.test(html) || 'turnover not required');
  await t('Page', 'Video labelled "Our last live event" + note that this session is on Zoom', () => (/class="vtag">[\s\S]{0,80}Our last live event/.test(html) && /class="vnote[^"]*">[\s\S]{0,200}100% online on Zoom/.test(html)) || 'video labels');
  await t('Page', 'Member videos slide in two rows that loop seamlessly (copies hidden from screen readers and the keyboard)', () => { const rows = html.match(/<div class="vrow (left|right)">/g) || []; const copies = (html.match(/class="story"[^>]*aria-hidden="true" tabindex="-1"/g) || []).length; return (rows.length === 2 && copies === 12) || rows.length + ' rows, ' + copies + ' copies'; });
  await t('Page', 'One step: the form button is "Join the Community for Link"', () => /id="submit">[\s\S]{0,200}Join the Community for Link/.test(html) || 'button text');
  await t('Page', 'Hosts section removed', () => !/hosts-sec|Led by the/.test(html) || 'hosts still on page');
  await t('Page', 'Vision 2040 numbers are at the bottom (after the FAQ)', () => (/Vision <em>2040<\/em>/.test(html) && /<b>1,000\+<\/b><span>Companies<\/span>/.test(html) && /<b>10\+<\/b><span>Coaches<\/span>/.test(html) && /<b>₹1 Lakh Cr\+<\/b><span>Collective turnover<\/span>/.test(html) && html.indexOf('id="vi-h"') > html.indexOf('id="fq-h"')) || 'vision section');
  await t('Page', 'The top section no longer shows 1,000+ / 10+ / ₹1 Lakh Cr+ as today\'s numbers', () => { const hero = html.slice(html.indexOf('<section class="hero"'), html.indexOf('</section>', html.indexOf('<section class="hero"'))); return !/1,000\+|Lakh Cr/.test(hero) || 'numbers in hero'; });
  await t('Page', 'Hero video can play silently on phones (muted, loop, inline) + "Tap for sound"', () => (/<video id="hv"[^>]*\bmuted\b[^>]*\bloop\b[^>]*\bplaysinline\b/.test(html) && /id="hvsound"[^>]*>[\s\S]{0,120}Tap for sound/.test(html)) || 'video attributes');
  await t('Code', 'Every element the page script uses exists on the page', () => { const js = fs.readFileSync(path.join(SITE, 'assets/js/site.js'), 'utf8'); const ids = Array.from(new Set((js.match(/\$\('([\w-]+)'\)/g) || []).map((x) => x.slice(3, -2)))); const miss = ids.filter((id) => id !== 'rc-cfg' && html.indexOf('id="' + id + '"') < 0); /* rc-cfg exists only in the GitHub Pages build */ return !miss.length || 'missing: ' + miss.join(', '); });
  await t('Page', 'Team size shown as "1–10 people" style dropdown', () => /<option value="1–10">1–10 people<\/option>/.test(html) || 'missing');
  await t('Page', 'Every form box has a label', () => { const ids = ['f-name', 'f-phone', 'f-company', 'f-field', 'f-team', 'f-turnover']; const miss = ids.filter((i) => !new RegExp('<label for="' + i + '"').test(html)); return !miss.length || miss.join(','); });
  await t('Page', 'Phone box opens the number keypad (type=tel)', () => /id="f-phone" name="phone" type="tel" inputmode="tel"/.test(html) || 'missing');
  await t('Page', 'Signed form code is on the page', () => /name="t" value="\d{12,14}\.[\w-]{24}"/.test(html) || 'missing');
  await t('Page', 'Every image has width and height (no jumping)', () => { const bad = (html.match(/<img\b[^>]*>/g) || []).filter((i) => !/\bwidth="\d+"/.test(i) || !/\bheight="\d+"/.test(i)); return !bad.length || bad[0]; });
  await t('Page', 'Every picture has width, height and srcset (house rule)', () => { const bad = (html.match(/<img\b[^>]*>/g) || []).filter((i) => !/\swidth="\d+"/.test(i) || !/\sheight="\d+"/.test(i) || !/\ssrcset="[^"]+"/.test(i)); return bad.length === 0 || bad.slice(0, 3).join(' '); });
  await t('Page', 'Small phone copies of photos, story pictures and logos are offered and load', async () => {
    const urls = new Set(); (html.match(/srcset="[^"]+"/g) || []).forEach((a) => a.slice(8, -1).split(',').forEach((c) => urls.add(c.trim().split(/\s+/)[0])));
    const small = [...urls].filter((u) => /-sm\.webp$/.test(u));
    const bad = []; for (const u of urls) { const r = await req('GET', u); if (r.status !== 200) bad.push(u + ' ' + r.status); }
    return (small.length >= 1 + 12 + 23 && bad.length === 0) || ('small ' + small.length + ' ' + bad.join(', '));
  });
  await t('Page', 'Event photos the hero already downloads are reused (no second copy); the others get the small copy', () => { const ph = html.match(/<figure class="ph[^"]*"><img[^>]*>/g) || []; const hero = ph.filter((i) => /event-[123]\.webp/.test(i)); return (ph.length === 4 && hero.length === 3 && hero.every((i) => !/-sm\.webp/.test(i)) && ph.some((i) => /event-4-sm\.webp/.test(i))) || ph.join(' '); });
  await t('Page', 'Images below the top load lazily (only logo + first hero photo load at once)', () => { const imgs = html.match(/<img\b[^>]*>/g) || []; const eager = imgs.filter((i) => !/loading="lazy"/.test(i)); return (eager.length === 2 && eager.some((i) => /logo-en-white/.test(i)) && eager.some((i) => /fetchpriority="high"/.test(i))) || eager.join(' '); });
  await t('Page', 'Hero background uses the real event photos (light lines removed)', () => (/id="heroBg"/.test(html) && /event-2\.webp/.test(html) && !/hero-art|<canvas/.test(html)) || 'hero background missing');
  await t('Page', 'No inline style attributes (allows strict security policy)', () => !/\sstyle="/.test(html) || 'inline style found');
  await t('Page', 'Links that open a new tab use rel=noopener', () => { const bad = (html.match(/<a\b[^>]*target="_blank"[^>]*>/g) || []).filter((a) => !/rel="noopener"/.test(a)); return !bad.length || bad[0]; });
  await t('Page', 'Language, title, phone viewport and share tags set', () => /<html lang="en"/.test(html) && /<title>[^<]+<\/title>/.test(html) && /name="viewport"/.test(html) && /property="og:image"/.test(html) || 'missing');
  await t('Page', 'All local files the page uses exist', async () => {
    const refs = Array.from(new Set((html.match(/(?:src|href)="(\/[^"#?]+)/g) || []).map((x) => x.replace(/^(src|href)="/, '')))).filter((u) => u !== '/');
    const bad = [];
    for (const u of refs) { const r = await req('HEAD', u); if (r.status !== 200) bad.push(u + ' ' + r.status); }
    return !bad.length || bad.join(', ');
  });
  await t('Page', 'Page size is small (HTML under 25 KB compressed)', () => page.bytes < 25000 || page.bytes + ' bytes');

  // ---------------- Security headers ----------------
  const h = page.headers;
  await t('Security', 'Content-Security-Policy without unsafe-inline', () => (/default-src 'self'/.test(h['content-security-policy']) && !/unsafe-inline/.test(h['content-security-policy'])) || h['content-security-policy']);
  await t('Security', 'Inline script allowed only with this page\'s one-time nonce', () => { const n = (h['content-security-policy'].match(/'nonce-([^']+)'/) || [])[1]; return (n && html.indexOf('nonce="' + n + '"') > 0) || 'nonce mismatch'; });
  await t('Security', 'No framing by other sites (clickjacking)', () => (h['x-frame-options'] === 'DENY' && /frame-ancestors 'none'/.test(h['content-security-policy'])) || 'missing');
  await t('Security', 'No MIME sniffing, strict referrer, permissions locked', () => (h['x-content-type-options'] === 'nosniff' && /strict-origin/.test(h['referrer-policy']) && /camera=\(\)/.test(h['permissions-policy'])) || 'missing');
  await t('Security', 'Cross-Origin-Opener-Policy set', () => h['cross-origin-opener-policy'] === 'same-origin' || 'missing');
  await t('Security', 'No server/technology banner', () => (!h['x-powered-by'] && !h.server) || 'banner present');
  await t('Security', 'HSTS sent on HTTPS (behind proxy)', async () => { const r = await req('GET', '/healthz', { headers: { 'X-Forwarded-Proto': 'https' } }); return /max-age=\d+/.test(r.headers['strict-transport-security'] || '') || 'missing'; });
  await t('Security', 'HSTS not sent on plain HTTP', () => !h['strict-transport-security'] || 'sent on http');
  await t('Security', 'Page is never cached (fresh form code)', () => /no-store/.test(h['cache-control']) || h['cache-control']);
  await t('Security', 'No cross-site API access (no CORS headers)', async () => { const r = await req('GET', '/api/event', { headers: { Origin: 'https://evil.example' } }); return !r.headers['access-control-allow-origin'] || 'CORS open'; });

  // ---------------- Hidden files ----------------
  const blocked = ['/config.json', '/server.js', '/README.md', '/data/registrations.jsonl', '/data/admin-key.txt', '/_old/v1.2-white-navy/server.js', '/tests/run-tests.js', '/qa/results.json', '/.gitignore', '/index.html', '/assets/../server.js', '/assets/%2e%2e/config.json', '/assets/..%5cserver.js', '/assets/..\\server.js'];
  for (const b of blocked) await t('Security', 'Private file not served: ' + b, async () => { const r = await req('GET', b); return (r.status === 404 && !/"googleSheetSecret"|require\(|ADMIN_KEY/.test(r.text)) || r.status; });
  await t('Security', 'Broken web address handled (400, not a crash)', async () => { const r = await req('GET', '/assets/%E0%A4%A'); return r.status === 400 || r.status; });
  await t('Security', '404 page has the security policy too', async () => { const r = await req('GET', '/nope'); return (r.status === 404 && /default-src/.test(r.headers['content-security-policy'] || '')) || r.status; });

  // ---------------- Sign-up: happy path ----------------
  const p1 = person({ name: 'Arun Kumar', phone: '98765 43210', company: 'Arun Traders', field: 'Trading & Distribution', teamSize: '1–10', turnover: 'Under ₹1 Cr' });
  const r1 = await post(p1, { ip: newIp() });
  await t('Sign-up', 'Valid sign-up is saved (200 + WhatsApp link returned)', () => (r1.status === 200 && r1.json.ok && /chat\.whatsapp\.com/.test(r1.json.whatsapp)) || r1.status + ' ' + r1.text);
  await t('Sign-up', 'Reply gives only the first name back', () => (r1.json && r1.json.name === 'Arun') || JSON.stringify(r1.json));
  await t('Sign-up', 'Phone saved in one format (+91…)', () => { const r = dataRows().find((x) => x.company === 'Arun Traders'); return (r && r.phone === '+919876543210') || JSON.stringify(r); });
  await t('Sign-up', 'Saved row has event date (next Friday) and time stamp', async () => { const ev = (await req('GET', '/api/event')).json; const r = dataRows().find((x) => x.company === 'Arun Traders'); return (r.event === ev.key && !isNaN(Date.parse(r.createdAt))) || JSON.stringify(r); });
  await t('Sign-up', 'Backup log line written for every submission', () => fs.readFileSync(path.join(DATA, 'registrations-log.jsonl'), 'utf8').split('\n').filter(Boolean).length >= 1 || 'no log');
  await t('Sign-up', 'Turnover is required (empty → error)', async () => { const r = await post(person({ turnover: '' }), { ip: newIp() }); return (r.status === 400 && !!(r.json.errors && r.json.errors.turnover)) || r.status + ' ' + r.text; });
  await t('Sign-up', 'Same phone again = updated, not duplicated', async () => {
    const before = dataRows().length; const r = await post(Object.assign({}, p1, { company: 'Arun Traders Pvt Ltd', t: token() }), { ip: newIp() });
    const rows = dataRows(); const row = rows.find((x) => x.phone === '+919876543210');
    return (r.status === 200 && rows.length === before && row.times === 2 && row.company === 'Arun Traders Pvt Ltd') || rows.length + ' ' + JSON.stringify(row);
  });
  await t('Sign-up', 'UTM / Meta ad details are stored', async () => { const r = await post(person({ company: 'UTM Co', utm_source: 'facebook', utm_campaign: 'clarity', fbclid: 1 }), { ip: newIp() }); const row = dataRows().find((x) => x.company === 'UTM Co'); return (r.status === 200 && row.utm_source === 'facebook' && row.from_ad === 'yes') || JSON.stringify(row); });

  // ---------------- Sign-up: field checks ----------------
  const bad = async (extra, field) => { const r = await post(person(extra), { ip: newIp() }); return (r.status === 400 && r.json && r.json.errors && r.json.errors[field]) ? true : r.status + ' ' + r.text; };
  await t('Validation', 'Name missing → error', () => bad({ name: '' }, 'name'));
  await t('Validation', 'Name of only numbers → error', () => bad({ name: '12345' }, 'name'));
  await t('Validation', 'Company missing → error', () => bad({ company: ' ' }, 'company'));
  await t('Validation', 'Business field not in the list → error', () => bad({ field: 'Hacking' }, 'field'));
  await t('Validation', 'Team size not in the list → error', () => bad({ teamSize: '999' }, 'teamSize'));
  for (const ph of ['12345', '5876543210', '+91 12345 67890', '98765abcde', '+1 23', '9876543210123456789012', '=HYPERLINK("x")']) await t('Validation', 'Bad WhatsApp number rejected: ' + ph, () => bad({ phone: ph }, 'phone'));
  for (const [ph, want] of [['9876500001', '+919876500001'], ['09876500002', '+919876500002'], ['919876500003', '+919876500003'], ['+91 98765-00004', '+919876500004'], ['+971 50 123 4567', '+971501234567'], ['0044 7911 123456', '+447911123456']]) {
    await t('Validation', 'Good number accepted and stored as ' + want, async () => { const r = await post(person({ phone: ph, company: 'Ph ' + want }), { ip: newIp() }); const row = dataRows().find((x) => x.company === 'Ph ' + want); return (r.status === 200 && row && row.phone === want) || r.status + ' ' + JSON.stringify(row); });
  }
  await t('Validation', 'Turnover not in the list → error, nothing saved', async () => { const r = await post(person({ company: 'Turn Co', turnover: 'lots' }), { ip: newIp() }); const row = dataRows().find((x) => x.company === 'Turn Co'); return (r.status === 400 && !!r.json.errors.turnover && !row) || r.status + ' ' + JSON.stringify(row); });
  await t('Validation', 'HTML / script in name is neutralised', async () => { await post(person({ name: '<script>alert(1)</script>Ravi', company: 'XSS Co' }), { ip: newIp() }); const row = dataRows().find((x) => x.company === 'XSS Co'); return (row && !/[<>]/.test(row.name)) || JSON.stringify(row); });
  await t('Validation', 'Quotes and & in a name are kept as text', async () => { const r = await post(person({ name: 'Ravi "R" & O\'Neil', company: 'Quote Co' }), { ip: newIp() }); const row = dataRows().find((x) => x.company === 'Quote Co'); return (r.status === 200 && row.name === 'Ravi "R" & O\'Neil') || JSON.stringify(row); });
  await t('Validation', 'Very long text is cut to size', async () => { await post(person({ name: 'A'.repeat(500), company: 'Long Co' }), { ip: newIp() }); const row = dataRows().find((x) => x.company === 'Long Co'); return (row && row.name.length === 80) || (row && row.name.length); });
  await t('Validation', 'Extra unknown fields are ignored', async () => { await post(person({ company: 'Extra Co', isAdmin: true, role: 'owner' }), { ip: newIp() }); const row = dataRows().find((x) => x.company === 'Extra Co'); return (row && !('isAdmin' in row) && !('role' in row)) || JSON.stringify(row); });

  // ---------------- Robot protection (no CAPTCHA) ----------------
  await t('Anti-robot', 'Hidden trap field filled → "ok" but nothing saved and no WhatsApp link', async () => { const n = dataRows().length; const r = await post(person({ rc_extra: 'http://spam' }), { ip: newIp() }); return (r.status === 200 && dataRows().length === n && !r.json.whatsapp) || r.status + ' ' + r.text; });
  await t('Anti-robot', 'Old trap field name still trapped too', async () => { const n = dataRows().length; const r = await post(person({ website: 'http://spam' }), { ip: newIp() }); return (r.status === 200 && dataRows().length === n && !r.json.whatsapp) || r.status; });
  await t('Anti-robot', 'Form code missing → refused', async () => { const b = person(); delete b.t; const r = await post(b, { ip: newIp() }); return r.status === 400 || r.status; });
  await t('Anti-robot', 'Tampered form code → not saved, page asked to get a fresh code (409)', async () => { const n = dataRows().length; const tk = token(); const flipped = tk.slice(0, -1) + (tk.slice(-1) === 'A' ? 'B' : 'A'); const r = await post(person({ t: flipped }), { ip: newIp() }); return (r.status === 409 && r.json.code === 'stale' && dataRows().length === n) || r.status; });
  await t('Anti-robot', 'Robot-speed submit (under 2.5 s) → "ok" but nothing saved and no WhatsApp link', async () => { const n = dataRows().length; const r = await post(person({ t: token(0) }), { ip: newIp() }); return (r.status === 200 && dataRows().length === n && !r.json.whatsapp) || r.status; });
  await t('Anti-robot', 'Page open for days → asks for a fresh code (409 stale)', async () => { const r = await post(person({ t: token(4 * 86400000) }), { ip: newIp() }); return (r.status === 409 && r.json.code === 'stale') || r.status; });
  await t('Anti-robot', 'Fresh form code available (GET /api/token)', async () => { const r = await req('GET', '/api/token'); return (r.status === 200 && /^\d{12,14}\.[\w-]{24}$/.test(r.json.t)) || r.text; });
  await t('Anti-robot', 'Post without our page (no Origin/Referer) → 403', async () => { const r = await req('POST', '/api/register', { body: person(), ip: newIp() }); return r.status === 403 || r.status; });
  await t('Anti-robot', 'Faking the visitor address (left part of X-Forwarded-For) does not get round the limit', async () => {
    const real = newIp(); let last;
    for (let i = 0; i < 41; i++) last = await req('POST', '/api/register', { body: person(), headers: Object.assign(ORIGIN(), { 'X-Forwarded-For': '203.0.113.' + (i + 1) + ', ' + real }) });
    return last.status === 429 || last.status;
  });
  const formBody = (o) => new URLSearchParams(Object.assign({ name: 'No Script Person', phone: newPhone(), company: 'NoScript Co', field: 'Manufacturing', teamSize: '1–10', turnover: '₹1–5 Cr', t: token() }, o || {})).toString();
  const formPost = (o, headers) => req('POST', '/api/register', { body: formBody(o), ip: newIp(), headers: Object.assign({ 'Content-Type': 'application/x-www-form-urlencoded' }, headers || ORIGIN()) });
  await t('No script', 'Form still works if the page script never loads: saved, then straight to WhatsApp (303)', async () => { const r = await formPost({ company: 'NoScript Saved Co' }); const row = dataRows().find((x) => x.company === 'NoScript Saved Co'); return (r.status === 303 && /^https:\/\/chat\.whatsapp\.com\//.test(r.headers.location) && row && row.turnover === '₹1–5 Cr') || r.status + ' ' + r.headers.location; });
  await t('No script', 'Missing fields → plain page with the reasons (400), nothing saved', async () => { const r = await formPost({ company: 'NoScript Bad Co', turnover: '' }); const row = dataRows().find((x) => x.company === 'NoScript Bad Co'); return (r.status === 400 && /annual turnover/i.test(r.text) && /Back to the event page/.test(r.text) && !row) || r.status; });
  await t('No script', 'Form post from another website → refused (403)', async () => { const r = await formPost({}, { Origin: 'https://evil.example' }); return r.status === 403 || r.status; });
  await t('No script', 'Plain form posts carry no data in the web address', () => /<form id="reg" method="post" action="\/api\/register"/.test(html) || 'form method');
  await t('Security', 'Security policy allows the WhatsApp redirect after a plain form post', () => /form-action 'self' https:\/\/chat\.whatsapp\.com https:\/\/wa\.me/.test(h['content-security-policy']) || h['content-security-policy']);
  await t('Anti-robot', 'Post from another website → 403', async () => { const r = await req('POST', '/api/register', { body: person(), ip: newIp(), headers: { Origin: 'https://evil.example' } }); return r.status === 403 || r.status; });
  await t('Anti-robot', 'Referer from our page is accepted when Origin is missing', async () => { const r = await req('POST', '/api/register', { body: person({ company: 'Ref Co' }), ip: newIp(), headers: { Referer: 'http://' + HOST + '/' } }); return r.status === 200 || r.status; });
  await t('Anti-robot', 'Unknown content type (not JSON or a normal form) → 415', async () => { const r = await req('POST', '/api/register', { body: 'name=x', ip: newIp(), headers: Object.assign(ORIGIN(), { 'Content-Type': 'text/plain' }) }); return r.status === 415 || r.status; });
  await t('Anti-robot', 'Broken JSON → 400 with a clear message', async () => { const r = await req('POST', '/api/register', { body: '{oops', ip: newIp(), headers: Object.assign(ORIGIN(), { 'Content-Type': 'application/json' }) }); return (r.status === 400 && /refresh/i.test(r.json.message)) || r.status; });
  await t('Anti-robot', 'JSON list instead of form → 400', async () => { const r = await req('POST', '/api/register', { body: '[1,2]', ip: newIp(), headers: Object.assign(ORIGIN(), { 'Content-Type': 'application/json' }) }); return r.status === 400 || r.status; });
  await t('Anti-robot', 'Huge request (over 8 KB) is cut off', async () => { try { const r = await req('POST', '/api/register', { body: { name: 'x'.repeat(20000) }, ip: newIp(), headers: ORIGIN() }); return r.status >= 400 || r.status; } catch (e) { return true; } });
  await t('Anti-robot', 'GET on the sign-up address → 405', async () => { const r = await req('GET', '/api/register'); return r.status === 405 || r.status; });
  await t('Anti-robot', 'One visitor sending 40+ times in 10 minutes → 429 "wait"', async () => { const ip = newIp(); let last; for (let i = 0; i < 41; i++) last = await post(person(), { ip }); return (last.status === 429 && /wait/i.test(last.json.message)) || last.status; });
  await t('Anti-robot', 'Other visitors are not blocked by that limit', async () => { const r = await post(person({ company: 'Other Visitor' }), { ip: newIp() }); return r.status === 200 || r.status; });

  // ---------------- Many people at once ----------------
  await t('Reliability', '25 sign-ups at the same moment are all saved, none lost', async () => {
    const before = dataRows().length; const tag = 'Burst ' + Date.now();
    const rs = await Promise.all(Array.from({ length: 25 }, (_, i) => post(person({ company: tag + ' ' + i }), { ip: newIp() })));
    const ok = rs.filter((r) => r.status === 200).length; const saved = dataRows().filter((x) => x.company.startsWith(tag)).length;
    return (ok === 25 && saved === 25 && dataRows().length === before + 25) || ok + ' ok, ' + saved + ' saved';
  });
  await t('Reliability', 'Data file stays valid (every line readable)', () => { const lines = fs.readFileSync(path.join(DATA, 'registrations.jsonl'), 'utf8').split('\n').filter(Boolean); const badL = lines.filter((l) => { try { JSON.parse(l); return false; } catch (e) { return true; } }); return !badL.length || badL.length + ' broken'; });
  await t('Reliability', 'No duplicate people per event in the data', () => { const seen = new Set(); let dup = 0; dataRows().forEach((r) => { const k = r.phone + '|' + r.event; if (seen.has(k)) dup++; seen.add(k); }); return dup === 0 || dup + ' duplicates'; });
  await t('Performance', 'Home page answers fast (average of 20 < 150 ms)', async () => { const t0 = Date.now(); for (let i = 0; i < 20; i++) await req('GET', '/'); const avg = (Date.now() - t0) / 20; return avg < 150 || avg + ' ms'; });
  await t('Performance', 'Sign-up answers fast (average of 10 < 150 ms)', async () => { const t0 = Date.now(); for (let i = 0; i < 10; i++) await post(person(), { ip: newIp() }); const avg = (Date.now() - t0) / 10; return avg < 150 || avg + ' ms'; });

  // ---------------- Google Sheet copy (through the Google Form; pretend Google) ----------------
  await t('Google Sheet', 'A new sign-up becomes one sheet row with all 14 columns right', async () => {
    const r = await post(person({ company: 'Sheet Co', phone: '9123400001', utm_source: 'fb', utm_medium: 'paid', utm_campaign: 'Clarity Dec', fbclid: 'IwAR0abc_DEF-123' }), { ip: newIp() });
    const row = await waitFor(() => sheetRowOf('Sheet Co'));
    const want = { 1: r.json.id, 3: r.json.event, 4: 'Test Person', 5: '+919123400001', 6: 'Sheet Co', 7: 'Manufacturing', 8: '11–50', 9: '₹1–5 Cr', 10: '1', 11: 'fb', 12: 'paid', 13: 'Clarity Dec', 14: 'Yes' };
    const bad = row ? Object.keys(want).filter((k) => String(row[Number(k)]) !== String(want[k])) : ['no row'];
    return (r.status === 200 && row && /\d{4}, \d{1,2}:\d\d (AM|PM)$/.test(row[2]) && bad.length === 0) || JSON.stringify(row) + ' bad:' + bad;
  });
  await t('Google Sheet', 'The click id and other private details are not sent to the form', () => !JSON.stringify(sheet.rows).includes('IwAR0abc') || 'click id sent');
  await t('Google Sheet', 'Text typed as a formula is sent as plain text', async () => { await post(person({ company: '=HYPERLINK("http://x","y")', phone: '9123400002' }), { ip: newIp() }); const row = await waitFor(() => sheet.rows.find((r) => String(r[6]).includes('HYPERLINK'))); return (row && row[6].charAt(0) === "'") || JSON.stringify(row); });
  await t('Google Sheet', 'Same person twice for the same Friday → still one row (the count is kept on the website)', async () => {
    await post(person({ company: 'Twice Co', phone: '9123400003' }), { ip: newIp() }); await waitFor(() => sheetRowOf('Twice Co'));
    await post(person({ company: 'Twice Co', phone: '9123400003' }), { ip: newIp() }); await sleep(800);
    const rec = dataRows().find((x) => x.company === 'Twice Co');
    return (sheet.rows.filter((r) => r[6] === 'Twice Co').length === 1 && rec.times === 2) || 'rows: ' + sheet.rows.filter((r) => r[6] === 'Twice Co').length;
  });
  await t('Google Sheet', 'Repeated taps on the button → one row only', async () => { await Promise.all([1, 2, 3].map(() => post(person({ company: 'Tap Co', phone: '9123400004' }), { ip: newIp() }))); await waitFor(() => sheetRowOf('Tap Co')); await sleep(800); return sheet.rows.filter((r) => r[6] === 'Tap Co').length === 1 || 'duplicate rows'; });
  await t('Google Sheet', '15 people at the same moment → 15 rows, none lost, none doubled', async () => {
    await Promise.all(Array.from({ length: 15 }, (_, i) => post(person({ company: 'Rush Co ' + i, phone: '98765100' + String(i).padStart(2, '0') }), { ip: newIp() })));
    await waitFor(() => sheet.rows.filter((r) => /^Rush Co /.test(r[6])).length >= 15); await sleep(500);
    const got = sheet.rows.filter((r) => /^Rush Co /.test(r[6])); return (got.length === 15 && new Set(got.map((r) => r[1])).size === 15) || got.length;
  });
  await t('Google Sheet', 'Google down → sign-up still saved and waiting, then added by itself when Google is back', async () => {
    sheet.fail = true; const r = await post(person({ company: 'Down Co', phone: '9876500005' }), { ip: newIp() });
    await sleep(700); const rec = dataRows().find((x) => x.company === 'Down Co'); const waiting = rec && rec.sync && rec.sync.s !== 'synced' && rec.sync.tries >= 1;
    sheet.fail = false; const row = await waitFor(() => sheetRowOf('Down Co'), 8000);
    return (r.status === 200 && waiting && row && dataRows().find((x) => x.company === 'Down Co').sync.s === 'synced') || JSON.stringify({ waiting, row: !!row });
  });
  await t('Google Sheet', 'Server restart while sign-ups wait → added after the restart', async () => {
    sheet.fail = true; await post(person({ company: 'Restart Co', phone: '9876500006' }), { ip: newIp() }); await sleep(400);
    await stopSite(); sheet.fail = false; await startSite();
    return !!(await waitFor(() => sheetRowOf('Restart Co'), 8000)) || 'not added after restart';
  });
  await t('Google Sheet', 'Form asking for sign-in → clear message, sign-up kept waiting', async () => {
    sheet.signin = true; await post(person({ company: 'Signin Co', phone: '9876500008' }), { ip: newIp() }); await sleep(700);
    const rec = dataRows().find((x) => x.company === 'Signin Co'); sheet.signin = false;
    const row = await waitFor(() => sheetRowOf('Signin Co'), 8000);
    return (rec && /sign in/.test(rec.sync.err || '') && !!row) || JSON.stringify(rec && rec.sync);
  });
  await t('Google Sheet', 'Every saved sign-up is in the sheet exactly once (website and sheet match)', async () => {
    await waitFor(() => dataRows().every((x) => x.sync && x.sync.s === 'synced'), 8000);
    const ids = sheet.rows.map((r) => r[1]); const missing = dataRows().filter((x) => !ids.includes(x.id));
    return (missing.length === 0 && new Set(ids).size === ids.length) || missing.length + ' missing, ' + (ids.length - new Set(ids).size) + ' doubled';
  });


  // ---------------- Admin ----------------
  await t('Admin', 'Admin page asks for the password first', async () => { const r = await req('GET', '/admin'); return (r.status === 200 && /Admin password/.test(r.text) && !/Arun/.test(r.text)) || r.status; });
  await t('Admin', 'Wrong password → refused (401)', async () => { const r = await req('POST', '/admin/login', { body: 'key=wrong', ip: newIp(), headers: Object.assign(ORIGIN(), { 'Content-Type': 'application/x-www-form-urlencoded' }) }); return r.status === 401 || r.status; });
  await t('Admin', '9 wrong passwords in 15 minutes → locked (429)', async () => { const ip = newIp(); let r; for (let i = 0; i < 9; i++) r = await req('POST', '/admin/login', { body: 'key=wrong' + i, ip, headers: Object.assign(ORIGIN(), { 'Content-Type': 'application/x-www-form-urlencoded' }) }); return r.status === 429 || r.status; });
  await t('Admin', 'Login from another website → refused (403)', async () => { const r = await req('POST', '/admin/login', { body: 'key=' + ADMIN_KEY, ip: newIp(), headers: { Origin: 'https://evil.example', 'Content-Type': 'application/x-www-form-urlencoded' } }); return r.status === 403 || r.status; });
  await t('Admin', 'Right password → signed in with a safe cookie', async () => {
    const r = await req('POST', '/admin/login', { body: 'key=' + encodeURIComponent(ADMIN_KEY), ip: newIp(), headers: Object.assign(ORIGIN(), { 'Content-Type': 'application/x-www-form-urlencoded' }) });
    const sc = (r.headers['set-cookie'] || [])[0] || ''; cookie = sc.split(';')[0];
    return (r.status === 303 && /HttpOnly/.test(sc) && /SameSite=Strict/.test(sc) && /Path=\/admin/.test(sc)) || r.status + ' ' + sc;
  });
  await t('Admin', 'Cookie is Secure on HTTPS', async () => { const r = await req('POST', '/admin/login', { body: 'key=' + encodeURIComponent(ADMIN_KEY), ip: newIp(), headers: Object.assign(ORIGIN(), { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Forwarded-Proto': 'https' }) }); return /; Secure/.test((r.headers['set-cookie'] || [])[0] || '') || 'no Secure'; });
  const adm = await req('GET', '/admin', { headers: { Cookie: cookie } });
  await t('Admin', 'Sign-up list opens after login', () => (adm.status === 200 && /Business Clarity sign-ups/.test(adm.text) && /Arun Kumar/.test(adm.text)) || adm.status);
  await t('Admin', 'Dashboard layout: left menu, Settings, colour picker bottom-left', () => (/class="side"/.test(adm.text) && /id="setBtn"/.test(adm.text) && /class="me-card"/.test(adm.text) && /id="themePop"/.test(adm.text) && (adm.text.match(/data-accent="/g) || []).length === 5) || 'layout parts missing');
  await t('Code', 'Every element the admin script uses exists on the admin page', () => { const js = fs.readFileSync(path.join(SITE, 'assets/js/admin.js'), 'utf8'); const ids = Array.from(new Set((js.match(/\$\('([\w-]+)'\)/g) || []).map((x) => x.slice(3, -2)))); const miss = ids.filter((id) => adm.text.indexOf('id="' + id + '"') < 0); return !miss.length || 'missing: ' + miss.join(', '); });
  await t('Admin', 'Names with quotes and & are shown safely (escaped)', () => (adm.text.indexOf('Ravi &quot;R&quot; &amp; O&#39;Neil') > 0 && adm.text.indexOf('Ravi "R" & O\'Neil') < 0 && !/<script>alert/.test(adm.text)) || 'not escaped');
  await t('Admin', 'Admin page: strict policy, no inline scripts, not cached', () => (/script-src 'self'/.test(adm.headers['content-security-policy']) && !/nonce|unsafe-inline/.test(adm.headers['content-security-policy']) && !/<script/i.test(adm.text.replace(/<script src="\/assets\/js\/[^"]+"( defer)?><\/script>/g, '')) && /no-store/.test(adm.headers['cache-control'])) || adm.headers['content-security-policy']);
  await t('Admin', 'Admin page is hidden from search engines', () => (/noindex/.test(adm.headers['x-robots-tag']) && /Disallow: \/admin/.test(fs.readFileSync(path.join(SITE, 'robots.txt'), 'utf8'))) || 'indexable');
  await t('Admin', 'Search engines/robots file blocks /admin', async () => { const r = await req('GET', '/robots.txt'); return /Disallow: \/admin/.test(r.text) || r.text; });
  await t('Admin', 'WhatsApp reminder button carries the community link', () => /wa\.me\/919876543210\?text=[^"]*chat\.whatsapp\.com/.test(adm.text) || 'missing');
  await t('Admin', 'Event filter "all events" works', async () => { const r = await req('GET', '/admin?event=all', { headers: { Cookie: cookie } }); return (r.status === 200 && /All events/.test(r.text)) || r.status; });
  await t('Admin', 'Strange event filter value is ignored safely', async () => { const r = await req('GET', '/admin?event=%3Cscript%3E', { headers: { Cookie: cookie } }); return (r.status === 200 && !/<script>/.test(r.text.replace(/<script src=[^>]+><\/script>/g, ''))) || r.status; });
  await t('Admin', 'Forged cookie → back to login', async () => { const r = await req('GET', '/admin', { headers: { Cookie: 'rc_admin=9999999999999.forged' } }); return /Admin password/.test(r.text) || 'opened!'; });
  await t('Admin', 'Expired cookie → back to login', async () => { const exp = String(Date.now() - 1000); const sig = crypto.createHmac('sha256', crypto.createHash('sha256').update('rc-session:' + ADMIN_KEY).digest()).update(exp).digest('base64url'); const r = await req('GET', '/admin', { headers: { Cookie: 'rc_admin=' + exp + '.' + sig } }); return /Admin password/.test(r.text) || 'opened!'; });
  await t('Admin', 'Excel download needs login', async () => { const r = await req('GET', '/admin/export.csv'); return (r.status === 303 && !/Arun/.test(r.text)) || r.status; });
  const csv = await req('GET', '/admin/export.csv?event=all', { headers: { Cookie: cookie } });
  await t('Admin', 'Excel (CSV) download works with a clear file name', () => (csv.status === 200 && /attachment; filename="business-clarity-all\.csv"/.test(csv.headers['content-disposition'])) || csv.status);
  await t('Admin', 'CSV opens correctly in Excel (UTF-8 mark, header row)', () => (csv.text.charCodeAt(0) === 0xFEFF && /^﻿Registered \(IST\),Event date,Name,WhatsApp/.test(csv.text)) || csv.text.slice(0, 60));
  await t('Admin', 'CSV keeps +91 numbers as text', () => csv.text.indexOf('"=""+919876543210"""') > 0 || 'phone format'); // CSV form of ="+919876543210"
  await t('Admin', 'CSV has one line per person (matches the data)', () => { const lines = csv.text.trim().split('\r\n').length - 1; return lines === dataRows().length || lines + ' vs ' + dataRows().length; });
  await t('Admin', 'Google Sheet actions need login', async () => { const r = await req('POST', '/admin/sheet/sync', { headers: ORIGIN() }); return r.status === 303 || r.status; });
  await t('Admin', 'Google Sheet actions from another website → refused', async () => { const r = await req('POST', '/admin/sheet/sync', { headers: { Cookie: cookie, Origin: 'https://evil.example' } }); return r.status === 303 || r.status; });
  const admG = await req('GET', '/admin', { headers: { Cookie: cookie } });
  await t('Admin', 'Google Sheet section: status light, 4 counts, Sync now / Retry failed / Open Google Sheet', () => (/class="dot (green|orange)"/.test(admG.text) && /<dt>In the sheet<\/dt>/.test(admG.text) && /<dt>Waiting<\/dt>/.test(admG.text) && /<dt>Failed<\/dt>/.test(admG.text) && /sheet\/sync/.test(admG.text) && /sheet\/retry/.test(admG.text) && /Open Google Sheet/.test(admG.text)) || 'section incomplete');
  await t('Admin', 'No setup links or keys to manage on the admin page', () => (!/sheet\/save|sheet-script|Web app URL|secret/i.test(admG.text)) || 'setup UI present');
  await t('Admin', 'After many failed tries a sign-up shows as "failed"; "Retry failed" adds it', async () => {
    sheet.fail = true; await post(person({ company: 'Fail Co', phone: '9876500007' }), { ip: newIp() });
    const failed = await waitFor(() => { const x = dataRows().find((y) => y.company === 'Fail Co'); return x && x.sync && x.sync.s === 'failed'; }, 10000);
    const a1 = await req('GET', '/admin', { headers: { Cookie: cookie } });
    sheet.fail = false; const r = await req('POST', '/admin/sheet/retry', { headers: Object.assign({ Cookie: cookie }, ORIGIN()) });
    const row = await waitFor(() => sheetRowOf('Fail Co'), 6000);
    return (failed && /class="dot (orange|red)"/.test(a1.text) && /Retried 1 failed/.test(r.text) && !!row) || JSON.stringify({ failed, row: !!row, note: (r.text.match(/<p class="note">[^<]*/) || [''])[0] });
  });
  await t('Admin', '"Sync now" says when everything is in the sheet', async () => { const r = await req('POST', '/admin/sheet/sync', { headers: Object.assign({ Cookie: cookie }, ORIGIN()) }); return /All \d+ sign-ups are in the Google Sheet/.test(r.text) || (r.text.match(/<p class="note">[^<]*/) || [''])[0]; });

  await t('Admin', 'Sign out clears the cookie', async () => { const r = await req('POST', '/admin/logout', { headers: Object.assign({ Cookie: cookie }, ORIGIN()) }); return (r.status === 303 && /rc_admin=;/.test((r.headers['set-cookie'] || [])[0] || '') && /Max-Age=0/.test((r.headers['set-cookie'] || [])[0] || '')) || r.status; });

  // ---------------- Video ----------------
  const vid = '/assets/media/rich-mba.mp4';
  const vsize = fs.statSync(path.join(SITE, 'assets/media/rich-mba.mp4')).size;
  await t('Video', 'Video file says it supports pieces (Accept-Ranges)', async () => { const r = await req('HEAD', vid); return (r.status === 200 && r.headers['accept-ranges'] === 'bytes' && Number(r.headers['content-length']) === vsize) || r.status; });
  await t('Video', 'First piece (iPhone style 0-1) → 206', async () => { const r = await req('GET', vid, { headers: { Range: 'bytes=0-1' } }); return (r.status === 206 && r.headers['content-range'] === 'bytes 0-1/' + vsize && r.bytes === 2) || r.status + ' ' + r.headers['content-range']; });
  await t('Video', 'Middle piece → exact bytes', async () => { const r = await req('GET', vid, { headers: { Range: 'bytes=1000-1999' } }); return (r.status === 206 && r.bytes === 1000) || r.status + ' ' + r.bytes; });
  await t('Video', 'Last 500 bytes → 206', async () => { const r = await req('GET', vid, { headers: { Range: 'bytes=-500' } }); return (r.status === 206 && r.bytes === 500) || r.status; });
  await t('Video', 'Impossible piece → 416', async () => { const r = await req('GET', vid, { headers: { Range: 'bytes=999999999-' } }); return r.status === 416 || r.status; });
  await t('Video', '40 video downloads stopped half-way: server keeps working', async () => {
    await Promise.all(Array.from({ length: 40 }, () => new Promise((res) => {
      const r = http.request({ host: '127.0.0.1', port: PORT, path: vid, headers: { Host: HOST, Range: 'bytes=0-' } }, (resp) => { resp.once('data', () => { r.destroy(); res(); }); });
      r.on('error', () => res()); r.end();
    })));
    await sleep(300);
    const a = await req('GET', '/healthz'); const b = await req('GET', vid, { headers: { Range: 'bytes=0-99' } }); const c = await post(person({ company: 'After Abort Co' }), { ip: newIp() });
    return (a.status === 200 && b.status === 206 && c.status === 200) || [a.status, b.status, c.status].join(',');
  });
  await t('Video', 'All 12 member videos are available', async () => { const bad = []; for (const n of ['01', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13']) { const r = await req('HEAD', '/assets/media/stories/story-' + n + '.mp4'); if (r.status !== 200) bad.push(n); } return !bad.length || bad.join(','); });

  // ---------------- Event date ----------------
  await t('Page', 'No "1 hour" wording on the page (owner asked)', () => !/1-hour|one focused hour|1 hour/i.test(html) || 'still mentions 1 hour');
  await t('Event date', 'Next session is a Friday, 7:00 PM IST, 1 hour', async () => {
    const e = (await req('GET', '/api/event')).json; const s = new Date(Date.parse(e.start) + 330 * 60000); const en = new Date(Date.parse(e.end) + 330 * 60000);
    return (s.getUTCDay() === 5 && s.getUTCHours() === 19 && s.getUTCMinutes() === 0 && (en - s) === 3600000) || JSON.stringify(e);
  });
  const eventAt = async (utcMs) => {
    const port2 = await freePort(); const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-clock-'));
    const c2 = spawn(process.execPath, [path.join(SITE, 'server.js'), '--data-dir=' + dir2], { env: Object.assign({}, process.env, { PORT: String(port2), ADMIN_KEY, RC_TEST_MODE: '1', RC_NOW: String(utcMs), TRUST_PROXY: '' }), stdio: 'ignore' });
    let ev = null;
    for (let i = 0; i < 60 && !ev; i++) {
      await sleep(100);
      ev = await new Promise((res) => http.get({ host: '127.0.0.1', port: port2, path: '/api/event' }, (r) => { let b = ''; r.on('data', (x) => { b += x; }); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { res(null); } }); }).on('error', () => res(null)));
    }
    await new Promise((r) => { c2.once('exit', r); c2.kill(); });
    try { fs.rmSync(dir2, { recursive: true, force: true }); } catch (e) { /* ignore */ }
    return ev && ev.key;
  };
  // 4 Dec 2026 is a Friday. IST = UTC + 5:30.
  for (const [label, utc, want] of [
    ['Thursday 11:59 PM → this Friday', Date.UTC(2026, 11, 3, 18, 29), '2026-12-04'],
    ['Friday 7:30 PM (session live) → this Friday', Date.UTC(2026, 11, 4, 14, 0), '2026-12-04'],
    ['Friday 8:01 PM (session over) → next Friday', Date.UTC(2026, 11, 4, 14, 31), '2026-12-11'],
    ['Saturday 10 AM → next Friday', Date.UTC(2026, 11, 5, 4, 30), '2026-12-11']
  ]) await t('Event date', 'Switch-over: ' + label, async () => { const k = await eventAt(utc); return k === want || k + ' (wanted ' + want + ')'; });
  await t('Event date', 'Next session is within the next 7 days', async () => { const e = (await req('GET', '/api/event')).json; const d = Date.parse(e.start) - Date.now(); return (d > -2 * 3600000 && d < 7 * 86400000) || JSON.stringify(e); });

  // ---------------- Restart ----------------
  await t('Reliability', 'After a server restart all sign-ups are still there', async () => {
    const before = dataRows().length; await stopSite(); await startSite();
    const r = await req('POST', '/admin/login', { body: 'key=' + encodeURIComponent(ADMIN_KEY), ip: newIp(), headers: Object.assign(ORIGIN(), { 'Content-Type': 'application/x-www-form-urlencoded' }) });
    const ck = ((r.headers['set-cookie'] || [])[0] || '').split(';')[0];
    const c2 = await req('GET', '/admin/export.csv?event=all', { headers: { Cookie: ck } });
    const lines = c2.text.trim().split('\r\n').length - 1;
    return lines === before || lines + ' vs ' + before;
  });

  // ---------------- Keys, ad tracking, privacy, backups ----------------
  await t('Security', 'Google Form settings are server-side only (never on the page)', () => (!/formResponse|entry\.\d+/.test(html)) || 'form details on the page');
  const src = async (extra, headers) => { const company = 'Src ' + crypto.randomBytes(3).toString('hex'); await post(person(Object.assign({ company, phone: newPhone() }, extra)), { ip: newIp(), headers }); return dataRows().find((x) => x.company === company) || {}; };
  await t('Tracking', 'Instagram ad (utm_source=ig, utm_medium=paid) → "Instagram ad", From Meta Ad yes', async () => { const r = await src({ utm_source: 'ig', utm_medium: 'paid', utm_campaign: 'c1' }); return (r.source === 'Instagram ad' && r.from_ad === 'yes' && r.utm_medium === 'paid') || JSON.stringify(r.source); });
  await t('Tracking', 'Facebook ad click id only → counted from Meta, click id kept on the server only', async () => { const r = await src({ fbclid: 'IwAR1xyz' }); return (r.source === 'Facebook / Instagram link' && r.from_ad === 'yes' && r.fbclid === 'IwAR1xyz') || JSON.stringify([r.source, r.from_ad, r.fbclid]); });
  await t('Tracking', 'Organic Instagram visit (no ad details) → "Instagram", not counted as an ad', async () => { const r = await src({ ref: 'https://l.instagram.com/' }); return (r.source === 'Instagram' && r.from_ad === '') || JSON.stringify([r.source, r.from_ad]); });
  await t('Tracking', 'WhatsApp share → "WhatsApp"; no link details → "Direct"; Google → "Google search"', async () => { const a1 = await src({ utm_source: 'whatsapp' }); const b1 = await src({}); const c1 = await src({ ref: 'https://www.google.com/' }); return (a1.source === 'WhatsApp' && b1.source === 'Direct' && c1.source === 'Google search' && b1.from_ad === '') || [a1.source, b1.source, c1.source].join(','); });
  await t('Tracking', 'A second sign-up without ad details keeps the first ad details', async () => { const phone = newPhone(); await post(person({ company: 'Keep Co', phone, utm_source: 'fb', utm_medium: 'paid' }), { ip: newIp() }); await post(person({ company: 'Keep Co', phone }), { ip: newIp() }); const r = dataRows().find((x) => x.company === 'Keep Co'); return (r.times === 2 && r.utm_source === 'fb' && r.source === 'Facebook ad') || JSON.stringify(r); });
  await t('Tracking', 'Server tells the page when a sign-up is new, so the Meta "Lead" is sent once', async () => { const phone = newPhone(); const a1 = await post(person({ phone }), { ip: newIp() }); const b1 = await post(person({ phone }), { ip: newIp() }); const js = fs.readFileSync(path.join(SITE, 'assets/js/site.js'), 'utf8'); return (a1.json.first === true && b1.json.first === false && a1.json.id === b1.json.id && /res\.j\.first !== false && !load\(leadKey\)/.test(js)) || JSON.stringify([a1.json.first, b1.json.first]); });
  await t('Privacy', 'Privacy notice page works and is linked under the form and in the footer', async () => { const r = await req('GET', '/privacy'); return (r.status === 200 && /Privacy notice/.test(r.text) && /never sell|not sell/.test(r.text) && (html.match(/href="\/privacy"/g) || []).length >= 2) || r.status; });
  await t('WhatsApp', 'Join page (/join) for the Meta instant form: WhatsApp group button + QR, not indexed, no script', async () => { const r = await req('GET', '/join'); const wa = JSON.parse(fs.readFileSync(path.join(SITE, 'config.json'), 'utf8')).whatsappCommunity; return (r.status === 200 && r.text.includes('href="' + wa + '"') && /wa-qr\.svg/.test(r.text) && /noindex/.test(r.text) && !/<script/.test(r.text) && /growth &amp; scaling/.test(r.text) && !/seat confirm|Friday|1 Cr/i.test(r.text)) || r.status; });
  await t('Backups', 'A daily backup of all sign-ups is made (data/backups, private)', () => { const dir = path.join(DATA, 'backups'); const f = fs.existsSync(dir) && fs.readdirSync(dir).find((x) => /^signups-\d{4}-\d\d-\d\d\.json\.gz$/.test(x)); if (!f) return 'no backup'; const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f))).toString()); return Array.isArray(j.rows) || 'bad backup'; });
  await t('Backups', 'Restore tool adds back lost sign-ups without touching the others', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-restore-'));
    const keep = { id: 'keep01', phone: '+911', event: '2026-12-04', name: 'Kept' }, lost = { id: 'lost01', phone: '+912', event: '2026-12-04', name: 'Lost' };
    fs.writeFileSync(path.join(tmp, 'registrations.jsonl'), JSON.stringify(keep) + '\n');
    const bk = path.join(tmp, 'b.json.gz'); fs.writeFileSync(bk, zlib.gzipSync(JSON.stringify({ at: 'x', rows: [Object.assign({}, keep, { name: 'Old name' }), lost] })));
    const out = require('child_process').execFileSync(process.execPath, [path.join(SITE, 'tools', 'restore-backup.js'), bk, '--data-dir=' + tmp]).toString();
    const now = fs.readFileSync(path.join(tmp, 'registrations.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ }
    return (now.length === 2 && now[0].name === 'Kept' && now[1].id === 'lost01' && now[1].sync.s === 'pending' && /Added back: 1/.test(out)) || out;
  });


  // ---------------- GitHub Pages version (docs/) ----------------
  require('child_process').execFileSync(process.execPath, [path.join(SITE, 'tools', 'build-static.js')], { stdio: 'ignore' });
  const gh = fs.readFileSync(path.join(SITE, 'docs', 'index.html'), 'utf8');
  const ghCfg = JSON.parse((gh.match(/<script id="rc-cfg" type="application\/json">([\s\S]*?)<\/script>/) || [])[1] || '{}');
  await t('GitHub Pages', 'Built page sends to the company Google Form (14 fields) and opens WhatsApp', () => (/^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/formResponse$/.test(ghCfg.formResponse) && Object.keys(ghCfg.fields || {}).length === 14 && /^https:\/\/chat\.whatsapp\.com\//.test(ghCfg.whatsapp)) || JSON.stringify(ghCfg).slice(0, 120));
  await t('GitHub Pages', 'Security policy inside the page (exact script fingerprints, Google Form allowed, nothing else)', () => { const c = (gh.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || ''; return (/'sha256-/.test(c) && !/unsafe-inline/.test(c) && /connect-src 'self' https:\/\/www\.facebook\.com https:\/\/connect\.facebook\.net https:\/\/docs\.google\.com/.test(c) && /form-action 'self'/.test(c)) || c; });
  await t('GitHub Pages', 'Links match the address (own domain: from the root + CNAME file; github.io: under /richmba-clarity/)', () => { const dom = (JSON.parse(fs.readFileSync(path.join(SITE, 'config.json'), 'utf8')).githubPages || {}).customDomain; if (dom) return (fs.readFileSync(path.join(SITE, 'docs', 'CNAME'), 'utf8').trim() === dom && !/\/richmba-clarity\//.test(gh) && /href="\/privacy"/.test(gh)) || 'domain build wrong'; return (!/["'\s,(]\/assets\//.test(gh.replace(/\/richmba-clarity\/assets\//g, '')) && !/href="\/privacy"/.test(gh)) || 'root links left'; });
  await t('GitHub Pages', 'No server-only parts left (no /api/register, no form code)', () => (!/\/api\/register/.test(gh) && !/name="t"/.test(gh) && /<body data-auto="1"/.test(gh)) || 'server parts left');
  await t('GitHub Pages', 'Pictures, videos, privacy, join and 404 pages are in docs/', () => ['privacy.html', 'join.html', '404.html', '.nojekyll', 'assets/media/rich-mba.mp4', 'assets/js/site.js'].every((f) => fs.existsSync(path.join(SITE, 'docs', f))) || 'files missing');

  // ---------------- Code checks ----------------
  await t('Code', 'No third-party packages to patch (zero dependencies)', () => !fs.existsSync(path.join(SITE, 'package.json')) || 'package.json present');
  await t('Code', 'No secrets inside public files (assets)', () => { const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); const hit = walk(path.join(SITE, 'assets')).filter((f) => /\.(js|css|html|json|txt)$/.test(f)).filter((f) => /googleSheetSecret|Mxc2qJG3|ADMIN_KEY|admin-key/.test(fs.readFileSync(f, 'utf8'))); return !hit.length || hit.join(','); });
  await t('Code', 'Node.js version is a supported one (18+)', () => Number(process.versions.node.split('.')[0]) >= 18 || process.versions.node);

  // ---------------- done ----------------
  await stopSite(); sheetServer.close();
  const pass = results.filter((r) => r.status === 'PASS').length, fail = results.length - pass;
  fs.mkdirSync(OUT, { recursive: true });
  const stamp = new Date().toISOString();
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ when: stamp, node: process.versions.node, total: results.length, pass, fail, results }, null, 2));
  const areas = Array.from(new Set(results.map((r) => r.area)));
  const md = ['# Automatic test results', '', 'Run: ' + stamp + ' · Node ' + process.versions.node + ' · isolated copy (temporary data, test password, fake Google Sheet)', '',
    '**' + pass + ' passed, ' + fail + ' failed, ' + results.length + ' total** · pass rate ' + (100 * pass / results.length).toFixed(1) + '%', '',
    '| Area | Passed | Failed |', '|---|---|---|'].concat(areas.map((a) => '| ' + a + ' | ' + results.filter((r) => r.area === a && r.status === 'PASS').length + ' | ' + results.filter((r) => r.area === a && r.status === 'FAIL').length + ' |'))
    .concat(['', '| ID | Area | Test | Result | Detail |', '|---|---|---|---|---|'])
    .concat(results.map((r) => '| ' + r.id + ' | ' + r.area + ' | ' + r.name.replace(/\|/g, '/') + ' | ' + r.status + ' | ' + (r.detail || '').replace(/\|/g, '/').replace(/\n/g, ' ') + ' |'));
  fs.writeFileSync(path.join(OUT, 'TEST_RESULTS.md'), md.join('\n') + '\n');
  try { fs.rmSync(DATA, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  console.log('\n' + pass + ' passed, ' + fail + ' failed, ' + results.length + ' total. Report: qa/TEST_RESULTS.md');
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error('Test run stopped: ' + (e && e.stack || e)); try { await stopSite(); } catch (x) { /* ignore */ } process.exit(1); });
