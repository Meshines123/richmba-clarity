// Rich MBA · Business Clarity — sign-up logic for the free Cloudflare Pages version.
// Used by functions/api/register.js and functions/api/token.js (Cloudflare runs them; no server to manage).
// Same rules as server.js: checks every field, normalises the WhatsApp number, refuses robots,
// works out the next Friday session, and sends the sign-up to the company Google Form.
import CFG from './site-config.mjs'; // made by tools/build-static.js from config.json

export const FIELDS = [
  'Manufacturing', 'Trading & Distribution', 'Retail / Shop', 'Textiles & Garments',
  'Construction & Real Estate', 'Hotels & Restaurants', 'Healthcare & Pharma', 'Education & Training',
  'IT & Software', 'Services & Consulting', 'Automobile & Spares', 'Agriculture & Food',
  'Transport & Logistics', 'Beauty & Wellness'
];
export const TEAM = ['1–10', '11–50', '51–100', '101–200', '200+'];
export const TURNOVER = ['Under ₹1 Cr', '₹1–5 Cr', '₹5–10 Cr', '₹10–50 Cr', '₹50 Cr+'];
export const FORM_KEYS = ['id', 'registered', 'event', 'name', 'phone', 'company', 'field', 'teamSize', 'turnover', 'times', 'utm_source', 'utm_medium', 'utm_campaign', 'from_ad'];
export const config = () => CFG;

const IST_MS = 330 * 60000;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const istParts = (ms) => { const d = new Date(ms + IST_MS); return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate(), wd: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes() }; };
const clock = (ms) => { const p = istParts(ms); return (((p.h + 11) % 12) + 1) + ':' + String(p.mi).padStart(2, '0') + (p.h < 12 ? ' AM' : ' PM'); };
export const istStamp = (ms) => { const p = istParts(ms); return p.d + ' ' + MONTHS[p.mo] + ' ' + p.y + ', ' + clock(ms); };

// Next session: config eventStart if set, otherwise this Friday 7 PM IST (next Friday once the session has ended).
export function nextEvent(nowMs) {
  const mins = Number(CFG.durationMinutes) > 0 ? Number(CFG.durationMinutes) : 60;
  let start = CFG.eventStart ? Date.parse(CFG.eventStart) : NaN;
  if (isNaN(start)) {
    const now = istParts(nowMs);
    let add = (5 - now.wd + 7) % 7;
    if (add === 0 && now.h * 60 + now.mi >= 19 * 60 + mins) add = 7;
    start = Date.UTC(now.y, now.mo, now.d + add, 19, 0) - IST_MS;
  }
  const p = istParts(start);
  return { start, end: start + mins * 60000, key: p.y + '-' + String(p.mo + 1).padStart(2, '0') + '-' + String(p.d).padStart(2, '0') };
}

export const clean = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export function normalPhone(raw) {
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
export function validate(b) {
  const errors = {};
  const out = { name: clean(b.name, 80), company: clean(b.company, 120), field: clean(b.field, 60), teamSize: clean(b.teamSize, 20), turnover: clean(b.turnover, 20) };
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

// Ad details (same labels as server.js)
const PAID = /(^|[^a-z])(cpc|ppc|cpm|paid|ads?|paid_social|paidsocial|sponsored)([^a-z]|$)/;
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } };
export function fromMetaAd(o) {
  const s = String(o.utm_source || '').toLowerCase(), m = String(o.utm_medium || '').toLowerCase();
  const metaSrc = /^(fb|facebook|ig|instagram|meta|an|msg)/.test(s);
  return (metaSrc && PAID.test(m)) || (!!o.fbclid && (!s || metaSrc)) ? 'yes' : '';
}

// Signed form code: "<time>.<signature>". Refuses robot-speed sends (< 2.5 s) and very old pages (> 3 days).
const enc = new TextEncoder();
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
  let b = ''; sig.forEach((x) => { b += String.fromCharCode(x); });
  return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 24);
}
export async function makeToken(secret, nowMs) { const ts = String(nowMs); return ts + '.' + await hmac(secret, 'rc-form:' + ts); }
export async function tokenProblem(secret, t, nowMs) {
  const [ts, sig] = String(t || '').split('.');
  if (!ts || !sig || !/^\d{12,14}$/.test(ts)) return 'missing';
  const want = await hmac(secret, 'rc-form:' + ts);
  if (want.length !== sig.length) return 'bad';
  let diff = 0; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff) return 'bad';
  const age = nowMs - Number(ts);
  if (age < 2500) return 'fast';
  if (age > 3 * 86400000) return 'stale';
  return '';
}

// One Google Form answer = one row in the company Google Sheet.
export async function postForm(rec, fetchFn) {
  const f = CFG.googleForm || {};
  if (!/^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/formResponse$/.test(String(f.formResponse || ''))) return { ok: false, error: 'Google Form is not set in config.json' };
  const row = {
    id: rec.id, registered: istStamp(Date.parse(rec.createdAt)), event: rec.event, name: rec.name, phone: rec.phone, company: rec.company,
    field: rec.field, teamSize: rec.teamSize, turnover: rec.turnover, times: rec.times || 1,
    utm_source: rec.utm_source || '', utm_medium: rec.utm_medium || '', utm_campaign: rec.utm_campaign || '', from_ad: rec.from_ad === 'yes' ? 'Yes' : 'No'
  };
  const body = new URLSearchParams();
  FORM_KEYS.forEach((k) => { const v = String(row[k] == null ? '' : row[k]); body.append(f.fields[k], /^[=+\-@]/.test(v) && k !== 'phone' ? "'" + v : v); });
  try {
    const res = await (fetchFn || fetch)(f.formResponse, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
    if (res.status === 200) return { ok: true };
    if (res.status >= 300 && res.status < 400) return { ok: false, error: 'The Google Form asks people to sign in (turn off "Restrict to users…").' };
    return { ok: false, error: 'Google replied ' + res.status };
  } catch (e) { return { ok: false, error: 'Could not reach Google' }; }
}
