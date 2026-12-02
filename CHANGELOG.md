# Changelog — Rich MBA · 1 Day Business Clarity page

Nothing here has been deployed yet. Each version was tested on this PC (`node tests/run-tests.js` + browser checks).

## 3.3.0 — 2 Dec 2026
- Free hosting version for GitHub + Cloudflare Pages: `tools/build-static.js` builds the same page into `dist/` (security headers with exact script fingerprints, no per-visit code), `functions/api/register.js` + `token.js` do the sign-up (same checks, robot traps, Google Form, optional KV backup/no-duplicates/re-send). The phone fills in the next Friday's date itself. Local copy: `tools/cloudflare-local.mjs`. Tests: `tests/cloudflare-tests.mjs` (24, all passing).
- Google Form + linked Sheet created under support@richmba.com and connected; live trials passed (Node version: 3 sign-ups, free version: 1).
- Link previews say "Every Friday, 7:00 PM IST" instead of a date that can go out of date.

## 3.2.0 — 2 Dec 2026
- Owner's choice: the Google Sheet is filled through a linked Google Form (no Apps Script, no keys, no setup links on the admin page). Each new sign-up is sent once as a form answer; the persistent queue with automatic retries, restart recovery and "Retry failed" stays. Admin Google Sheet section simplified (status, counts, Sync now, Retry failed, Open Google Sheet).
- Fixed: three quick taps while the first copy was on its way could add a second row.
- Tests: 190, all passing.

## 3.1.0 — 2 Dec 2026
- Google Sheet integration rebuilt for real ad traffic: every sign-up is saved on the server first, then sent through a persistent queue with automatic retries (survives Google outages, timeouts, rate limits and restarts). No duplicates: rows are matched by Registration ID.
- Signed requests (HMAC-SHA256, 10-minute window); the key lives in data/sheet.json and is never shown in full. The script sets up the tab itself: navy header, frozen row, filters, protected header, India time, plain-text IDs and WhatsApp numbers, formula protection.
- Admin → Google Sheet: green/orange/red status, sheet name, registrations / in the sheet / waiting / failed, last copy time, Test connection (also finds rows missing from the sheet), Sync now, Retry failed, Copy all again, Open Google Sheet.
- Ad tracking: UTM medium and term added, Facebook click id kept on the server, Traffic Source column (Facebook ad, Instagram ad, WhatsApp, Google search, Direct…), first ad details kept on repeat sign-ups. Meta "Lead" sent only once per new sign-up.
- Privacy notice page (/privacy), linked under the form and in the footer. Daily backups (data/backups, 30 days) and a restore tool. Hosting files in deploy/.
- Tests: 199, all passing (the real sheet script runs against a pretend Google in the tests).

## 2.9.2 — 2 Dec 2026
- "Rich MBA on Instagram" profile card after the offer (@rich.mba, Follow button, 6 member reels that play on the page). The Instagram auto-update tried in 3.0.0 was removed again (owner: not needed).
- Member stories: all 12 videos, in two rows that slide on their own (owner's chosen member first). Event card redesigned: calendar block, start time only (7:00 PM IST), countdown tiles, price. "1 hour" wording removed. Logo strip: same-size cards, more spacing.
- Tests: 172, all passing.

## 2.5.1 — 2 Dec 2026
- Cleaner, more premium look (owner asked "more attractive, minimal"): date, time, Zoom, Q&A and price now sit on one gold-edged ticket card instead of six boxes; the video note is one quiet line; "1 DAY" sits between fine gold lines; ₹0 has a soft gold shine.
- "What is Rich MBA": shorter intro plus one highlighted quote: "90% of businesses are started by good workers, not businessmen."
- Tests: 170, all passing.

## 2.5.0 — 2 Dec 2026
Fixes from an independent code review, plus a check against the website house rules.
- Slow phones: if the page script arrives late, the page still switches into its normal mode. If the script never loads, the form now posts normally (no personal data in the web address): the seat is saved and the visitor goes straight to WhatsApp.
- Videos: a phone stopping a video download half-way no longer leaves the file open on the server. The phone's Back button now closes a member video instead of leaving the page.
- The date moves to the next Friday as soon as the session ends (8 PM), not at a fixed 9 PM.
- Behind Caddy/Nginx, a visitor can no longer fake their address to get round the limits, and the site listens only on the server itself (127.0.0.1).
- Robot protection: trap field renamed so phone autofill never fills it; robots never get the WhatsApp link; a damaged or old form code gets a fresh code automatically (10-second limit).
- Hero: the photo cross-fade no longer flickers while photos load; pausing the video on scroll is no longer shown as "autoplay blocked". The Meta Pixel can only start once.
- Google Sheet script: waits safely when the sheet is busy, writes all new rows in one go, handles the same person twice in one batch.
- House rules: every button and link is at least 48 px; `dvh` instead of `vh`; only movement and fade animate; every picture has `srcset`, with small phone copies (about 40% smaller, `tools/make-image-sizes.py`); the photo grid reuses the hero photos instead of downloading them twice.
- Admin: bigger buttons; side menu slightly wider so the name card fits; colour pop-up sits above the name card.
- Tests: 170, all passing (new: no-script form, stopped video downloads, address faking, Friday switch-over at 4 times, pictures and small copies).

## 2.4.0 — 2 Dec 2026
- Annual turnover is now a required field (page and server both check it).
- The main video is labelled "Our last live event", with a note underneath: "This Friday's session is 100% online on Zoom".
- Member videos have left and right arrows (hidden at the ends). The "Member story" label moved to the top so it no longer covers the Rich MBA watermark.
- New share picture (dark blue and gold, real event photo, ₹1,499 → FREE).
- All 6 member videos and the main video were re-checked: they load and their lengths match the labels.
- Tests: 155, all passing.

## 2.3.0 — 2 Dec 2026
- One step: the form button is now **Join WhatsApp Community**. It saves the seat and opens the WhatsApp community straight away. No second screen. If someone comes back to the page, they see "You're in" with the Join button.
- Removed the "Led by the Rich MBA team" (three hosts) section.
- 1,000+ companies / 10+ coaches / ₹1 Lakh Cr+ collective turnover moved to the bottom as **Vision 2040** (they are goals, not today's figures).
- Hero video plays silently on its own while on screen, with a **Tap for sound** button. It waits for a tap on Data Saver, slow 2G or "reduce motion".
- Member videos shown as bigger reels with a gold ring and a pulsing play button.
- Tests: 152, including a check that every button the page script uses exists on the page.

## 2.2.0 — 2 Dec 2026
- Removed the moving light lines. The hero background is now real Rich MBA event photos with a slow zoom and cross-fade. Richer blue backdrop.

## 2.1.0 — 2 Dec 2026
- Security without CAPTCHA: signed form code with a robot-speed check, same-site check, JSON only, strict CSP (no inline code), HSTS and Secure cookie on HTTPS, request timeouts, private file permissions.
- Admin page in the Meshines dashboard layout (left menu, Settings, colour button bottom-left: Light/Dark plus 5 colours).
- Optional Google Sheet copy (`google-sheet-script.gs`).
- Automatic test suite (`tests/run-tests.js`) and `qa/QA-REPORT.md`.

## 2.0.0 — 1–2 Dec 2026
- Rebuilt in the webinar sales-page model the owner sent: urgency line ("100% online · Live Zoom session"), video, ₹1,499 → ₹0, big button, 23 member logos auto-scrolling, the owner's 6 member videos, What is Rich MBA (7 fundamentals), Friday plan, offer card, FAQ, sticky bottom bar, simple form with dropdowns. Dark blue + gold, phone-width column.

## 1.x — 1 Dec 2026
- 1.0 dark navy/gold first version, 1.1 white colourful (rejected), 1.2 richmba.com white/navy style (kept in `_old/v1.2-white-navy/`).
