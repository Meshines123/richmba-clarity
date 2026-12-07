# Automatic test results

Run: 2026-12-07T15:10:41.929Z · Node 26.13.1 · isolated copy (temporary data, test password, fake Google Sheet)

**196 passed, 0 failed, 196 total** · pass rate 100.0%

| Area | Passed | Failed |
|---|---|---|
| Page | 37 | 0 |
| Code | 5 | 0 |
| Security | 28 | 0 |
| Sign-up | 8 | 0 |
| Validation | 23 | 0 |
| Anti-robot | 18 | 0 |
| No script | 4 | 0 |
| Reliability | 4 | 0 |
| Performance | 2 | 0 |
| Google Sheet | 10 | 0 |
| Admin | 29 | 0 |
| Video | 7 | 0 |
| Event date | 6 | 0 |
| Tracking | 6 | 0 |
| Privacy | 1 | 0 |
| WhatsApp | 1 | 0 |
| Backups | 2 | 0 |
| GitHub Pages | 5 | 0 |

| ID | Area | Test | Result | Detail |
|---|---|---|---|---|
| T001 | Page | Home page loads (200, HTML) | PASS |  |
| T002 | Page | Compressed (gzip) for phones | PASS |  |
| T003 | Page | No template code left on the page ({{…}}) | PASS |  |
| T004 | Page | First line says 100% online · live Zoom session | PASS |  |
| T005 | Page | Old price ₹1,499 struck, new price ₹0 | PASS |  |
| T006 | Page | Event name "Business Clarity" in the main heading | PASS |  |
| T007 | Page | Friday and start time 7:00 PM IST shown (no end time) | PASS |  |
| T008 | Page | Hero video uses the Rich MBA film (light silent preview first, full film with sound on tap) | PASS |  |
| T009 | Page | 23 member logos, repeated once for the endless scroll | PASS |  |
| T010 | Page | Instagram section after the offer: @rich.mba, Follow link, stats, the 12 newest reels in pages of 6 with arrows, each opening the Instagram account | PASS |  |
| T011 | Page | All 12 member story videos, owner's pick (05) first | PASS |  |
| T012 | Page | WhatsApp community link is NOT on the page before sign-up | PASS |  |
| T013 | Page | Form: business field 14, team size 5, turnover 5 choices | PASS |  |
| T014 | Page | Turnover is a required dropdown in the form | PASS |  |
| T015 | Page | Video labelled "Our last live event" + note that this session is on Zoom | PASS |  |
| T016 | Page | Member videos slide in two rows that loop seamlessly (copies hidden from screen readers and the keyboard) | PASS |  |
| T017 | Page | One step: the form button is "Join the Community for Link" | PASS |  |
| T018 | Page | Hosts section removed | PASS |  |
| T019 | Page | Vision 2040 numbers are at the bottom (after the FAQ) | PASS |  |
| T020 | Page | The top section no longer shows 1,000+ / 10+ / ₹1 Lakh Cr+ as today's numbers | PASS |  |
| T021 | Page | Hero video can play silently on phones (muted, loop, inline) + "Tap for sound" | PASS |  |
| T022 | Code | Every element the page script uses exists on the page | PASS |  |
| T023 | Page | Team size shown as "1–10 people" style dropdown | PASS |  |
| T024 | Page | Every form box has a label | PASS |  |
| T025 | Page | Phone box opens the number keypad (type=tel) | PASS |  |
| T026 | Page | Signed form code is on the page | PASS |  |
| T027 | Page | Every image has width and height (no jumping) | PASS |  |
| T028 | Page | Every picture has width, height and srcset (house rule) | PASS |  |
| T029 | Page | Small phone copies of photos, story pictures and logos are offered and load | PASS |  |
| T030 | Page | Event photos the hero already downloads are reused (no second copy); the others get the small copy | PASS |  |
| T031 | Page | Images below the top load lazily (only logo + first hero photo load at once) | PASS |  |
| T032 | Page | Hero background uses the real event photos (light lines removed) | PASS |  |
| T033 | Page | No inline style attributes (allows strict security policy) | PASS |  |
| T034 | Page | Links that open a new tab use rel=noopener | PASS |  |
| T035 | Page | Language, title, phone viewport and share tags set | PASS |  |
| T036 | Page | All local files the page uses exist | PASS |  |
| T037 | Page | Page size is small (HTML under 25 KB compressed) | PASS |  |
| T038 | Security | Content-Security-Policy without unsafe-inline | PASS |  |
| T039 | Security | Inline script allowed only with this page's one-time nonce | PASS |  |
| T040 | Security | No framing by other sites (clickjacking) | PASS |  |
| T041 | Security | No MIME sniffing, strict referrer, permissions locked | PASS |  |
| T042 | Security | Cross-Origin-Opener-Policy set | PASS |  |
| T043 | Security | No server/technology banner | PASS |  |
| T044 | Security | HSTS sent on HTTPS (behind proxy) | PASS |  |
| T045 | Security | HSTS not sent on plain HTTP | PASS |  |
| T046 | Security | Page is never cached (fresh form code) | PASS |  |
| T047 | Security | No cross-site API access (no CORS headers) | PASS |  |
| T048 | Security | Private file not served: /config.json | PASS |  |
| T049 | Security | Private file not served: /server.js | PASS |  |
| T050 | Security | Private file not served: /README.md | PASS |  |
| T051 | Security | Private file not served: /data/registrations.jsonl | PASS |  |
| T052 | Security | Private file not served: /data/admin-key.txt | PASS |  |
| T053 | Security | Private file not served: /_old/v1.2-white-navy/server.js | PASS |  |
| T054 | Security | Private file not served: /tests/run-tests.js | PASS |  |
| T055 | Security | Private file not served: /qa/results.json | PASS |  |
| T056 | Security | Private file not served: /.gitignore | PASS |  |
| T057 | Security | Private file not served: /index.html | PASS |  |
| T058 | Security | Private file not served: /assets/../server.js | PASS |  |
| T059 | Security | Private file not served: /assets/%2e%2e/config.json | PASS |  |
| T060 | Security | Private file not served: /assets/..%5cserver.js | PASS |  |
| T061 | Security | Private file not served: /assets/..\server.js | PASS |  |
| T062 | Security | Broken web address handled (400, not a crash) | PASS |  |
| T063 | Security | 404 page has the security policy too | PASS |  |
| T064 | Sign-up | Valid sign-up is saved (200 + WhatsApp link returned) | PASS |  |
| T065 | Sign-up | Reply gives only the first name back | PASS |  |
| T066 | Sign-up | Phone saved in one format (+91…) | PASS |  |
| T067 | Sign-up | Saved row has event date (next Friday) and time stamp | PASS |  |
| T068 | Sign-up | Backup log line written for every submission | PASS |  |
| T069 | Sign-up | Turnover is required (empty → error) | PASS |  |
| T070 | Sign-up | Same phone again = updated, not duplicated | PASS |  |
| T071 | Sign-up | UTM / Meta ad details are stored | PASS |  |
| T072 | Validation | Name missing → error | PASS |  |
| T073 | Validation | Name of only numbers → error | PASS |  |
| T074 | Validation | Company missing → error | PASS |  |
| T075 | Validation | Business field not in the list → error | PASS |  |
| T076 | Validation | Team size not in the list → error | PASS |  |
| T077 | Validation | Bad WhatsApp number rejected: 12345 | PASS |  |
| T078 | Validation | Bad WhatsApp number rejected: 5876543210 | PASS |  |
| T079 | Validation | Bad WhatsApp number rejected: +91 12345 67890 | PASS |  |
| T080 | Validation | Bad WhatsApp number rejected: 98765abcde | PASS |  |
| T081 | Validation | Bad WhatsApp number rejected: +1 23 | PASS |  |
| T082 | Validation | Bad WhatsApp number rejected: 9876543210123456789012 | PASS |  |
| T083 | Validation | Bad WhatsApp number rejected: =HYPERLINK("x") | PASS |  |
| T084 | Validation | Good number accepted and stored as +919876500001 | PASS |  |
| T085 | Validation | Good number accepted and stored as +919876500002 | PASS |  |
| T086 | Validation | Good number accepted and stored as +919876500003 | PASS |  |
| T087 | Validation | Good number accepted and stored as +919876500004 | PASS |  |
| T088 | Validation | Good number accepted and stored as +971501234567 | PASS |  |
| T089 | Validation | Good number accepted and stored as +447911123456 | PASS |  |
| T090 | Validation | Turnover not in the list → error, nothing saved | PASS |  |
| T091 | Validation | HTML / script in name is neutralised | PASS |  |
| T092 | Validation | Quotes and & in a name are kept as text | PASS |  |
| T093 | Validation | Very long text is cut to size | PASS |  |
| T094 | Validation | Extra unknown fields are ignored | PASS |  |
| T095 | Anti-robot | Hidden trap field filled → "ok" but nothing saved and no WhatsApp link | PASS |  |
| T096 | Anti-robot | Old trap field name still trapped too | PASS |  |
| T097 | Anti-robot | Form code missing → refused | PASS |  |
| T098 | Anti-robot | Tampered form code → not saved, page asked to get a fresh code (409) | PASS |  |
| T099 | Anti-robot | Robot-speed submit (under 2.5 s) → "ok" but nothing saved and no WhatsApp link | PASS |  |
| T100 | Anti-robot | Page open for days → asks for a fresh code (409 stale) | PASS |  |
| T101 | Anti-robot | Fresh form code available (GET /api/token) | PASS |  |
| T102 | Anti-robot | Post without our page (no Origin/Referer) → 403 | PASS |  |
| T103 | Anti-robot | Faking the visitor address (left part of X-Forwarded-For) does not get round the limit | PASS |  |
| T104 | No script | Form still works if the page script never loads: saved, then straight to WhatsApp (303) | PASS |  |
| T105 | No script | Missing fields → plain page with the reasons (400), nothing saved | PASS |  |
| T106 | No script | Form post from another website → refused (403) | PASS |  |
| T107 | No script | Plain form posts carry no data in the web address | PASS |  |
| T108 | Security | Security policy allows the WhatsApp redirect after a plain form post | PASS |  |
| T109 | Anti-robot | Post from another website → 403 | PASS |  |
| T110 | Anti-robot | Referer from our page is accepted when Origin is missing | PASS |  |
| T111 | Anti-robot | Unknown content type (not JSON or a normal form) → 415 | PASS |  |
| T112 | Anti-robot | Broken JSON → 400 with a clear message | PASS |  |
| T113 | Anti-robot | JSON list instead of form → 400 | PASS |  |
| T114 | Anti-robot | Huge request (over 8 KB) is cut off | PASS |  |
| T115 | Anti-robot | GET on the sign-up address → 405 | PASS |  |
| T116 | Anti-robot | One visitor sending 40+ times in 10 minutes → 429 "wait" | PASS |  |
| T117 | Anti-robot | Other visitors are not blocked by that limit | PASS |  |
| T118 | Reliability | 25 sign-ups at the same moment are all saved, none lost | PASS |  |
| T119 | Reliability | Data file stays valid (every line readable) | PASS |  |
| T120 | Reliability | No duplicate people per event in the data | PASS |  |
| T121 | Performance | Home page answers fast (average of 20 < 150 ms) | PASS |  |
| T122 | Performance | Sign-up answers fast (average of 10 < 150 ms) | PASS |  |
| T123 | Google Sheet | A new sign-up becomes one sheet row with all 14 columns right | PASS |  |
| T124 | Google Sheet | The click id and other private details are not sent to the form | PASS |  |
| T125 | Google Sheet | Text typed as a formula is sent as plain text | PASS |  |
| T126 | Google Sheet | Same person twice for the same Friday → still one row (the count is kept on the website) | PASS |  |
| T127 | Google Sheet | Repeated taps on the button → one row only | PASS |  |
| T128 | Google Sheet | 15 people at the same moment → 15 rows, none lost, none doubled | PASS |  |
| T129 | Google Sheet | Google down → sign-up still saved and waiting, then added by itself when Google is back | PASS |  |
| T130 | Google Sheet | Server restart while sign-ups wait → added after the restart | PASS |  |
| T131 | Google Sheet | Form asking for sign-in → clear message, sign-up kept waiting | PASS |  |
| T132 | Google Sheet | Every saved sign-up is in the sheet exactly once (website and sheet match) | PASS |  |
| T133 | Admin | Admin page asks for the password first | PASS |  |
| T134 | Admin | Wrong password → refused (401) | PASS |  |
| T135 | Admin | 9 wrong passwords in 15 minutes → locked (429) | PASS |  |
| T136 | Admin | Login from another website → refused (403) | PASS |  |
| T137 | Admin | Right password → signed in with a safe cookie | PASS |  |
| T138 | Admin | Cookie is Secure on HTTPS | PASS |  |
| T139 | Admin | Sign-up list opens after login | PASS |  |
| T140 | Admin | Dashboard layout: left menu, Settings, colour picker bottom-left | PASS |  |
| T141 | Code | Every element the admin script uses exists on the admin page | PASS |  |
| T142 | Admin | Names with quotes and & are shown safely (escaped) | PASS |  |
| T143 | Admin | Admin page: strict policy, no inline scripts, not cached | PASS |  |
| T144 | Admin | Admin page is hidden from search engines | PASS |  |
| T145 | Admin | Search engines/robots file blocks /admin | PASS |  |
| T146 | Admin | WhatsApp reminder button carries the community link | PASS |  |
| T147 | Admin | Event filter "all events" works | PASS |  |
| T148 | Admin | Strange event filter value is ignored safely | PASS |  |
| T149 | Admin | Forged cookie → back to login | PASS |  |
| T150 | Admin | Expired cookie → back to login | PASS |  |
| T151 | Admin | Excel download needs login | PASS |  |
| T152 | Admin | Excel (CSV) download works with a clear file name | PASS |  |
| T153 | Admin | CSV opens correctly in Excel (UTF-8 mark, header row) | PASS |  |
| T154 | Admin | CSV keeps +91 numbers as text | PASS |  |
| T155 | Admin | CSV has one line per person (matches the data) | PASS |  |
| T156 | Admin | Google Sheet actions need login | PASS |  |
| T157 | Admin | Google Sheet actions from another website → refused | PASS |  |
| T158 | Admin | Google Sheet section: status light, 4 counts, Sync now / Retry failed / Open Google Sheet | PASS |  |
| T159 | Admin | No setup links or keys to manage on the admin page | PASS |  |
| T160 | Admin | After many failed tries a sign-up shows as "failed"; "Retry failed" adds it | PASS |  |
| T161 | Admin | "Sync now" says when everything is in the sheet | PASS |  |
| T162 | Admin | Sign out clears the cookie | PASS |  |
| T163 | Video | Video file says it supports pieces (Accept-Ranges) | PASS |  |
| T164 | Video | First piece (iPhone style 0-1) → 206 | PASS |  |
| T165 | Video | Middle piece → exact bytes | PASS |  |
| T166 | Video | Last 500 bytes → 206 | PASS |  |
| T167 | Video | Impossible piece → 416 | PASS |  |
| T168 | Video | 40 video downloads stopped half-way: server keeps working | PASS |  |
| T169 | Video | All 12 member videos are available | PASS |  |
| T170 | Page | No "1 hour" wording on the page (owner asked) | PASS |  |
| T171 | Event date | Next session is a Friday, 7:00 PM IST, 1 hour | PASS |  |
| T172 | Event date | Switch-over: Thursday 11:59 PM → this Friday | PASS |  |
| T173 | Event date | Switch-over: Friday 7:30 PM (session live) → this Friday | PASS |  |
| T174 | Event date | Switch-over: Friday 8:01 PM (session over) → next Friday | PASS |  |
| T175 | Event date | Switch-over: Saturday 10 AM → next Friday | PASS |  |
| T176 | Event date | Next session is within the next 7 days | PASS |  |
| T177 | Reliability | After a server restart all sign-ups are still there | PASS |  |
| T178 | Security | Google Form settings are server-side only (never on the page) | PASS |  |
| T179 | Tracking | Instagram ad (utm_source=ig, utm_medium=paid) → "Instagram ad", From Meta Ad yes | PASS |  |
| T180 | Tracking | Facebook ad click id only → counted from Meta, click id kept on the server only | PASS |  |
| T181 | Tracking | Organic Instagram visit (no ad details) → "Instagram", not counted as an ad | PASS |  |
| T182 | Tracking | WhatsApp share → "WhatsApp"; no link details → "Direct"; Google → "Google search" | PASS |  |
| T183 | Tracking | A second sign-up without ad details keeps the first ad details | PASS |  |
| T184 | Tracking | Server tells the page when a sign-up is new, so the Meta "Lead" is sent once | PASS |  |
| T185 | Privacy | Privacy notice page works and is linked under the form and in the footer | PASS |  |
| T186 | WhatsApp | Join page (/join) for the Meta instant form: WhatsApp group button + QR, not indexed, no script | PASS |  |
| T187 | Backups | A daily backup of all sign-ups is made (data/backups, private) | PASS |  |
| T188 | Backups | Restore tool adds back lost sign-ups without touching the others | PASS |  |
| T189 | GitHub Pages | Built page sends to the company Google Form (14 fields) and opens WhatsApp | PASS |  |
| T190 | GitHub Pages | Security policy inside the page (exact script fingerprints, Google Form allowed, nothing else) | PASS |  |
| T191 | GitHub Pages | Links match the address (own domain: from the root + CNAME file; github.io: under /richmba-clarity/) | PASS |  |
| T192 | GitHub Pages | No server-only parts left (no /api/register, no form code) | PASS |  |
| T193 | GitHub Pages | Pictures, videos, privacy, join and 404 pages are in docs/ | PASS |  |
| T194 | Code | No third-party packages to patch (zero dependencies) | PASS |  |
| T195 | Code | No secrets inside public files (assets) | PASS |  |
| T196 | Code | Node.js version is a supported one (18+) | PASS |  |
