// Rich MBA - "1 Day Business Clarity" event page + sign-up store. No packages needed (Node 18+).
//
//   node Website/richmba-clarity/server.js          -> http://localhost:4360
//   Admin list of sign-ups                           -> http://localhost:4360/admin
//   Automatic tests                                  -> node Website/richmba-clarity/tests/run-tests.js
//
// Settings live in config.json (event date, old price, WhatsApp community link, video, member
// logos, member story videos, photos, Meta Pixel id, Google Sheet link). Edits are picked up
// without a restart.
// Sign-ups are saved in data/registrations.jsonl (one line per person per event) and every
// submission is also appended to data/registrations-log.jsonl (never rewritten = backup).
// Each new sign-up is also added to the company Google Sheet through its linked Google Form (config.json → googleForm).
//
// Protection for a public form, without CAPTCHA: hidden trap field, signed form code that also
// rejects robot-speed submits, same-site check, per-visitor limits, strict input checks, strict
// security headers (CSP without inline code, HSTS on HTTPS, no framing), small request limits.
//
// Environment (all optional):
//   PORT=4360            port to listen on
//   DATA_DIR=...         where sign-ups are stored (default ./data)  (or --data-dir=...)
//   ADMIN_KEY=...        admin password (default: generated once into data/admin-key.txt)
//   TRUST_PROXY=1        behind Caddy/Nginx/Load balancer: use X-Forwarded-For (right-most) / -Proto
//   HOST=...             address to listen on (default: all; 127.0.0.1 automatically when TRUST_PROXY=1)
//   SITE_CACHE=1         long-lived caching for /assets (turn on in production)
//   RC_TEST_MODE=1       test runner only: lets the Google Sheet copy go to a local fake sheet (and RC_NOW set the clock)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream');
const crypto = require('crypto');

const VERSION = '3.8.2'; // bump after any CSS/JS change so phones fetch the new files
const ROOT = __dirname;
const PORT = Number(process.env.PORT || process.env.SITE_PORT) || 4360;
const argDir = (process.argv.find((a) => a.startsWith('--data-dir=')) || '').slice(11);
const DATA_DIR = path.resolve(argDir || process.env.DATA_DIR || path.join(ROOT, 'data'));
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const CACHE_ASSETS = process.env.SITE_CACHE === '1';
const TEST_MODE = process.env.RC_TEST_MODE === '1';
const nowMs = () => (TEST_MODE && process.env.RC_NOW ? Number(process.env.RC_NOW) : Date.now());
const IST_MS = 330 * 60000; // India has no daylight saving, so a fixed +05:30 is exact

// ---- Form choices (single source of truth for the page AND the server check) -------------
const FIELDS = [
  'Manufacturing', 'Trading & Distribution', 'Retail / Shop', 'Textiles & Garments',
  'Construction & Real Estate', 'Hotels & Restaurants', 'Healthcare & Pharma', 'Education & Training',
  'IT & Software', 'Services & Consulting', 'Automobile & Spares', 'Agriculture & Food',
  'Transport & Logistics', 'Beauty & Wellness'
];
const TEAM = ['1–10', '11–50', '51–100', '101–200', '200+'];
const TURNOVER = ['Under ₹1 Cr', '₹1–5 Cr', '₹5–10 Cr', '₹10–50 Cr', '₹50 Cr+'];

// ---- Small helpers -------------------------------------------------------------------------
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const istParts = (ms) => { const d = new Date(ms + IST_MS); return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate(), wd: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes() }; };
const clock = (ms, withAmPm) => { const p = istParts(ms); const h12 = ((p.h + 11) % 12) + 1; return h12 + ':' + String(p.mi).padStart(2, '0') + (withAmPm ? (p.h < 12 ? ' AM' : ' PM') : ''); };
const istStamp = (iso) => { const p = istParts(Date.parse(iso)); return p.d + ' ' + MONTHS[p.mo] + ' ' + p.y + ', ' + clock(Date.parse(iso), true); };

// ---- Config (re-read when the file changes; a broken edit keeps the last good copy) -----------
let cfgCache = { mtime: 0, data: {} };
function config() {
  const file = path.join(ROOT, 'config.json');
  try {
    const st = fs.statSync(file);
    if (st.mtimeMs !== cfgCache.mtime) cfgCache = { mtime: st.mtimeMs, data: JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch (e) {
    console.error('[config] could not read config.json (' + e.message + '), keeping the last good settings');
    cfgCache.mtime = -1;
  }
  return cfgCache.data;
}

// Next event: config.eventStart if given, otherwise "this Friday 7 PM IST" (moves to next Friday when the session ends).
function currentEvent() {
  const cfg = config();
  const mins = Number(cfg.durationMinutes) > 0 ? Number(cfg.durationMinutes) : 60;
  let start = cfg.eventStart ? Date.parse(cfg.eventStart) : NaN;
  if (isNaN(start)) {
    const now = istParts(nowMs());
    let add = (5 - now.wd + 7) % 7;
    if (add === 0 && now.h * 60 + now.mi >= 19 * 60 + mins) add = 7; // after this Friday's session ends -> next Friday
    start = Date.UTC(now.y, now.mo, now.d + add, 19, 0) - IST_MS;
  }
  const end = start + mins * 60000;
  const p = istParts(start);
  return {
    start, end,
    key: p.y + '-' + String(p.mo + 1).padStart(2, '0') + '-' + String(p.d).padStart(2, '0'),
    dayName: DAYS[p.wd],
    label: DAYS[p.wd] + ', ' + p.d + ' ' + MONTHS[p.mo],
    day: p.d, mon: MONTHS[p.mo],
    startTime: clock(start, true),
    endTime: clock(end, true),
    timeLabel: clock(start, true) + ' IST' // only the start time (owner: no need to show the end)
  };
}

// ---- Storage (files are created readable by this user only) ---------------------------------
fs.mkdirSync(DATA_DIR, { recursive: true });
const FILE = path.join(DATA_DIR, 'registrations.jsonl');
const LOG = path.join(DATA_DIR, 'registrations-log.jsonl');
const PRIVATE = { mode: 0o600 };
let rows = [];
try {
  rows = fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
} catch (e) { /* first run */ }

function rewrite() {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', PRIVATE);
  fs.renameSync(tmp, FILE);
}
const TRACK_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'from_ad', 'source', 'referrer'];
function store(rec) {
  fs.appendFileSync(LOG, JSON.stringify(rec) + '\n', PRIVATE); // never rewritten: the permanent record of every submission
  const i = rows.findIndex((r) => r.phone === rec.phone && r.event === rec.event);
  if (i >= 0) { // same person, same event: update instead of a duplicate row
    const old = rows[i];
    const keep = {}; // the first ad that brought them stays, unless this visit came from a link of its own
    const ownLink = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'referrer'].some((k) => rec[k]);
    TRACK_KEYS.forEach((k) => { if (old[k] !== undefined && (!ownLink || !rec[k])) keep[k] = old[k]; });
    // updated in place, so a copy to the sheet that is already on its way still marks this same record as done
    Object.assign(old, rec, keep, { id: old.id, createdAt: old.createdAt, updatedAt: rec.createdAt, times: (old.times || 1) + 1,
      rev: (old.rev || 1) + 1, sync: old.sync && old.sync.s === 'synced' ? old.sync : { s: 'pending', tries: 0, next: 0 } });
    rewrite();
    return Object.assign({ first: false }, rows[i]);
  }
  rec.rev = 1; rec.sync = { s: 'pending', tries: 0, next: 0 };
  rows.push(rec);
  fs.appendFileSync(FILE, JSON.stringify(rec) + '\n', PRIVATE);
  return Object.assign({ first: true }, rec);
}

// Where the visitor came from, from what the link and browser told us (nothing is guessed beyond that).
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } }
function trafficSource(o, ownHost) {
  const s = String(o.utm_source || '').toLowerCase(), m = String(o.utm_medium || '').toLowerCase();
  const ref = hostOf(o.ref || ''); const own = String(ownHost || '').replace(/:\d+$/, '').replace(/^www\./, '').toLowerCase();
  const paid = /(^|[^a-z])(cpc|ppc|cpm|paid|ads?|paid_social|paidsocial|sponsored)([^a-z]|$)/.test(m);
  const ig = /^(ig|instagram)/.test(s) || /(^|\.)instagram\.com$/.test(ref);
  const fb = /^(fb|facebook|meta)/.test(s) || /(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(ref);
  if (ig) return paid ? 'Instagram ad' : (o.fbclid && !s ? 'Instagram (Meta link)' : 'Instagram');
  if (fb) return paid ? 'Facebook ad' : (o.fbclid && !s ? 'Facebook (Meta link)' : 'Facebook');
  if (s === 'an' || s === 'msg') return paid ? 'Meta ad (' + (s === 'an' ? 'Audience Network' : 'Messenger') + ')' : 'Meta (' + s + ')';
  if (o.fbclid) return 'Facebook / Instagram link';
  if (/whatsapp/.test(s) || /(^|\.)(whatsapp\.com|wa\.me)$/.test(ref)) return 'WhatsApp';
  if (s) return 'Campaign: ' + s.slice(0, 40);
  if (/(^|\.)google\./.test(ref)) return 'Google search';
  if (ref && ref !== own) return 'Website: ' + ref.slice(0, 60);
  return 'Direct';
}
function fromMetaAd(o) {
  const s = String(o.utm_source || '').toLowerCase(), m = String(o.utm_medium || '').toLowerCase();
  const metaSrc = /^(fb|facebook|ig|instagram|meta|an|msg)/.test(s);
  return (metaSrc && /(^|[^a-z])(cpc|ppc|cpm|paid|ads?|paid_social|paidsocial|sponsored)([^a-z]|$)/.test(m)) || (!!o.fbclid && (!s || metaSrc)) ? 'yes' : '';
}

// ---- Google Sheet copy through a Google Form ------------------------------------------------
// The company Google Form is linked to the company Google Sheet, so every form answer becomes a sheet row
// (Google's own feature: no script, no keys). For each NEW sign-up this server fills that form once.
// Every sign-up is saved on this server first (registrations.jsonl is the source of truth); it then waits
// in a queue (record.sync) until Google accepts the answer. The queue lives in the same file, so it
// survives restarts; failed tries are retried automatically with growing pauses.
// config.json → googleForm: { formResponse: ".../formResponse", fields: { id: "entry.123", ... }, sheetLink }
const FORM_URL_OK = TEST_MODE
  ? /^http:\/\/127\.0\.0\.1:\d+\/formResponse$/
  : /^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/formResponse$/;
const FORM_KEYS = ['id', 'registered', 'event', 'name', 'phone', 'company', 'field', 'teamSize', 'turnover', 'times', 'utm_source', 'utm_medium', 'utm_campaign', 'from_ad'];
function formCfg() {
  if (TEST_MODE && process.env.RC_FORM_URL) return { formResponse: process.env.RC_FORM_URL, fields: Object.fromEntries(FORM_KEYS.map((k, i) => [k, 'entry.' + (1000 + i)])), sheetLink: 'https://docs.google.com/spreadsheets/d/TEST/edit' };
  return config().googleForm || {};
}
const sheetOn = () => { const f = formCfg(); return FORM_URL_OK.test(String(f.formResponse || '')) && FORM_KEYS.every((k) => /^entry\.\d+$/.test(String((f.fields || {})[k] || ''))); };
const SHEET_BATCH = 20;
const SHEET_FAIL_AFTER = 6;   // tries before a record is shown as "failed" (it is still retried every hour)
const backoff = (tries) => (TEST_MODE ? 300 : [15, 60, 300, 900, 1800][tries - 1] * 1000 || 3600000);
let sheetStat = { lastOkAt: 0, lastError: '', lastErrorAt: 0 };
function sheetRow(r) {
  return {
    id: r.id, registered: istStamp(r.createdAt), event: r.event, name: r.name, phone: r.phone, company: r.company,
    field: r.field === 'Other' && r.fieldOther ? 'Other: ' + r.fieldOther : r.field, teamSize: r.teamSize, turnover: r.turnover || '',
    times: r.times || 1, utm_source: r.utm_source || '', utm_medium: r.utm_medium || '', utm_campaign: r.utm_campaign || '',
    from_ad: r.from_ad === 'yes' ? 'Yes' : 'No'
  };
}
const syncState = (r) => (r.sync && r.sync.s) || 'pending';
// one form answer = one sheet row
async function postForm(r) {
  const f = formCfg();
  const row = sheetRow(r); const body = new URLSearchParams();
  FORM_KEYS.forEach((k) => { const v = String(row[k] == null ? '' : row[k]); body.append(f.fields[k], /^[=+\-@]/.test(v) && k !== 'phone' ? "'" + v : v); });
  try {
    const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 30000);
    const res = await fetch(f.formResponse, { method: 'POST', redirect: 'manual', signal: ctrl.signal, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
    clearTimeout(timer);
    if (res.status === 200) return { ok: true };
    if (res.status >= 300 && res.status < 400) return { ok: false, error: 'The Google Form asks people to sign in. In the form: Settings → Responses → turn off "Restrict to users…".' };
    if (res.status === 400) return { ok: false, error: 'The Google Form refused the answer (a question may be missing, required with a wrong type, or the form is closed).' };
    return { ok: false, error: 'Google replied ' + res.status + (res.status === 429 ? ' (too many at once, will retry)' : '') };
  } catch (e) {
    return { ok: false, error: e.name === 'AbortError' ? 'Google did not answer within 30 seconds.' : 'Could not reach Google (' + String(e.message).slice(0, 80) + ').' };
  }
}
let syncBusy = false, syncTimer = null;
function kickSync(delay) { clearTimeout(syncTimer); syncTimer = setTimeout(() => { runSync().catch((e) => console.error('[sheet] ' + e.message)); }, delay || 0); }
async function runSync() {
  if (syncBusy || !sheetOn()) return;
  syncBusy = true;
  let again = 0;
  try {
    const now = Date.now();
    const due = rows.filter((r) => syncState(r) !== 'synced' && (!r.sync || !r.sync.next || r.sync.next <= now)).slice(0, SHEET_BATCH);
    if (!due.length) return;
    let ok = 0, err = '';
    for (const r of due) {
      const res = await postForm(r);
      const t = Date.now();
      if (res.ok) { r.sync = { s: 'synced', at: t }; ok++; sheetStat.lastOkAt = t; }
      else {
        const tries = ((r.sync && r.sync.tries) || 0) + 1;
        r.sync = { s: tries >= SHEET_FAIL_AFTER ? 'failed' : 'pending', tries, next: t + backoff(tries), err: res.error };
        err = res.error; sheetStat.lastError = err; sheetStat.lastErrorAt = t;
        if (!/sign in|refused/.test(err)) break; // Google unreachable: stop this round, the rest waits
      }
    }
    rewrite();
    if (err) console.error('[sheet] some sign-ups waiting: ' + err); // no personal details in the log
    if (ok) again = 200;
  } finally {
    syncBusy = false;
    const waiting = rows.filter((r) => syncState(r) !== 'synced');
    if (again && waiting.length) kickSync(again);
    else if (waiting.length) kickSync(Math.max(1000, Math.min(...waiting.map((r) => (r.sync && r.sync.next) || 0)) - Date.now()));
  }
}
function sheetCounts() {
  const c = { total: rows.length, synced: 0, pending: 0, failed: 0 };
  rows.forEach((r) => { c[syncState(r)]++; });
  return c;
}
setInterval(() => { if (rows.some((r) => syncState(r) !== 'synced')) kickSync(0); }, TEST_MODE ? 1000 : 60000).unref();

// ---- Daily backups of the sign-ups (data/backups, newest 30 kept) ------------------------------
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
function backupNow() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const p = istParts(Date.now());
  const name = 'signups-' + p.y + '-' + String(p.mo + 1).padStart(2, '0') + '-' + String(p.d).padStart(2, '0') + '.json.gz';
  const body = JSON.stringify({ at: new Date().toISOString(), version: VERSION, rows });
  fs.writeFileSync(path.join(BACKUP_DIR, name + '.tmp'), zlib.gzipSync(body), PRIVATE);
  fs.renameSync(path.join(BACKUP_DIR, name + '.tmp'), path.join(BACKUP_DIR, name));
  fs.readdirSync(BACKUP_DIR).filter((f) => /^signups-\d{4}-\d\d-\d\d\.json\.gz$/.test(f)).sort().reverse().slice(30)
    .forEach((f) => { try { fs.unlinkSync(path.join(BACKUP_DIR, f)); } catch (e) { /* ignore */ } });
  return name;
}
function lastBackup() { try { return fs.readdirSync(BACKUP_DIR).filter((f) => /^signups-.*\.json\.gz$/.test(f)).sort().pop() || ''; } catch (e) { return ''; } }
function backupIfDue() { try { const p = istParts(Date.now()); const today = 'signups-' + p.y + '-' + String(p.mo + 1).padStart(2, '0') + '-' + String(p.d).padStart(2, '0') + '.json.gz'; if (lastBackup() !== today) backupNow(); } catch (e) { console.error('[backup] ' + e.message); } }

// ---- Admin key, signed admin cookie, signed form code ----------------------------------------
function adminKey() {
  if (process.env.ADMIN_KEY) return process.env.ADMIN_KEY;
  const f = path.join(DATA_DIR, 'admin-key.txt');
  try { const k = fs.readFileSync(f, 'utf8').trim(); if (k) return k; } catch (e) { /* create below */ }
  const k = crypto.randomBytes(12).toString('base64url');
  fs.writeFileSync(f, k + '\n', PRIVATE);
  console.log('[admin] new admin password written to ' + f);
  return k;
}
const ADMIN_KEY = adminKey();
const SIGN_KEY = crypto.createHash('sha256').update('rc-session:' + ADMIN_KEY).digest();
const FORM_KEY = crypto.createHash('sha256').update('rc-form:' + ADMIN_KEY).digest();
const sign = (v) => crypto.createHmac('sha256', SIGN_KEY).update(v).digest('base64url');
const same = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function isAdmin(req) {
  const m = /(?:^|;\s*)rc_admin=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  return Number(exp) > Date.now() && same(sig, sign(exp));
}
// The page carries a signed time stamp. Robots that post without the page, or faster than a person
// could type, are refused. Old pages (days open) quietly get a fresh code.
const MIN_FILL_MS = TEST_MODE ? 300 : 2500;
const MAX_FORM_AGE = 3 * 86400000;
function formToken() { const ts = String(Date.now()); return ts + '.' + crypto.createHmac('sha256', FORM_KEY).update(ts).digest('base64url').slice(0, 24); }
function tokenProblem(t) {
  const [ts, sig] = String(t || '').split('.');
  if (!ts || !sig || !/^\d{12,14}$/.test(ts)) return 'missing';
  if (!same(sig, crypto.createHmac('sha256', FORM_KEY).update(ts).digest('base64url').slice(0, 24))) return 'bad';
  const age = Date.now() - Number(ts);
  if (age < MIN_FILL_MS) return 'fast';
  if (age > MAX_FORM_AGE) return 'stale';
  return '';
}
const isHttps = (req) => TRUST_PROXY ? /https/i.test(req.headers['x-forwarded-proto'] || '') : !!req.socket.encrypted;
// A POST must come from our own page: Origin (or, if a browser leaves it out, Referer) must be this site.
function fromOurPage(req, strict) {
  const src = req.headers.origin || req.headers.referer || '';
  if (!src) return !strict;
  try { return new URL(src).host === req.headers.host; } catch (e) { return false; }
}

// ---- Rate limits (memory) --------------------------------------------------------------------
const hits = new Map();
function limited(bucket, ip, max, windowMs) {
  const k = bucket + '|' + ip; const now = Date.now();
  const list = (hits.get(k) || []).filter((t) => now - t < windowMs);
  list.push(now); hits.set(k, list);
  return list.length > max;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some((t) => now - t < 3600000)) hits.delete(k); }, 600000).unref();
// Behind Caddy/Nginx the proxy appends the real visitor address at the END of X-Forwarded-For; anything before it
// can be typed in by the visitor, so only the right-most entry is trusted.
const ipOf = (req) => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean).pop()) || req.socket.remoteAddress || '?';

// ---- Validation --------------------------------------------------------------------------
function normalPhone(raw) {
  const s = String(raw || '').trim();
  if (s.length > 20 || /[^\d\s+\-().]/.test(s)) return null;
  const digits = s.replace(/\D/g, '');
  if (s.startsWith('+')) {
    if (digits.startsWith('91')) return /^91[6-9]\d{9}$/.test(digits) ? '+' + digits : null;
    return digits.length >= 8 && digits.length <= 15 ? '+' + digits : null;
  }
  if (/^[6-9]\d{9}$/.test(digits)) return '+91' + digits;
  if (/^0[6-9]\d{9}$/.test(digits)) return '+91' + digits.slice(1);
  if (/^91[6-9]\d{9}$/.test(digits)) return '+' + digits;
  if (/^00\d{8,15}$/.test(digits)) return '+' + digits.slice(2);
  return null;
}
function validate(b) {
  const errors = {};
  const out = {
    name: clean(b.name, 80), company: clean(b.company, 120), field: clean(b.field, 60),
    teamSize: clean(b.teamSize, 20), turnover: clean(b.turnover, 20)
  };
  if (out.name.length < 2 || !/\p{L}/u.test(out.name)) errors.name = 'Please enter your name.';
  const phone = normalPhone(b.phone);
  if (!phone) errors.phone = 'Please enter a valid WhatsApp number (10 digits).';
  if (out.company.length < 2) errors.company = 'Please enter your company name.';
  if (!FIELDS.includes(out.field)) errors.field = 'Please choose your business field.';
  if (!TEAM.includes(out.teamSize)) errors.teamSize = 'Please choose your total team members.';
  if (!TURNOVER.includes(out.turnover)) errors.turnover = 'Please choose your annual turnover.';
  out.phone = phone;
  return { errors, out };
}

// ---- HTTP helpers -------------------------------------------------------------------------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4'
};
function baseHeaders(req) {
  const h = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
  };
  if (isHttps(req)) h['Strict-Transport-Security'] = 'max-age=15552000';
  return h;
}
function csp(nonce) {
  return [
    "default-src 'self'",
    "script-src 'self'" + (nonce ? " 'nonce-" + nonce + "'" : '') + ' https://connect.facebook.net',
    "style-src 'self'",
    "img-src 'self' data: https://www.richmba.com https://www.facebook.com",
    "font-src 'self'",
    "connect-src 'self' https://www.facebook.com https://connect.facebook.net",
    'frame-src https://www.youtube-nocookie.com https://drive.google.com',
    "media-src 'self' https://www.richmba.com",
    "base-uri 'self'", "form-action 'self' https://chat.whatsapp.com https://wa.me", "frame-ancestors 'none'", "object-src 'none'"
  ].join('; ');
}
function reply(req, res, status, body, type, extra) {
  const headers = Object.assign({ 'Content-Type': type }, baseHeaders(req), extra || {});
  let buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
  if (/text|json|javascript|svg/.test(type) && buf.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    buf = zlib.gzipSync(buf, { level: 6 });
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
  }
  res.writeHead(status, headers);
  res.end(req.method === 'HEAD' ? undefined : buf);
}
const json = (req, res, status, obj) => reply(req, res, status, JSON.stringify(obj), TYPES['.json'], { 'Cache-Control': 'no-store' });
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const parts = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('too large')); req.destroy(); } else parts.push(c); });
    req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
    req.on('error', reject);
  });
}
// Videos are streamed in pieces (HTTP Range), which iPhones need to play MP4 at all.
function streamVideo(req, res, file, long) {
  const size = fs.statSync(file).size;
  const headers = Object.assign({ 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': long ? 'public, max-age=31536000, immutable' : 'public, max-age=3600' }, baseHeaders(req));
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || '').trim());
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : size - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : size - 1;
    if (start < 0) start = 0;
    if (end >= size) end = size - 1;
    if (start > end || start >= size) {
      res.writeHead(416, Object.assign({}, headers, { 'Content-Range': 'bytes */' + size }));
      return res.end();
    }
    res.writeHead(206, Object.assign({}, headers, { 'Content-Range': 'bytes ' + start + '-' + end + '/' + size, 'Content-Length': end - start + 1 }));
    if (req.method === 'HEAD') return res.end();
    return pipeline(fs.createReadStream(file, { start, end }), res, () => {});
  }
  res.writeHead(200, Object.assign({}, headers, { 'Content-Length': size }));
  if (req.method === 'HEAD') return res.end();
  return pipeline(fs.createReadStream(file), res, () => {});
}

// ---- Page rendering ------------------------------------------------------------------------
const tplCache = {};
function template(name) {
  const f = path.join(ROOT, name); const st = fs.statSync(f);
  if (!tplCache[name] || tplCache[name].mtime !== st.mtimeMs) tplCache[name] = { mtime: st.mtimeMs, text: fs.readFileSync(f, 'utf8') };
  return tplCache[name].text;
}
function videoKind(url) {
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return 'file';
  if (/youtu\.?be/.test(url)) return 'youtube';
  if (/drive\.google\.com/.test(url)) return 'drive';
  return 'link';
}
const PLAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
function renderPage(nonce) {
  const cfg = config(); const ev = currentEvent();
  const tel = String(cfg.contactPhone || '').replace(/[^\d+]/g, '');
  // member logos: two rows that scroll in opposite directions (each row repeated once for a seamless loop)
  const logos = (cfg.logos || []).filter((l) => l && l.src);
  const half = Math.ceil(logos.length / 2);
  const logoRow = (list, dir) => {
    if (!list.length) return '';
    const items = (hidden) => list.map((l) => {
      const w = Number(l.w) || 300, sm = smallCopy(l.src);
      const set = (sm ? sm + ' ' + Math.ceil(w / 2) + 'w, ' : '') + l.src + ' ' + w + 'w';
      return '<li' + (hidden ? ' aria-hidden="true"' : '') + '><img src="' + esc(l.src) + '" srcset="' + esc(set) + '" sizes="' + Math.min(104, Math.round(w * 42 / 170)) + 'px" class="' + (w < 230 ? 'lg-sq' : w < 430 ? 'lg-mid' : 'lg-wide') + '" alt="' + (hidden ? '' : esc(l.name)) + '" width="' + w + '" height="170" loading="lazy" decoding="async"></li>';
    }).join('');
    return '<div class="marquee ' + dir + '"><ul>' + items(false) + items(true) + '</ul></div>';
  };
  const logoHtml = logoRow(logos.slice(0, half), 'left') + logoRow(logos.slice(half), 'right');
  const storyCard = (t, i, copy) => {
    const title = t.name ? esc(t.name) : '<span class="stars5" aria-hidden="true">★★★★★</span>';
    const sm = smallCopy(t.thumb);
    const inner = '<img src="' + esc(t.thumb) + '" srcset="' + esc((sm ? sm + ' 240w, ' : '') + t.thumb + ' 360w') + '" sizes="140px" alt="" width="360" height="640" loading="lazy" decoding="async">' +
      '<span class="play">' + PLAY_SVG + '</span>' +
      (t.length ? '<span class="len">' + esc(t.length) + '</span>' : '') +
      '<span class="cap"><b>' + title + '</b>' + (t.business ? '<span>' + esc(t.business) + '</span>' : '') + (t.video ? '' : '<span class="soon">Video coming soon</span>') + '</span>';
    const hide = copy ? ' aria-hidden="true" tabindex="-1"' : '';
    return t.video
      ? '<a class="story" href="' + esc(t.video) + '" target="_blank" rel="noopener" data-video="' + videoKind(t.video) + '"' + (copy ? hide : ' aria-label="Play member story ' + (i + 1) + '"') + '>' + inner + '</a>'
      : '<div class="story"' + hide + '>' + inner + '</div>';
  };
  const storyList = (cfg.testimonials || []).filter((t) => t && t.thumb);
  // Instagram section (laid out like an Instagram feed block): the newest reels from config.json -> instagramFeed,
  // 6 per page (3 x 2) with arrows / swipe for the next page; tapping a reel opens the Rich MBA Instagram account
  const igFeed = cfg.instagramFeed || {};
  const igAccount = cfg.instagram || 'https://www.instagram.com/rich.mba/';
  const igTiles = (igFeed.reels || []).filter((r) => r && r.img).map((r, i) => {
    const sm = smallCopy(r.img);
    return '<a class="igt" href="' + esc(igAccount) + '" target="_blank" rel="noopener" aria-label="Open Rich MBA on Instagram (reel ' + (i + 1) + ')">' +
      '<img src="' + esc(r.img) + '" srcset="' + esc((sm ? sm + ' 240w, ' : '') + r.img + ' 360w') + '" sizes="(max-width: 480px) 33vw, 290px" alt="" width="360" height="640" loading="lazy" decoding="async">' +
      '<svg aria-hidden="true"><use href="#i-reel"/></svg></a>';
  });
  let igGrid = '';
  for (let k = 0; k < igTiles.length; k += 6) igGrid += '<div class="ig-page">' + igTiles.slice(k, k + 6).join('') + '</div>';
  const igHandle = (/instagram\.com\/([\w.]+)/.exec(cfg.instagram || '') || [])[1] || '';
  const storyHalf = Math.ceil(storyList.length / 2);
  const storyRow = (list, start, dir) => (list.length ? '<div class="vrow ' + dir + '"><div class="vtrack">' +
    list.map((t, k) => storyCard(t, start + k, false)).join('') + list.map((t, k) => storyCard(t, start + k, true)).join('') + '</div></div>' : '');
  const stories = storyRow(storyList.slice(0, storyHalf), 0, 'left') + storyRow(storyList.slice(storyHalf), storyHalf, 'right');
  const reviews = (cfg.reviews || []).filter((r) => r && r.text).map((r) =>
    '<figure class="review reveal"><div class="stars" aria-label="5 out of 5">★★★★★</div><blockquote>' + esc(r.text) + '</blockquote>' +
    '<figcaption><span class="ava" aria-hidden="true">' + esc((r.name || '?').trim().charAt(0).toUpperCase()) + '</span><b>' + esc(r.name || '') + '</b>' + (r.business ? '<span>' + esc(r.business) + '</span>' : '') + '</figcaption></figure>').join('');
  // photos the hero slideshow already downloads full-size are reused as they are (no second, smaller download)
  const tpl = template('index.html');
  const inHero = new Set([...tpl.matchAll(/class="hb on" src="([^"]+)"/g)].map((m) => m[1])
    .concat(((/data-more="([^"]*)"/.exec(tpl) || [])[1] || '').split(',').map((x) => x.split('|')[0]).filter(Boolean)));
  const photos = (cfg.photos || []).slice(0, 4).map((p) => {
    const w = Number(p.w) || 1024, h = Number(p.h) || 576, sm = inHero.has(p.src) ? '' : smallCopy(p.src), r = Math.max(1, w / h).toFixed(2);
    return '<figure class="ph reveal"><img src="' + esc(p.src) + '" srcset="' + esc((sm ? sm + ' 640w, ' : '') + p.src + ' ' + w + 'w') + '" sizes="(max-width: 480px) calc((50vw - 22px) * ' + r + '), ' + Math.round(218 * r) + 'px" alt="' + esc(p.alt) + '" width="' + w + '" height="' + h + '" loading="lazy" decoding="async"></figure>';
  }).join('');
  const count = rows.filter((r) => r.event === ev.key).length;
  const showCount = count >= (Number(cfg.showCountFrom) || Infinity);
  const hv = cfg.heroVideo || {};
  const site = String(cfg.siteUrl || '').replace(/\/$/, '');
  const opts = (list, suffix) => list.map((v) => '<option value="' + esc(v) + '">' + esc(v + (suffix || '')) + '</option>').join('');
  const values = {
    V: VERSION, NONCE: nonce, FORM_TOKEN: formToken(),
    START_ISO: new Date(ev.start).toISOString(), END_ISO: new Date(ev.end).toISOString(), EVENT_KEY: ev.key,
    DATE_LABEL: ev.label, DATE_DAY: ev.day, DATE_MON: ev.mon, DAY_NAME: ev.dayName, DAY_SHORT: ev.dayName.slice(0, 3), TIME_LABEL: ev.timeLabel, START_TIME: ev.startTime, END_TIME: ev.endTime,
    PRICE_OLD: cfg.priceOld || '1,499', PIXEL_ID: String(cfg.metaPixelId || '').replace(/\D/g, ''),
    CONTACT_PHONE: cfg.contactPhone || '', CONTACT_TEL: tel, CONTACT_WA: tel.replace('+', ''), INSTAGRAM: cfg.instagram || '', IG_HANDLE: igHandle, IG_POSTS: igFeed.posts || '', IG_FOLLOWERS: igFeed.followers || '', IG_FOLLOWING: igFeed.following || '',
    HERO_VIDEO: hv.src || '', HERO_PREVIEW: hv.preview || hv.src || '', HERO_POSTER: hv.poster || '',
    OG_IMAGE: (site || '') + '/og-image.jpg', OG_URL: site ? site + '/' : '', YEAR: String(istParts(Date.now()).y)
  };
  const raw = {
    LOGOS: logoHtml, LOGOS_HIDDEN: logoHtml ? '' : ' hidden',
    STORIES: stories, STORIES_HIDDEN: stories ? '' : ' hidden',
    IG_GRID: igGrid, IG_HIDDEN: igGrid && igHandle ? '' : ' hidden', IG_MORE_HIDDEN: igTiles.length > 6 ? '' : ' hidden',
    REVIEWS: reviews, REVIEWS_HIDDEN: reviews ? '' : ' hidden',
    PHOTOS: photos,
    HEADER_PILL: showCount ? '<b>' + count + '</b> registered' : 'Live on Zoom',
    VIDEO_HIDDEN: hv.src ? '' : ' hidden',
    FIELD_OPTIONS: opts(FIELDS), TEAM_OPTIONS: opts(TEAM, ' people'), TURNOVER_OPTIONS: opts(TURNOVER)
  };
  return template('index.html').replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => (k in raw ? raw[k] : k in values ? esc(values[k]) : m));
}

// ---- Admin pages (same layout as the Meshines dashboards: left menu, settings bottom-left) ----
function csvCell(v) {
  if (v && typeof v === 'object' && 'raw' in v) return '"' + String(v.raw).replace(/"/g, '""') + '"';
  let s = String(v == null ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop Excel from running it as a formula
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function pickRows(eventKey) {
  return rows.filter((r) => eventKey === 'all' || r.event === eventKey).slice().sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
}
const ICON = {
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0-5-5m5 5 5-5M4 19h16"/></svg>',
  sheet: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/></svg>',
  page: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7M21 3l-9 9M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  palette: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5C21 6.6 17 3 12 3Z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15.5" cy="7.5" r="1"/></svg>',
  out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>',
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>'
};
function adminShell(title, bodyClass, inner) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">' +
    '<title>' + esc(title) + '</title><link rel="icon" href="/favicon.svg" type="image/svg+xml">' +
    '<script src="/assets/js/admin-theme.js?v=' + VERSION + '"></script><link rel="stylesheet" href="/assets/css/admin.css?v=' + VERSION + '"></head>' +
    '<body class="' + bodyClass + '">' + inner + '<script src="/assets/js/admin.js?v=' + VERSION + '" defer></script></body></html>';
}
const THEME_POP = '<div class="theme-pop" id="themePop" hidden role="dialog" aria-label="Colours and theme">' +
  '<p class="tp-h">Theme</p><div class="tp-modes"><button type="button" data-mode="light">Light</button><button type="button" data-mode="dark">Dark</button></div>' +
  '<p class="tp-h">Colour</p><div class="tp-sw">' +
  [['navy', 'Navy'], ['blue', 'Blue'], ['green', 'Green'], ['maroon', 'Maroon'], ['gold', 'Gold']].map(([k, n]) => '<button type="button" class="sw sw-' + k + '" data-accent="' + k + '" aria-label="' + n + '" title="' + n + '"></button>').join('') +
  '</div></div>';
function adminLogin(msg) {
  return adminShell('Admin · Business Clarity', 'login',
    '<form method="post" action="/admin/login" class="box"><img class="lg lg-dark" src="/assets/img/logo-en-white-320.webp" srcset="/assets/img/logo-en-white-320.webp 320w, /assets/img/logo-en-white-640.webp 640w" sizes="160px" width="160" height="40" alt="Rich MBA"><img class="lg lg-light" src="/assets/img/logo-en-navy-320.webp" srcset="/assets/img/logo-en-navy-320.webp 320w, /assets/img/logo-en-navy-640.webp 640w" sizes="160px" width="160" height="40" alt="">' +
    '<h1>Business Clarity sign-ups</h1>' + (msg ? '<p class="msg">' + esc(msg) + '</p>' : '') +
    '<label for="k">Admin password</label><input id="k" name="key" type="password" autocomplete="current-password" required autofocus><button class="btn">Open list</button></form>');
}
function adminPage(eventKey, note) {
  const cfg = config(); const ev = currentEvent();
  const keys = Array.from(new Set(rows.map((r) => r.event).concat(ev.key))).sort().reverse();
  const list = pickRows(eventKey);
  const today = istParts(Date.now()); const todayKey = today.y + '-' + today.mo + '-' + today.d;
  const todayCount = list.filter((r) => { const p = istParts(Date.parse(r.createdAt)); return p.y + '-' + p.mo + '-' + p.d === todayKey; }).length;
  const fromAds = list.filter((r) => r.from_ad === 'yes' || /facebook|instagram|fb|ig|meta/i.test(r.utm_source || '')).length;
  const label = (k) => { const p = istParts(Date.parse(k + 'T12:00:00+05:30')); return DAYS[p.wd].slice(0, 3) + ', ' + p.d + ' ' + MONTHS[p.mo] + ' ' + p.y; };
  const link = cfg.whatsappCommunity || '';
  const cards = list.map((r) => {
    const first = r.name.split(' ')[0];
    const msg = 'Hi ' + first + ', thank you for registering for Rich MBA – 1 Day Business Clarity (' + label(r.event) + ', ' + ev.startTime + ' IST, live on Zoom). Please join our WhatsApp community to get the Zoom link: ' + link;
    const digits = r.phone.replace(/\D/g, '');
    return '<li class="row" data-q="' + esc((r.name + ' ' + r.company + ' ' + r.phone + ' ' + r.field).toLowerCase()) + '" data-phone="' + esc(r.phone) + '">' +
      '<div class="who"><span class="av" aria-hidden="true">' + esc(r.name.charAt(0).toUpperCase()) + '</span><div><b>' + esc(r.name) + '</b><span>' + esc(r.company) + '</span></div></div>' +
      '<div class="tags"><span>' + esc(r.field === 'Other' && r.fieldOther ? 'Other: ' + r.fieldOther : r.field) + '</span><span>Team ' + esc(r.teamSize) + '</span>' + (r.turnover ? '<span>' + esc(r.turnover) + '</span>' : '') + (r.times > 1 ? '<span class="rep">Registered ' + r.times + '×</span>' : '') + '</div>' +
      '<div class="meta"><span class="ph">' + esc(r.phone) + '</span><span>' + esc(istStamp(r.createdAt)) + (r.utm_source ? ' · ' + esc(r.utm_source) : '') + '</span></div>' +
      '<div class="act"><a class="wa" href="https://wa.me/' + digits + '?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener">WhatsApp</a><a href="tel:' + esc(r.phone) + '">Call</a></div></li>';
  }).join('');
  const opts = '<option value="all"' + (eventKey === 'all' ? ' selected' : '') + '>All events</option>' + keys.map((k) => '<option value="' + k + '"' + (k === eventKey ? ' selected' : '') + '>' + label(k) + (k === ev.key ? ' (next)' : '') + '</option>').join('');
  const exportHref = '/admin/export.csv?event=' + encodeURIComponent(eventKey);
  const sc = sheetCounts();
  const when = (ms) => (ms ? istStamp(new Date(ms).toISOString()) : 'not yet since the last restart');
  const fc = formCfg();
  const light = !sheetOn() ? 'red' : (sc.pending || sc.failed) ? 'orange' : 'green';
  const stateText = !sheetOn() ? 'not switched on yet' : light === 'green' ? 'every sign-up is in the sheet' : (sc.pending + sc.failed) + ' sign-up(s) waiting, retried automatically';
  const btn = (act, label, ghost) => '<form method="post" action="/admin/sheet/' + act + '"><button class="btn' + (ghost ? ' ghost' : '') + '">' + label + '</button></form>';
  const sheet = '<div class="panel gs"><div class="gs-head"><span class="dot ' + light + '" aria-hidden="true"></span><div><b>Google Sheet: ' + esc(stateText) + '</b>' +
      '<span>Each new sign-up is saved here first, then added to the company Google Sheet through the Google Form.</span></div></div>' +
    '<dl class="gs-nums"><div><dt>Registrations</dt><dd>' + sc.total + '</dd></div><div><dt>In the sheet</dt><dd class="g">' + sc.synced + '</dd></div><div><dt>Waiting</dt><dd class="o">' + sc.pending + '</dd></div><div><dt>Failed</dt><dd class="r">' + sc.failed + '</dd></div></dl>' +
    '<p class="gs-meta">Last added: ' + esc(when(sheetStat.lastOkAt)) + (sheetStat.lastError && sheetStat.lastErrorAt > sheetStat.lastOkAt ? '<br><span class="err">Last problem (' + esc(when(sheetStat.lastErrorAt)) + '): ' + esc(sheetStat.lastError) + '</span>' : '') +
    '<br>Daily backup: ' + esc(lastBackup() || 'none yet') + '</p>' +
    '<div class="gs-btns">' + (sheetOn() ? btn('sync', 'Sync now') + btn('retry', 'Retry failed', true) : '') +
      (/^https:\/\/docs\.google\.com\//.test(String(fc.sheetLink || '')) ? '<a class="btn ghost" href="' + esc(fc.sheetLink) + '" target="_blank" rel="noopener">Open Google Sheet</a>' : '') + '</div></div>';
  const side = '<nav class="side" id="side" aria-label="Main">' +
    '<a class="side-logo" href="/admin"><img class="lg lg-light" src="/assets/img/logo-en-navy-320.webp" srcset="/assets/img/logo-en-navy-320.webp 320w, /assets/img/logo-en-navy-640.webp 640w" sizes="150px" width="150" height="38" alt="Rich MBA"><img class="lg lg-dark" src="/assets/img/logo-en-white-320.webp" srcset="/assets/img/logo-en-white-320.webp 320w, /assets/img/logo-en-white-640.webp 640w" sizes="150px" width="150" height="38" alt=""></a>' +
    '<div class="side-nav"><div class="grp">Business Clarity</div>' +
    '<a href="/admin" class="on">' + ICON.list + '<span>Sign-ups</span></a>' +
    '<a href="' + exportHref + '">' + ICON.down + '<span>Download Excel</span></a>' +
    '<a href="#sheet">' + ICON.sheet + '<span>Google Sheet</span></a>' +
    '<a href="/" target="_blank" rel="noopener">' + ICON.page + '<span>Open event page</span></a>' +
    '<div class="nav-sep" aria-hidden="true"></div>' +
    '<button type="button" class="navbtn" id="setBtn">' + ICON.gear + '<span>Settings</span></button></div>' +
    '<div class="me-card"><span class="avatar">RM</span><span class="me-text"><b>Rich MBA Team</b><span>Sign-up admin</span></span>' +
    '<button class="iconbtn" id="themeBtn" type="button" aria-label="Colours and theme" aria-controls="themePop">' + ICON.palette + '</button>' +
    '<form method="post" action="/admin/logout"><button class="iconbtn" aria-label="Sign out" title="Sign out">' + ICON.out + '</button></form></div>' +
    THEME_POP + '</nav>';
  const top = '<header class="top"><button class="iconbtn" id="menuBtn" type="button" aria-label="Menu" aria-controls="side">' + ICON.menu + '</button>' +
    '<img class="lg lg-light" src="/assets/img/logo-en-navy-320.webp" srcset="/assets/img/logo-en-navy-320.webp 320w, /assets/img/logo-en-navy-640.webp 640w" sizes="112px" width="112" height="28" alt="Rich MBA"><img class="lg lg-dark" src="/assets/img/logo-en-white-320.webp" srcset="/assets/img/logo-en-white-320.webp 320w, /assets/img/logo-en-white-640.webp 640w" sizes="112px" width="112" height="28" alt=""></header>';
  const main = '<main class="main"><div class="page-head"><div><h1>Business Clarity sign-ups</h1><p>Next session: ' + esc(ev.label) + ' · ' + esc(ev.timeLabel) + ' · Zoom</p></div>' +
    '<form class="filters" method="get" action="/admin"><label class="sr" for="ev">Event</label><select name="event" id="ev">' + opts + '</select><noscript><button class="btn">Show</button></noscript></form></div>' +
    (note ? '<p class="note">' + esc(note) + '</p>' : '') +
    '<div class="stats"><div class="stat"><span>Registered</span><b>' + list.length + '</b></div><div class="stat"><span>Today</span><b>' + todayCount + '</b></div><div class="stat"><span>From Meta ads</span><b>' + fromAds + '</b></div><div class="stat"><span>All events</span><b>' + rows.length + '</b></div></div>' +
    '<div id="sheet">' + sheet + '</div>' +
    '<div class="tools"><input type="search" id="q" placeholder="Search name, company, phone" aria-label="Search"><a class="btn" href="' + exportHref + '">' + ICON.down + 'Download Excel</a><button class="btn ghost" id="copy" type="button">Copy numbers</button></div>' +
    (list.length ? '<ul class="list" id="list">' + cards + '</ul><p class="empty" id="noHit" hidden>No sign-ups match your search.</p>' : '<p class="empty">No sign-ups yet for this event.</p>') +
    '</main><div class="scrim" id="scrim" hidden></div>';
  return adminShell('Sign-ups · Business Clarity', 'adm', side + top + main);
}

// Privacy notice (linked under the form and in the footer)
function privacyPage() {
  const cfg = config();
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Privacy · Rich MBA Business Clarity</title>' +
    '<link rel="stylesheet" href="/assets/css/site.css?v=' + VERSION + '"></head><body class="legal"><main><p><a href="/">← Back to Business Clarity</a></p><h1>Privacy notice</h1>' +
    '<p>When you reserve a seat for the free Rich MBA (Meshines Business Arivagam) 1 Day Business Clarity session, we collect your name, WhatsApp number, company name, business field, team size and annual turnover. We also note which link or advertisement brought you to this page (for example a Facebook or Instagram ad).</p>' +
    '<h2>Why we use it</h2><ul><li>To reserve your seat and share the Zoom link with you through our WhatsApp community.</li><li>To contact you on WhatsApp or by phone about this session and other Rich MBA programmes.</li><li>To understand which advertisements work, so we can improve them.</li></ul>' +
    '<h2>Who can see it</h2><p>Only the Rich MBA team. Your details are stored on our own server and copied to our company Google Sheet, which is not public. We do not sell or rent your details to anyone.</p>' +
    '<h2>Advertising cookies</h2><p>This page may use the Meta Pixel to measure our Facebook and Instagram advertisements. It does not receive your name or number from this form.</p>' +
    '<h2>Your choice</h2><p>To see, correct or remove your details, or to stop messages, contact us on WhatsApp or call ' + esc(cfg.contactPhone || '') + '. You can also leave the WhatsApp community at any time.</p></main></body></html>';
}

// "Join the WhatsApp group" page (/join). The thank-you button of the Meta instant form links here,
// because Meta does not allow chat.whatsapp.com links inside instant forms. No script, no form, not indexed.
function joinPage() {
  const cfg = config();
  const link = /^https:\/\/(chat\.whatsapp\.com|wa\.me)\//.test(String(cfg.whatsappCommunity || '')) ? cfg.whatsappCommunity : '/';
  return '<!doctype html><html lang="ta"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">' +
    '<title>Join the Rich MBA WhatsApp group</title><link rel="stylesheet" href="/assets/css/site.css?v=' + VERSION + '"></head>' +
    '<body class="legal join"><main><div class="tick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>' +
    '<h1>நன்றி! கடைசி step: WhatsApp group-ல join பண்ணுங்க</h1>' +
    '<p>இது Rich MBA – Tamil Nadu Business Owners WhatsApp group. Business growth &amp; scaling-க்கு practical guidance, FREE live events, Zoom sessions எல்லாமே இந்த group-ல தான் share பண்ணுவோம். கீழே உள்ள button-ஐ click பண்ணுங்க 👇</p>' +
    '<a class="wa" href="' + esc(link) + '" rel="noopener">Join WhatsApp Group</a>' +
    '<div class="wa-pc"><img src="/assets/img/wa-qr.svg" width="184" height="184" alt="QR code to join the Rich MBA WhatsApp group"><p>On a laptop? Scan this with your phone.</p></div>' +
    '<p><a href="/">← Business Clarity event page</a></p></main></body></html>';
}

// Plain page for visitors whose page script did not load (the form then posts normally).
function noScriptPage(req, res, status, msg) {
  return reply(req, res, status, '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">' +
    '<title>Business Clarity</title><link rel="stylesheet" href="/assets/css/site.css?v=' + VERSION + '"></head><body class="nf"><div><p>' + esc(msg) + '</p><p><a href="/#register">Back to the event page</a></p></div></body></html>',
    TYPES['.html'], { 'Cache-Control': 'no-store', 'Content-Security-Policy': csp('') });
}

// Small phone copy of a picture (<name>-sm.webp, made by tools/make-image-sizes.py), or '' if there is none.
function smallCopy(src) {
  const m = /^(\/assets\/media\/[\w\/-]+)\.webp$/.exec(String(src || ''));
  if (!m) return '';
  try { return fs.statSync(path.join(ROOT, m[1] + '-sm.webp')).isFile() ? m[1] + '-sm.webp' : ''; } catch (e) { return ''; }
}

// ---- Router ----------------------------------------------------------------------------------
const STATIC_ROOT_FILES = new Set(['/favicon.svg', '/og-image.jpg', '/robots.txt']);
const ADMIN_CSP = csp('');

async function handle(req, res) {
  let url, p;
  try { url = new URL(req.url, 'http://x'); p = decodeURIComponent(url.pathname); } catch (e) { return reply(req, res, 400, 'Bad request', TYPES['.txt']); }
  const method = req.method;

  if (p === '/' && (method === 'GET' || method === 'HEAD')) {
    const nonce = crypto.randomBytes(16).toString('base64');
    return reply(req, res, 200, renderPage(nonce), TYPES['.html'], { 'Cache-Control': 'no-store', 'Content-Security-Policy': csp(nonce) });
  }

  if (p === '/api/token') {
    if (method !== 'GET') return json(req, res, 405, { ok: false, message: 'Use GET.' });
    return json(req, res, 200, { ok: true, t: formToken() });
  }

  if (p === '/api/register') {
    if (method !== 'POST') return json(req, res, 405, { ok: false, message: 'Use POST.' });
    const ctype = String(req.headers['content-type'] || '');
    const plain = /^application\/x-www-form-urlencoded\b/i.test(ctype); // page script did not load: normal form post
    const fail = (status, msg, extra) => (plain ? noScriptPage(req, res, status, msg) : json(req, res, status, Object.assign({ ok: false, message: msg }, extra || {})));
    if (!fromOurPage(req, true)) return fail(403, 'Please register from the event page.');
    if (!plain && !/^application\/json\b/i.test(ctype)) return fail(415, 'Please register from the event page.');
    const ip = ipOf(req);
    // generous: many Indian mobile users share one public IP (carrier NAT); the other checks stop robots
    if (limited('reg', ip, 40, 10 * 60000)) return fail(429, 'Too many tries. Please wait a few minutes and try again.');
    let body;
    try {
      const raw = await readBody(req, 8000);
      body = plain ? Object.fromEntries(new URLSearchParams(raw)) : JSON.parse(raw);
    } catch (e) { return fail(400, plain ? 'Something was wrong with the form. Please go back, refresh and try again.' : 'Something was wrong with the form. Please refresh and try again.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'Something was wrong with the form.');
    const cfg = config(); const ev = currentEvent();
    const tp = tokenProblem(body.t);
    // robots (hidden trap field filled, or faster than a person can type): say "ok", save nothing, give no link
    if (body.rc_extra || body.website || tp === 'fast') return plain ? noScriptPage(req, res, 200, 'Thank you.') : json(req, res, 200, { ok: true, id: 'x', event: ev.key });
    // page open for days, or a code from before a password change: the page gets a fresh code and retries
    if (tp === 'stale' || tp === 'bad') return fail(409, plain ? 'The page was open for a long time. Please go back, refresh the page and try again.' : 'The page was open for a long time. Please try again.', { code: 'stale' });
    if (tp) return fail(400, plain ? 'Please go back, refresh the page and try again.' : 'Please refresh the page and try again.');
    const { errors, out } = validate(body);
    if (Object.keys(errors).length) return plain ? noScriptPage(req, res, 400, 'Please go back and check: ' + Object.values(errors).join(' ')) : json(req, res, 400, { ok: false, errors });
    const now = new Date().toISOString();
    const rec = Object.assign({ id: crypto.randomBytes(6).toString('hex'), event: ev.key, createdAt: now }, out, {
      utm_source: clean(body.utm_source, 60), utm_medium: clean(body.utm_medium, 60), utm_campaign: clean(body.utm_campaign, 100),
      utm_content: clean(body.utm_content, 100), utm_term: clean(body.utm_term, 100),
      fbclid: /^[\w.-]{1,250}$/.test(String(body.fbclid || '')) && body.fbclid !== '1' ? String(body.fbclid) : '', referrer: clean(body.ref, 200)
    });
    rec.from_ad = fromMetaAd({ utm_source: rec.utm_source, utm_medium: rec.utm_medium, fbclid: body.fbclid ? 1 : 0 });
    rec.source = trafficSource({ utm_source: rec.utm_source, utm_medium: rec.utm_medium, fbclid: body.fbclid ? 1 : 0, ref: rec.referrer }, req.headers.host);
    const saved = store(rec);
    console.log('[signup] ' + now + ' event ' + ev.key + ' total ' + rows.filter((r) => r.event === ev.key).length); // counts only, no personal details
    kickSync(0); // copy to the Google Sheet in the background (never slows the visitor; retried until it is there)
    if (plain) { // no script: go straight to the WhatsApp community, same as the one-tap flow
      const link = String(cfg.whatsappCommunity || '');
      if (/^https:\/\/(chat\.whatsapp\.com|wa\.me)\//.test(link)) { res.writeHead(303, Object.assign(baseHeaders(req), { Location: link, 'Cache-Control': 'no-store' })); return res.end(); }
      return noScriptPage(req, res, 200, 'Your seat is saved. The Zoom link will be shared in the Rich MBA WhatsApp community.');
    }
    return json(req, res, 200, { ok: true, id: saved.id, first: saved.first, whatsapp: cfg.whatsappCommunity, event: ev.key, name: saved.name.split(' ')[0] });
  }

  if (p === '/api/event') return json(req, res, 200, (() => { const ev = currentEvent(); return { key: ev.key, start: new Date(ev.start).toISOString(), end: new Date(ev.end).toISOString(), label: ev.label, time: ev.timeLabel }; })());
  if (p === '/privacy' && (method === 'GET' || method === 'HEAD')) return reply(req, res, 200, privacyPage(), TYPES['.html'], { 'Cache-Control': 'no-cache', 'Content-Security-Policy': csp('') });
  if (p === '/join' && (method === 'GET' || method === 'HEAD')) return reply(req, res, 200, joinPage(), TYPES['.html'], { 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex', 'Content-Security-Policy': csp('') });
  if (p === '/healthz') return reply(req, res, 200, 'ok', TYPES['.txt'], { 'Cache-Control': 'no-store' });

  // admin
  const adminHeaders = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Content-Security-Policy': ADMIN_CSP };
  if (p === '/admin/login' && method === 'POST') {
    if (!fromOurPage(req, false)) return reply(req, res, 403, adminLogin('Please sign in from this page.'), TYPES['.html'], adminHeaders);
    const ip = ipOf(req);
    if (limited('login', ip, 8, 15 * 60000)) return reply(req, res, 429, adminLogin('Too many tries. Wait 15 minutes.'), TYPES['.html'], adminHeaders);
    const params = new URLSearchParams(await readBody(req, 2000).catch(() => ''));
    if (!same(params.get('key') || '', ADMIN_KEY)) return reply(req, res, 401, adminLogin('Wrong password.'), TYPES['.html'], adminHeaders);
    const exp = String(Date.now() + 12 * 3600000);
    res.writeHead(303, Object.assign(baseHeaders(req), { Location: '/admin', 'Set-Cookie': 'rc_admin=' + exp + '.' + sign(exp) + '; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=43200' + (isHttps(req) ? '; Secure' : ''), 'Cache-Control': 'no-store' }));
    return res.end();
  }
  if (p === '/admin/logout' && method === 'POST') {
    res.writeHead(303, Object.assign(baseHeaders(req), { Location: '/admin', 'Set-Cookie': 'rc_admin=; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=0' + (isHttps(req) ? '; Secure' : ''), 'Cache-Control': 'no-store' }));
    return res.end();
  }
  if (p.startsWith('/admin/sheet/') && method === 'POST') {
    if (!isAdmin(req) || !fromOurPage(req, false)) { res.writeHead(303, { Location: '/admin' }); return res.end(); }
    const act = p.slice(13); let note = '';
    if (!sheetOn()) note = 'The Google Sheet copy is not switched on yet.';
    else if (act === 'sync') {
      rows.forEach((x) => { if (syncState(x) === 'pending' && x.sync) x.sync.next = 0; });
      await runSync(); const c = sheetCounts();
      note = c.pending || c.failed ? 'Sync tried: ' + c.synced + ' in the sheet, ' + (c.pending + c.failed) + ' still waiting' + (sheetStat.lastError ? ' (' + sheetStat.lastError + ')' : '') + '.' : 'All ' + c.synced + ' sign-ups are in the Google Sheet.';
    } else if (act === 'retry') {
      let n = 0; rows.forEach((x) => { if (syncState(x) === 'failed') { x.sync = { s: 'pending', tries: 0, next: 0 }; n++; } });
      if (n) rewrite(); await runSync(); const c = sheetCounts();
      note = n ? 'Retried ' + n + ' failed sign-up(s): ' + c.synced + ' now in the sheet, ' + (c.pending + c.failed) + ' still waiting.' : 'No failed sign-ups to retry.';
    } else { res.writeHead(303, { Location: '/admin' }); return res.end(); }
    return reply(req, res, 200, adminPage(currentEvent().key, note), TYPES['.html'], adminHeaders);
  }
  if (p === '/admin' || p === '/admin/') {
    if (method !== 'GET' && method !== 'HEAD') return reply(req, res, 405, 'Method not allowed', TYPES['.txt']);
    if (!isAdmin(req)) return reply(req, res, 200, adminLogin(''), TYPES['.html'], adminHeaders);
    const ev = url.searchParams.get('event') || currentEvent().key;
    return reply(req, res, 200, adminPage(/^\d{4}-\d{2}-\d{2}$/.test(ev) ? ev : 'all', ''), TYPES['.html'], adminHeaders);
  }
  if (p === '/admin/export.csv') {
    if (!isAdmin(req)) { res.writeHead(303, { Location: '/admin' }); return res.end(); }
    const ev = url.searchParams.get('event') || 'all';
    const key = /^\d{4}-\d{2}-\d{2}$/.test(ev) ? ev : 'all';
    const list = pickRows(key);
    const head = ['Registered (IST)', 'Event date', 'Name', 'WhatsApp', 'Company', 'Business field', 'Team size', 'Turnover', 'Times registered', 'UTM source', 'UTM campaign', 'UTM content', 'From Meta ad'];
    // phone as ="+91..." so Excel keeps the + and all digits (value is already checked to be + and digits only)
    const lines = [head].concat(list.map((r) => [istStamp(r.createdAt), r.event, r.name, { raw: '="' + r.phone.replace(/[^\d+]/g, '') + '"' }, r.company, r.field === 'Other' && r.fieldOther ? 'Other: ' + r.fieldOther : r.field, r.teamSize, r.turnover, r.times || 1, r.utm_source, r.utm_campaign, r.utm_content, r.from_ad]));
    const csv = '﻿' + lines.map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n';
    return reply(req, res, 200, csv, 'text/csv; charset=utf-8', { 'Cache-Control': 'no-store', 'Content-Disposition': 'attachment; filename="business-clarity-' + key + '.csv"' });
  }

  // static files: /assets/* and a few root files only
  if (method === 'GET' || method === 'HEAD') {
    if (p.startsWith('/assets/') || STATIC_ROOT_FILES.has(p)) {
      const file = path.normalize(path.join(ROOT, p));
      if (file.startsWith(path.join(ROOT, 'assets') + path.sep) || STATIC_ROOT_FILES.has(p)) {
        if (fs.existsSync(file) && fs.statSync(file).isFile()) {
          const ext = path.extname(file).toLowerCase();
          const long = CACHE_ASSETS && p.startsWith('/assets/');
          if (ext === '.mp4') return streamVideo(req, res, file, long);
          return reply(req, res, 200, fs.readFileSync(file), TYPES[ext] || 'application/octet-stream', { 'Cache-Control': long ? 'public, max-age=31536000, immutable' : 'no-cache' });
        }
      }
    }
  }
  return reply(req, res, 404, '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found</title><link rel="stylesheet" href="/assets/css/site.css?v=' + VERSION + '"><body class="nf"><div><h1>Page not found</h1><p><a href="/">Go to Business Clarity</a></p></div>', TYPES['.html'], { 'Content-Security-Policy': csp('') });
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    console.error('[error]', e && e.stack || e);
    if (!res.headersSent) json(req, res, 500, { ok: false, message: 'Server problem. Please try again in a minute.' });
  });
});
server.requestTimeout = 30000;   // slow or stuck requests are dropped
server.headersTimeout = 20000;
server.keepAliveTimeout = 5000;
const HOST = process.env.HOST || (TRUST_PROXY ? '127.0.0.1' : undefined); // behind Caddy/Nginx: not reachable from outside
kickSync(TEST_MODE ? 200 : 3000); // copy anything still waiting from before a restart
backupIfDue(); setInterval(backupIfDue, 3600000).unref();
server.listen(PORT, HOST, () => console.log('Rich MBA Business Clarity v' + VERSION + ' on http://localhost:' + PORT + '  (admin: /admin, data: ' + DATA_DIR + ', Google Sheet copy: ' + (sheetOn() ? 'on' : 'off') + (TEST_MODE ? ', TEST MODE' : '') + ')'));
