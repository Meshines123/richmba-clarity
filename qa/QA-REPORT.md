# Rich MBA · 1 Day Business Clarity: test and security report

**Version:** 2.5.0 · **Date:** 2 Dec 2026 · **Checked by:** Claude (automatic tests, an independent code review, browser checks)
**Verdict:** READY WITH CONDITIONS. The website works and is protected. Five hosting/owner items are still needed before ads go live (section 7).

## 1. What was checked and why the checklist was trimmed

This is a one-page public sign-up website plus a small password-protected admin list, not business software. So the Meshines master test prompt was cut down to what applies here:

- **Kept:** every page and button, the form and its checks, robot/spam protection, admin login and sessions, Excel export, the Google Sheet copy, security headers, private files, video playback, speed, many people signing up at once, restart safety, phone/tablet/desktop layouts, the website house rules (48 px buttons, picture sizes, slow phones).
- **Not applicable:** SQL injection (no database, sign-ups are saved as plain files), file uploads, user roles and permissions (one admin password), payments, webhooks coming in, password reset, multi-factor login.
- **No CAPTCHA**, as you asked. Robots are stopped quietly with no puzzle for real people (section 3).

All testing used a **separate copy**: its own port, a temporary data folder, a test password and a fake Google Sheet. The real `data/` folder was never read or written (it is still empty).

## 2. Results

| Check | Result |
|---|---|
| Automatic tests (`tests/run-tests.js`) | **170 of 170 passed**, 0 failed. Pass rate 100%. Full list in `TEST_RESULTS.md` |
| Independent code review (a second reviewer read all the code) | 1 high, 3 medium and a group of low findings. **All fixed**, with new tests wherever a test is possible (section 5) |
| Website house rules (`Website/CLAUDE.md`) | Checked line by line; 5 gaps found and fixed (section 6) |
| Browser checks: phone 360 px, desktop 1366 px, admin on phone and desktop | Passed (section 4) |
| Real iPhone / Android device, real Google Sheet, Meta Pixel | **Not tested yet** (needs hosting, your Google account and your Pixel ID) |

Automatic tests by area: Page 35 · Security 28 · Sign-up 8 · Validation 23 · Anti-robot 18 · No script 4 · Admin 26 · Video 7 · Google Sheet 4 · Reliability 4 · Performance 2 · Event date 6 · Code 5.

## 3. Security (adapted checklist)

| # | Item | Status | Evidence (test IDs in TEST_RESULTS.md) |
|---|---|---|---|
| 1 | Robot / spam protection without CAPTCHA | PRESENT | Hidden trap field (named so phone autofill never fills it); signed form code (a damaged or old code gets a fresh one automatically); robot-speed submits under 2.5 s are silently dropped; robots never receive the WhatsApp link; posts must come from our own page |
| 2 | Limits per visitor | PRESENT | 40 sign-ups per 10 min per visitor (Indian mobile networks share addresses, so the limit is generous); other visitors keep working. 8 admin password tries per 15 min. Behind Caddy/Nginx only the address the proxy adds is trusted, so faking it does not get round the limit (tested) |
| 3 | Server-side checks of every field | PRESENT | Name needs letters; phone checked and stored as +91…; field, team size and turnover only from the list (turnover required); text cut to size; `<` and `>` removed; unknown fields ignored |
| 4 | Safe display of names (no script injection) | PRESENT | Quotes, `&` and HTML are shown as plain text in the admin list and on the no-script pages |
| 5 | Excel formula injection | PRESENT | Cells starting with `= + - @` are neutralised; phone kept as text. Same in the Google Sheet script |
| 6 | Security headers | PRESENT | Strict Content-Security-Policy with no inline code and a one-time nonce; forms may only go to our page or the WhatsApp invite; no framing; nosniff; referrer and permissions locked; COOP; no server banner |
| 7 | HTTPS strict (HSTS) | PRESENT, turns on behind HTTPS | Sent only on HTTPS. Needs the HTTPS setup from section 7 |
| 8 | Private files never served | PRESENT | config.json, server.js, data/, the admin password, old versions, tests, tools and reports all return 404, including encoded `../` tricks |
| 9 | Admin login | PRESENT | Random 16-character password; constant-time compare; 12-hour session cookie (HttpOnly, SameSite=Strict, Secure on HTTPS); forged or expired cookie sends you back to login; Sign out clears the cookie |
| 10 | Admin actions from other websites (CSRF) | PRESENT | Login, sheet copy and sign-up (both the normal and the no-script form) refuse requests from other sites |
| 11 | Request size and slow-request limits | PRESENT | Sign-up body max 8 KB; 30-second request timeout; 40 video downloads stopped half-way leave the server working normally |
| 12 | Error messages | PRESENT | Short, plain messages; no internal details |
| 13 | Secrets kept out of public files | PRESENT | No password or sheet secret in any public file. Data files are created readable by the server user only |
| 14 | Third-party code to patch | NONE | Zero npm packages; Node.js built-ins only |
| 15 | Sign-up data in logs and web addresses | PRESENT | The log shows counts only. Personal details are never put in a web address (the form always posts) |
| 16 | Duplicate protection | PRESENT | The same phone for the same Friday updates the row instead of adding one; 25 people at the same moment are all saved, none lost |
| 17 | Server reachable only through the HTTPS proxy | PRESENT, turns on with `TRUST_PROXY=1` | The site then listens on 127.0.0.1 only |
| 18 | Backups | PARTIAL | Every submission is also written to `registrations-log.jsonl`, which is never rewritten. Server backups still need setting up (section 7) |
| 19 | Hosting (firewall, OS updates, HTTPS certificate) | NOT VERIFIED | Not hosted yet |

Known, accepted limits: the admin has one shared password (no per-person accounts or 2-step login), which is enough for a small sign-up list. Sign-ups are stored as plain files on the server, so the server itself must be kept private and backed up, and only one copy of the site may run at a time.

## 4. Browser checks (Claude's built-in browser, emulated screen sizes)

| Check | Result |
|---|---|
| No sideways scrolling at 360 px and 1366 px (public page and admin) | PASS |
| Every button and link on the page, the sticky bar, the form, the error box and the "Seat saved" screen is at least 48 × 48 px | PASS (measured) |
| Hero video plays silently while on screen; "Tap for sound" turns on sound and controls | PASS |
| Video labelled "Our last live event" + note "This Friday's session is 100% online on Zoom" | PASS |
| Member videos: arrows (left hidden at the start), video opens and plays; the phone Back button closes the video and stays on the page; the × button closes it too | PASS |
| Turnover left empty → "Please choose your annual turnover." and the cursor goes to that box | PASS |
| One tap on "Join WhatsApp Community" saves the seat (test row in the preview copy) and opens the WhatsApp group invite | PASS |
| Coming back from WhatsApp shows "Seat saved" with the Join button; the sticky bar says "Join WhatsApp" | PASS |
| Pictures: phones get the small copies (photos, story pictures, logos); photos already loaded for the hero are reused, not downloaded twice | PASS |
| Page script switches the page into its normal mode (no "stuck" page on slow loads) | PASS |
| Admin on phone: menu drawer, colour panel (Light/Dark + 5 colours, all 48 px, two rows) above the name card | PASS |
| No errors in the browser console | PASS |

Checked in the earlier rounds and not changed since: 390 px, 768 px, 1024 px and 1920 px layouts, keyboard use (Esc closes the form, focus returns), the logo strip, the Vision 2040 section.

Not tested: a real iPhone (Safari) and a real Android phone, the "reduce motion" phone setting, and the Meta Pixel (no ID yet).

## 5. Code review: problems found and fixed (version 2.5.0)

A second reviewer read all the code without seeing my conclusions. Everything it found is fixed:

1. **Slow phones:** if the page script arrived late, the page could stay half-locked; if it never arrived, the form would have put the visitor's details in the web address. Now the page always switches to normal mode, and without the script the form posts normally, saves the seat and opens WhatsApp. (Tests: No script 1–4)
2. **Videos:** a phone stopping a video download half-way left the file open on the server; many of these could slow it down. Fixed. (Test: 40 stopped downloads)
3. **Friday date:** it moved to the next Friday at a fixed 9 PM. It now moves as soon as the session ends (8 PM). (Tests: Switch-over at 4 times)
4. **Faked visitor address:** behind Caddy/Nginx, a robot could type a fake address to get round the limits. Now only the proxy's address is trusted, and the site listens only on the server itself. (Test: address faking)
5. **Phone Back button** on a member video left the page. It now closes the video.
6. **Trap field** was named "website", which phone autofill could fill for real people. Renamed, and robots no longer receive the WhatsApp link.
7. **Old or damaged form code** made the visitor see an error. The page now gets a fresh code by itself (with a 10-second limit) and sends again.
8. **Hero photo cross-fade** could flicker while photos were still loading. Fixed.
9. **Hero video:** pausing it when scrolled away was treated as "autoplay blocked" and showed the play button by mistake. Fixed.
10. **Google Sheet script:** a busy sheet could cause an error before the safety handling, and rows were added one at a time (slow for "Copy all again"). Now it waits safely, writes all new rows in one go and handles the same person twice in one batch. (Test: sheet script)
11. **Meta Pixel** could be started twice. Fixed.
12. **Small buttons:** a few were under 44 px. All are now 48 px or more.
13. **Hosting note:** Nginx must pass the real host name, or every sign-up would be refused. Added to `README.md` with the other hosting notes (one copy only, listen on 127.0.0.1).

One test failure during this round was a mistake in the test itself: it expected normal form posts to be refused, but they are now the intended no-script path. The test now checks that unknown content types are refused instead.

## 6. Website house rules (`Website/CLAUDE.md`)

| Rule | Before | Now |
|---|---|---|
| Tap targets 48 px minimum | Some were 44 px (arrows, sound button, form close, footer links, admin buttons) | All 48 px or more (measured in the browser) |
| Pictures: WebP with `srcset`, width and height | WebP with width and height, but `srcset` only on the logos | Every picture has `srcset`; small phone copies made for 4 photos, 6 story pictures and 23 logos (about 40% smaller) by `tools/make-image-sizes.py` |
| Use `dvh`, not `vh` | 5 places used `vh` | All `dvh` |
| Animate only movement and fade | Form boxes faded their border colour on focus | Colour now changes instantly |
| Everything else (one font with two weights, 16 px inputs, lazy pictures below the top, sticky header 56 px that hides on scroll, safe-area padding, timeouts with a retry button, compression and caching, Pixel loads after the page is ready, reduced motion respected) | Already met | Still met |

Colours: the house accent is Meshines red, but this page uses Rich MBA dark blue and gold because you asked for that look.

## 7. Before running ads (owner / hosting items)

1. **Hosting with HTTPS** on a subdomain such as `event.richmba.com` (Caddy or Nginx in front, `TRUST_PROXY=1 SITE_CACHE=1`, one copy only, not as root; Nginx settings are in `README.md`). Needs your approval to deploy.
2. **Backups** of the `data/` folder every day (it holds the sign-ups and the admin password).
3. **Meta Pixel ID** in `config.json` (sign-ups then show as Leads in Ads Manager).
4. **Google Sheet** (optional): 5 steps in `google-sheet-script.gs`, then the link goes into `config.json`.
5. Check on a real iPhone and a real Android phone after hosting, including the "Join WhatsApp Community" button.

## 8. How to run the tests again

```
node Website/richmba-clarity/tests/run-tests.js
```

It takes a few seconds, never touches the real data, and writes `qa/TEST_RESULTS.md` and `qa/results.json`. Run it after every change.
