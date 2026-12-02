// Cloudflare Pages Function: POST /api/register (free hosting version; replaces server.js for sign-ups).
// Checks the sign-up, sends it to the company Google Form (= a row in the Google Sheet), then the page
// opens the WhatsApp community. With the optional KV store "SIGNUPS" it also keeps a backup copy of every
// sign-up, stops repeat sign-ups adding new rows, and re-sends any sign-up Google refused, on later visits.
import { validate, nextEvent, clean, fromMetaAd, tokenProblem, postForm, config } from '../../lib/signup.mjs';

const hits = new Map(); // simple per-visitor limit (per Cloudflare instance; add a Cloudflare rate-limit rule for more)
function limited(ip) {
  const now = Date.now(); const h = (hits.get(ip) || []).filter((t) => now - t < 600000);
  h.push(now); hits.set(ip, h);
  if (hits.size > 5000) hits.clear();
  return h.length > 40;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const page = (status, msg) => new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Business Clarity</title><link rel="stylesheet" href="/assets/css/site.css"></head><body class="nf"><div><p>' + esc(msg) + '</p><p><a href="/#register">Back to the event page</a></p></div></body></html>',
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });

async function flushPending(kv) { // re-send sign-ups Google refused earlier (a few per visit)
  const list = await kv.list({ prefix: 'p:', limit: 5 });
  for (const k of list.keys) {
    const key = await kv.get(k.name); const rec = key && await kv.get(key, 'json');
    if (!rec) { await kv.delete(k.name); continue; }
    const r = await postForm(rec);
    if (r.ok) { rec.synced = true; await kv.put(key, JSON.stringify(rec)); await kv.delete(k.name); } else break;
  }
}

export async function onRequestPost({ request, env, waitUntil }) {
  const ctype = request.headers.get('content-type') || '';
  const plain = /^application\/x-www-form-urlencoded\b/i.test(ctype); // the page script did not load: normal form post
  const fail = (status, msg, extra) => (plain ? page(status, msg) : json(status, Object.assign({ ok: false, message: msg }, extra || {})));
  const host = new URL(request.url).host;
  const src = request.headers.get('origin') || request.headers.get('referer') || '';
  let same = false; try { same = new URL(src).host === host; } catch (e) { same = false; }
  if (!same) return fail(403, 'Please register from the event page.');
  if (!plain && !/^application\/json\b/i.test(ctype)) return fail(415, 'Please register from the event page.');
  if (limited(request.headers.get('cf-connecting-ip') || '?')) return fail(429, 'Too many tries. Please wait a few minutes and try again.');
  const raw = await request.text();
  if (raw.length > 8000) return fail(413, 'Something was wrong with the form.');
  let body;
  try { body = plain ? Object.fromEntries(new URLSearchParams(raw)) : JSON.parse(raw); } catch (e) { return fail(400, 'Something was wrong with the form. Please refresh and try again.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'Something was wrong with the form.');

  const cfg = config(); const now = Date.now(); const ev = nextEvent(now);
  const tp = env.FORM_SECRET ? await tokenProblem(env.FORM_SECRET, body.t, now) : '';
  // robots (hidden trap field filled, or faster than a person can type): say "ok", save nothing, no link
  if (body.rc_extra || body.website || tp === 'fast') return plain ? page(200, 'Thank you.') : json(200, { ok: true, id: 'x', event: ev.key });
  if (tp) return fail(409, plain ? 'Please go back, refresh the page and try again.' : 'Please try again.', { code: 'stale' });
  const { errors, out } = validate(body);
  if (Object.keys(errors).length) return plain ? page(400, 'Please go back and check: ' + Object.values(errors).join(' ')) : json(400, { ok: false, errors });

  const link = String(cfg.whatsappCommunity || '');
  const done = (rec, first) => {
    if (plain) return /^https:\/\/(chat\.whatsapp\.com|wa\.me)\//.test(link) ? Response.redirect(link, 303) : page(200, 'Your seat is saved. The Zoom link will be shared in the Rich MBA WhatsApp community.');
    return json(200, { ok: true, id: rec.id, first, whatsapp: link, event: ev.key, name: rec.name.split(' ')[0] });
  };
  const kv = env.SIGNUPS || null;
  const key = 'r:' + ev.key + ':' + out.phone;
  const old = kv ? await kv.get(key, 'json') : null;
  if (old) { // same person, same Friday: no second row in the sheet, just count it
    old.times = (old.times || 1) + 1; old.updatedAt = new Date(now).toISOString();
    waitUntil(kv.put(key, JSON.stringify(old)));
    return done(old, false);
  }
  const id = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const rec = Object.assign({ id, event: ev.key, createdAt: new Date(now).toISOString(), times: 1 }, out, {
    utm_source: clean(body.utm_source, 60), utm_medium: clean(body.utm_medium, 60), utm_campaign: clean(body.utm_campaign, 100),
    utm_content: clean(body.utm_content, 100), utm_term: clean(body.utm_term, 100)
  });
  rec.from_ad = fromMetaAd({ utm_source: rec.utm_source, utm_medium: rec.utm_medium, fbclid: body.fbclid ? 1 : 0 });
  let sent = await postForm(rec);
  if (!sent.ok) { await new Promise((r) => setTimeout(r, 800)); sent = await postForm(rec); }
  rec.synced = sent.ok;
  if (kv) {
    await kv.put(key, JSON.stringify(rec)); // backup copy of every sign-up
    if (!sent.ok) await kv.put('p:' + rec.id, key); // Google refused: re-sent on later visits
    waitUntil(flushPending(kv).catch(() => {}));
  } else if (!sent.ok) {
    return fail(503, 'We could not save your seat just now. Please try again in a minute.'); // never lose it silently
  }
  return done(rec, true);
}
