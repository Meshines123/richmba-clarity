# Rich MBA · 1 Day Business Clarity (event page) — v2.5

Phone-first sales page for the free Friday Zoom session, made for Meta ads (layout modelled on a
webinar sales page: urgency line, video, price, big button, member logos, member videos, offer card,
FAQ, sticky bottom button). Dark blue + gold, Rich MBA content. Hero background: real Rich MBA event
photos with a slow zoom and cross-fade (`heroBg` in index.html; photos in `assets/media/photos/`).

Visitor flow (one step): **ad → page → "Reserve My Free Seat" → short form in a bottom sheet → one tap on
"Join WhatsApp Community" saves the seat and opens the WhatsApp community → Zoom link is shared there.**

## Run it on this PC

```
node Website/richmba-clarity/server.js
```

- Page: http://localhost:4360 · Sign-up list: http://localhost:4360/admin
- No packages to install. Needs Node 18+ (Node 22 LTS recommended on the server).
- The Claude preview (launch entry `richmba-clarity`) keeps test sign-ups in `data-preview/`; the real list is `data/`.
- Tests: `node Website/richmba-clarity/tests/run-tests.js` (isolated copy, never touches real data). Report: `qa/QA-REPORT.md`, results: `qa/TEST_RESULTS.md`.

## Change things (config.json, no restart needed)

| Setting | What it does |
|---|---|
| `eventStart` | Empty = always "this Friday, 7 PM IST" (moves to next Friday as soon as the session ends, 8 PM). For one fixed date: `"2026-12-04T19:00:00+05:30"`. |
| `durationMinutes` | Session length shown as "7 – 8 PM" (default 60). |
| `priceOld` | The struck-out price (now `1,499`). Page shows ₹0. |
| `whatsappCommunity` | Link shown only after someone registers (and in the admin WhatsApp reminders). |
| `metaPixelId` | Meta Pixel ID (numbers). Sends PageView, Lead (sign-up), JoinWhatsApp, WatchVideo, OpenForm. Empty = off. |
| `showCountFrom` | Header shows "N registered" once N reaches this (default 50); before that it says "Live on Zoom". |
| `heroVideo` | The video at the top (`src`, `poster`): the Rich MBA film. It plays silently while on screen; "Tap for sound" plays it with sound. |
| `logos` | Member business logos in the auto-scrolling strip (23, stored in `assets/media/logos/`). Add more with `name`, `src`, `w` (image width in pixels; height is 170), then run `python tools/make-image-sizes.py`. |
| `testimonials` | Member story videos (now your 6: 12 stories: 05 first, then 06, 09, 10, 03, 08, 01, 04, 07, 11, 12, 13, in `assets/media/stories/`). `video` can also be a YouTube or Google Drive link. Add `name` / `business` to show them under the video. |
| `reviews` | Optional written reviews: `[{ "name": "...", "business": "...", "text": "..." }]`. The section appears only when you add some. |
| `photos` | "Inside a Rich MBA session" photos, with `w` and `h` (pixel size). The hero background uses event-2, event-3 and event-1 (`heroBg` in `index.html`). |

**Pictures load fast on phones:** every photo, member-story picture and logo has a small copy (`name-sm.webp`) that phones download instead of the big file. After adding or changing any of them, run `python tools/make-image-sizes.py` (needs Python with Pillow). Without it the page still works; it just sends the bigger file. With `SITE_CACHE=1`, phones keep pictures for a year, so give a changed picture a **new file name**.
| `siteUrl` | Fill after going live (e.g. `https://event.richmba.com`) so WhatsApp/Facebook link previews show the share image. |

Form choices (14 business fields, 5 team sizes, 5 turnover ranges) are at the top of `server.js`.
The Vision 2040 numbers (1,000+ companies, 10+ coaches, ₹1 Lakh Cr+ collective turnover) are in `index.html` (section `vision`, near the bottom).

## Where sign-ups are saved (database)

1. **On the server (always on):** `data/registrations.jsonl`. The same phone for the same Friday updates the row instead of duplicating it. Every submission is also appended to `data/registrations-log.jsonl`, which is never rewritten and acts as a backup.
2. **Admin page `/admin`** (password in `data/admin-key.txt`, made on first start, or set `ADMIN_KEY`): list per Friday, search, Download Excel, Copy numbers, a WhatsApp button per person with a ready reminder, and the Google Sheet status. Layout matches the Meshines dashboards: left menu, Settings, and the colour button (Light/Dark + 5 colours) at the bottom left.
3. **Google Sheet (live copy):** company sheet "Rich MBA – Business Clarity Sign-ups" (owner info@meshines.in, private), filled through its linked **Google Form** (Google's own form → sheet feature: no script, no keys).
   - Each NEW sign-up is saved on the server first, then sent once as a form answer = one sheet row (14 columns: Registration ID, Registered Date & Time (IST), Event Date, Customer Name, WhatsApp Number, Company Name, Business Field, Team Size, Annual Turnover, Times Registered, UTM Source, UTM Medium, UTM Campaign, From Meta Ad). A repeat sign-up for the same Friday is not sent again (the count stays on the website and in Excel).
   - If Google is down, slow or the server restarts, it waits in a queue (`sync` inside each record) and retries by itself (15 s, 1 min, 5 min, 15 min, 30 min, then hourly). After 6 tries it shows as "Failed" on the admin page and is still retried every hour; "Retry failed" tries at once.
   - Settings: `config.json → googleForm` (`formResponse` link, the 14 `entry.…` ids, `sheetLink`). The form must not require sign-in.
4. **Daily backups:** `data/backups/signups-YYYY-MM-DD.json.gz` (newest 30 kept). Restore with `node tools/restore-backup.js <file>` (stop the site first; it only adds missing sign-ups back and they are then copied to the sheet). Also copy `data/` off the server every day (see `deploy/DEPLOY.md`).

**Ad links:** in Meta Ads Manager → ad → Tracking → URL parameters, use
`utm_source={{site_source_name}}&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}`.
The sheet then shows "Facebook ad" / "Instagram ad" and From Meta Ad = Yes. Without UTM details the site uses what the browser tells it (Facebook/Instagram/WhatsApp/Google/Direct); a Facebook click id (fbclid) alone also counts as from Meta.

## Protection (no CAPTCHA)

Hidden trap field, signed form code that also drops robot-speed submits (robots get no WhatsApp link), same-site check on every POST, per-visitor limits that cannot be dodged by faking the address, strict server-side checks, a strict Content-Security-Policy with no inline code, no framing, HSTS and Secure cookies on HTTPS, request size and time limits, private files never served, Excel formula protection. Details and evidence: `qa/QA-REPORT.md`.

If the page script does not load (very slow data, old phone), the form still works as a normal form: the seat is saved and the visitor goes straight to the WhatsApp community, the same as the one-tap flow.

## Free hosting (recommended): GitHub + Cloudflare Pages

₹0 a month. The same page is built into fixed files (`node tools/build-static.js` → `dist/`) and a small Cloudflare function (`functions/api/register.js`) sends each sign-up to the Google Form. Step-by-step: `deploy/CLOUDFLARE.md`. Local check: `node tools/cloudflare-local.mjs 4370`; tests: `node tests/cloudflare-tests.mjs`.

## Going live on your own server instead (Node.js version; needs your go-ahead; nothing is deployed)

1. Copy this folder to the server (e.g. AWS Lightsail). Run **one instance only** (sign-ups are kept in files, so two copies would overwrite each other) with a process manager (pm2 in fork mode, not cluster, or systemd), as a normal user (not root):
   `SITE_CACHE=1 TRUST_PROXY=1 PORT=4360 node server.js`
   With `TRUST_PROXY=1` the site listens on 127.0.0.1 only, so visitors can reach it only through Caddy/Nginx (set `HOST` to change this).
2. Put Caddy (or Nginx) in front for HTTPS on a subdomain such as `event.richmba.com` (one DNS record). Caddy needs just `event.richmba.com { reverse_proxy 127.0.0.1:4360 }`. For Nginx, pass the real host and visitor address, or sign-ups are refused as "not from our page":
   ```
   location / {
     proxy_pass http://127.0.0.1:4360;
     proxy_set_header Host $host;
     proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
     proxy_set_header X-Forwarded-Proto $scheme;
   }
   ```
   Do not put another proxy or CDN in front of Caddy/Nginx without updating this (the site trusts only the last address in X-Forwarded-For).
3. Set `siteUrl` and `metaPixelId` in `config.json`.
4. After any change to CSS/JS, bump `VERSION` in `server.js` so phones load the new files, then run the tests.
5. Back up `data/` every day. Ready-made files: `deploy/` (Caddyfile, systemd service, environment file, step-by-step `DEPLOY.md`).

## Files

`index.html` (page template) · `server.js` (page, sign-ups, admin) · `config.json` (content) · `assets/` (css, js, fonts, images, media) · `tools/make-image-sizes.py` (small phone copies of pictures) · `tools/restore-backup.js` · `deploy/` (hosting files) · `tests/run-tests.js` · `qa/` (reports) · `_old/v1.2-white-navy/` (previous white/navy version, kept for reference; never served).
