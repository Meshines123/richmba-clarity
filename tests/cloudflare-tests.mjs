// Tests for the free Cloudflare Pages version (dist/ + functions/api/*.js), with a pretend Google Form.
//   node tests/cloudflare-tests.mjs
// Builds dist/ first. Never sends anything to the real Google Form.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
execFileSync(process.execPath, [path.join(SITE, 'tools', 'build-static.js')], { stdio: 'ignore' });
const { createServer, memoryKV } = await import('../tools/cloudflare-local.mjs');
const { makeToken } = await import('../lib/signup.mjs');
const cfg = JSON.parse(fs.readFileSync(path.join(SITE, 'config.json'), 'utf8'));
const FORM = cfg.googleForm.formResponse;

// pretend Google: only the form address is caught, everything else uses the real fetch
const google = { rows: [], down: false };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  if (String(url) !== FORM) return realFetch(url, opts);
  if (google.down) return new Response('down', { status: 500 });
  google.rows.push(Object.fromEntries(new URLSearchParams(opts.body)));
  return new Response('<html>Your response has been recorded.</html>', { status: 200 });
};

const SECRET = 'test-secret-' + Date.now();
const kv = memoryKV();
const server = await createServer({ FORM_SECRET: SECRET, SIGNUPS: kv });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port;
const ORIGIN = { Origin: BASE };

const results = []; let n = 0;
async function t(name, fn) {
  let ok = false, detail = '';
  try { const r = await fn(); ok = r === true; if (!ok) detail = String(r); } catch (e) { detail = e.message; }
  results.push({ id: 'C' + String(++n).padStart(2, '0'), name, ok, detail });
  console.log((ok ? '  PASS ' : '  FAIL ') + 'C' + String(n).padStart(2, '0') + ' ' + name + (ok ? '' : '  -> ' + detail));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let phoneN = 0;
const person = async (extra) => Object.assign({ name: 'Cloud Tester', phone: '97' + String(10000000 + (++phoneN)), company: 'Cloud Co', field: 'Manufacturing', teamSize: '11–50', turnover: '₹1–5 Cr', t: await makeToken(SECRET, Date.now() - 5000) }, extra || {});
const post = async (body, headers) => { const r = await realFetch(BASE + '/api/register', { method: 'POST', redirect: 'manual', headers: Object.assign({ 'Content-Type': 'application/json' }, ORIGIN, headers || {}), body: typeof body === 'string' ? body : JSON.stringify(body) }); const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch (e) { /* not json */ } await server.settle(); return { status: r.status, headers: r.headers, text, json }; };
const E = cfg.googleForm.fields;

const home = await realFetch(BASE + '/'); const html = await home.text();
await t('Page is the same approved design (hero, ticket, 12 videos, Instagram card, form)', () => (/Business Clarity/.test(html) && /class="ticket/.test(html) && (html.match(/class="vrow /g) || []).length === 2 && /class="ig-card/.test(html) && /id="reg"/.test(html)) || 'parts missing');
await t('Phone fills in the next Friday by itself (data-auto, date spots marked)', () => (/<body data-auto="1"/.test(html) && (html.match(/data-ev="label"/g) || []).length === 5) || 'date hooks missing');
await t('No form code or per-visit code baked into the page', () => (/name="t" value=""/.test(html) && !/nonce=/.test(html)) || 'baked');
await t('Security headers: strict policy with exact script fingerprints, no framing, HTTPS only', () => { const c = home.headers.get('content-security-policy') || ''; return (/'sha256-/.test(c) && !/unsafe-inline/.test(c) && home.headers.get('x-frame-options') === 'DENY' && /max-age/.test(home.headers.get('strict-transport-security') || '')) || c; });
await t('Google Form address is not on the page (bots cannot fill the sheet directly)', () => (!html.includes('formResponse') && !/entry\.\d+/.test(html)) || 'form address on page');
await t('Privacy notice page works', async () => { const r = await realFetch(BASE + '/privacy'); return (r.status === 200 && /Privacy notice/.test(await r.text())) || r.status; });
await t('Unknown page → 404 page', async () => (await realFetch(BASE + '/nope')).status === 404 || 'not 404');
await t('Form code from /api/token', async () => { const j = await (await realFetch(BASE + '/api/token')).json(); return /^\d{13}\.[\w-]{24}$/.test(j.t) || j.t; });

const r1 = await post(await person({ company: 'Cloud One', phone: '9712345001', utm_source: 'ig', utm_medium: 'paid', utm_campaign: 'cf-test', fbclid: 'abc' }));
await t('Sign-up → Google Form gets one answer with all 14 fields right', () => { const row = google.rows.find((r) => r[E.company] === 'Cloud One'); return (r1.status === 200 && r1.json.ok && r1.json.first === true && /^https:\/\/chat\.whatsapp\.com\//.test(r1.json.whatsapp) && row && row[E.id] === r1.json.id && row[E.phone] === '+919712345001' && row[E.event] === r1.json.event && row[E.utm_source] === 'ig' && row[E.utm_medium] === 'paid' && row[E.from_ad] === 'Yes' && row[E.times] === '1' && /IST|AM|PM/.test(row[E.registered])) || JSON.stringify([r1.status, row]); });
await t('A backup copy of the sign-up is kept (KV)', () => { const k = [...kv._map.keys()].find((x) => x.endsWith(':+919712345001')); return (k && JSON.parse(kv._map.get(k)).synced === true) || 'no backup'; });
await t('Same person again for the same Friday → no second row, counted on the backup', async () => { const n0 = google.rows.length; const r = await post(await person({ company: 'Cloud One', phone: '9712345001' })); const k = [...kv._map.keys()].find((x) => x.endsWith(':+919712345001')); return (r.json.ok && r.json.first === false && r.json.id === r1.json.id && google.rows.length === n0 && JSON.parse(kv._map.get(k)).times === 2) || JSON.stringify(r.json); });
await t('Robot-speed send (under 2.5 s) → "ok" but nothing sent, no WhatsApp link', async () => { const n0 = google.rows.length; const r = await post(await person({ t: await makeToken(SECRET, Date.now()) })); return (r.status === 200 && !r.json.whatsapp && google.rows.length === n0) || r.status; });
await t('Hidden trap field filled → nothing sent', async () => { const n0 = google.rows.length; const r = await post(await person({ rc_extra: 'spam' })); return (r.status === 200 && !r.json.whatsapp && google.rows.length === n0) || r.status; });
await t('No form code / wrong code → 409, page gets a fresh code and retries', async () => { const a = await post(await person({ t: '' })); const b = await post(await person({ t: '1796000000000.AAAAAAAAAAAAAAAAAAAAAAAA' })); return (a.status === 409 && a.json.code === 'stale' && b.status === 409) || a.status + ',' + b.status; });
await t('Post from another website → refused (403)', async () => { const r = await post(await person(), { Origin: 'https://evil.example' }); return r.status === 403 || r.status; });
await t('Missing or wrong fields → 400 with the reasons, nothing sent', async () => { const n0 = google.rows.length; const r = await post(await person({ phone: '12345', turnover: '' })); return (r.status === 400 && r.json.errors.phone && r.json.errors.turnover && google.rows.length === n0) || r.status; });
await t('Unknown content type → 415', async () => { const r = await post('name=x', { 'Content-Type': 'text/plain' }); return r.status === 415 || r.status; });
await t('Page script missing (plain form post) → sent, then straight to WhatsApp (303)', async () => { const b = new URLSearchParams(await person({ company: 'Cloud NoJS', phone: '9712345002' })).toString(); const r = await post(b, { 'Content-Type': 'application/x-www-form-urlencoded' }); return (r.status === 303 && /chat\.whatsapp\.com/.test(r.headers.get('location')) && google.rows.some((x) => x[E.company] === 'Cloud NoJS')) || r.status; });
await t('Google down → customer still gets in, sign-up kept and marked "to re-send"', async () => { google.down = true; const r = await post(await person({ company: 'Cloud Down', phone: '9712345003' })); google.down = false; const pend = [...kv._map.keys()].filter((k) => k.startsWith('p:')); return (r.status === 200 && r.json.ok && pend.length === 1) || r.status + ' pending=' + pend.length; });
await t('…and it reaches the sheet on the next visit, once (no duplicate)', async () => { await post(await person({ company: 'Cloud Later', phone: '9712345004' })); await sleep(50); const rows = google.rows.filter((x) => x[E.company] === 'Cloud Down'); return (rows.length === 1 && ![...kv._map.keys()].some((k) => k.startsWith('p:'))) || rows.length; });
await t('Formula typed in a field is sent as plain text', async () => { await post(await person({ company: '=HYPERLINK("x")', phone: '9712345005' })); const row = google.rows.find((x) => String(x[E.company]).includes('HYPERLINK')); return (row && row[E.company].charAt(0) === "'") || JSON.stringify(row); });
await t('Without the backup store, Google down → clear "try again" (never lost silently)', async () => { const s2 = await createServer({ FORM_SECRET: SECRET }); await new Promise((r) => s2.listen(0, '127.0.0.1', r)); google.down = true; const b2 = 'http://127.0.0.1:' + s2.address().port; const r = await realFetch(b2 + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: b2 }, body: JSON.stringify(await person({ phone: '9712345006' })) }); google.down = false; s2.close(); return r.status === 503 || r.status; });
await t('Sign-up lists match the website checks (fields, team sizes, turnover)', () => { const srv = fs.readFileSync(path.join(SITE, 'server.js'), 'utf8'); const lib = fs.readFileSync(path.join(SITE, 'lib', 'signup.mjs'), 'utf8'); const grab = (s, n) => (s.match(new RegExp('const ' + n + ' = (\\[[\\s\\S]*?\\]);')) || [])[1].replace(/\s+/g, ' '); return ['FIELDS', 'TEAM', 'TURNOVER'].every((k) => grab(srv, k) === grab(lib, k)) || 'lists differ'; });
await t('No secret in any file that gets published', () => { const all = []; const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => e.isDirectory() ? walk(path.join(d, e.name)) : /\.(html|js|mjs|css|json|txt)$|_headers/.test(e.name) && all.push(fs.readFileSync(path.join(d, e.name), 'utf8'))); walk(path.join(SITE, 'dist')); walk(path.join(SITE, 'functions')); walk(path.join(SITE, 'lib')); return !all.some((s) => s.includes(SECRET) || /admin-key|FORM_SECRET\s*=\s*['"]/.test(s)) || 'secret found'; });

server.close();
const fail = results.filter((r) => !r.ok).length;
console.log('\n' + (results.length - fail) + ' passed, ' + fail + ' failed, ' + results.length + ' total (free Cloudflare version).');
fs.writeFileSync(path.join(SITE, 'qa', 'CLOUDFLARE_TEST_RESULTS.md'), '# Free (Cloudflare) version: automatic test results\n\nRun: ' + new Date().toISOString() + '\n\n**' + (results.length - fail) + ' passed, ' + fail + ' failed**\n\n| ID | Test | Result | Detail |\n|---|---|---|---|\n' + results.map((r) => '| ' + r.id + ' | ' + r.name + ' | ' + (r.ok ? 'PASS' : 'FAIL') + ' | ' + r.detail.replace(/\|/g, '/').slice(0, 200) + ' |').join('\n') + '\n');
process.exit(fail ? 1 : 0);
