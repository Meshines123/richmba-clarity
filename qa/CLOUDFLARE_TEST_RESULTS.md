# Free (Cloudflare) version: automatic test results

Run: 2026-12-02T08:31:49.490Z

**24 passed, 0 failed**

| ID | Test | Result | Detail |
|---|---|---|---|
| C01 | Page is the same approved design (hero, ticket, 12 videos, Instagram card, form) | PASS |  |
| C02 | Phone fills in the next Friday by itself (data-auto, date spots marked) | PASS |  |
| C03 | No form code or per-visit code baked into the page | PASS |  |
| C04 | Security headers: strict policy with exact script fingerprints, no framing, HTTPS only | PASS |  |
| C05 | Google Form address is not on the page (bots cannot fill the sheet directly) | PASS |  |
| C06 | Privacy notice page works | PASS |  |
| C07 | Unknown page → 404 page | PASS |  |
| C08 | Form code from /api/token | PASS |  |
| C09 | Sign-up → Google Form gets one answer with all 14 fields right | PASS |  |
| C10 | A backup copy of the sign-up is kept (KV) | PASS |  |
| C11 | Same person again for the same Friday → no second row, counted on the backup | PASS |  |
| C12 | Robot-speed send (under 2.5 s) → "ok" but nothing sent, no WhatsApp link | PASS |  |
| C13 | Hidden trap field filled → nothing sent | PASS |  |
| C14 | No form code / wrong code → 409, page gets a fresh code and retries | PASS |  |
| C15 | Post from another website → refused (403) | PASS |  |
| C16 | Missing or wrong fields → 400 with the reasons, nothing sent | PASS |  |
| C17 | Unknown content type → 415 | PASS |  |
| C18 | Page script missing (plain form post) → sent, then straight to WhatsApp (303) | PASS |  |
| C19 | Google down → customer still gets in, sign-up kept and marked "to re-send" | PASS |  |
| C20 | …and it reaches the sheet on the next visit, once (no duplicate) | PASS |  |
| C21 | Formula typed in a field is sent as plain text | PASS |  |
| C22 | Without the backup store, Google down → clear "try again" (never lost silently) | PASS |  |
| C23 | Sign-up lists match the website checks (fields, team sizes, turnover) | PASS |  |
| C24 | No secret in any file that gets published | PASS |  |
