# Free hosting: GitHub Pages + Google Form

Cost: ₹0. No other service. GitHub publishes the `docs/` folder; the visitor's phone sends each sign-up straight to
the company Google Form ("Rich MBA – Business Clarity Sign-ups (Form)", support@richmba.com), which adds a row to
the linked Google Sheet. Then the phone opens the WhatsApp community.

## Update the website

1. Change what you need (texts in `config.json`, pictures in `assets/`).
2. `node tools/build-static.js` → rebuilds `docs/`.
3. Check on this PC: `node tools/preview-docs.js 4370` → http://localhost:4370/richmba-clarity/ (a test sign-up goes to the REAL sheet; name it "TEST" and delete the row after).
4. Upload (push) to GitHub. GitHub Pages republishes in about a minute.

## One-time GitHub setup

1. Repository `richmba-clarity` (must be **Public** on a free GitHub account for Pages to work; nothing private is in it: customer data stays in the Google Sheet, and `data/`, `data-preview/` are never uploaded).
2. Repository → Settings → Pages → Source: **Deploy from a branch** → Branch `main`, folder **/docs** → Save.
3. Address: `https://<your-github-name>.github.io/richmba-clarity/`.
4. Your own address (optional, e.g. `event.richmba.com`): set `config.json → githubPages.customDomain`, rebuild, push; then Settings → Pages → Custom domain, and add the CNAME record GitHub shows at your domain company. Tick **Enforce HTTPS**.
5. Meta Pixel: `config.json → metaPixelId`, rebuild, push. Set `siteUrl` to the live address so WhatsApp/Facebook previews show the picture.

## Limits of this free method (honest)

- The phone sends the answer to Google Forms the way Google's own form page does. Google does not document this use for developers and can change it; if it ever stops working, the form shows no new rows, so check the sheet after each campaign starts.
- Google does not let another website read its reply, so the page cannot confirm Google saved the row. If the phone has no internet, the customer sees "try again". A rare Google-side problem would not be noticed by the page.
- The Google Form address is inside the page, so someone could send junk rows to the form directly. The page itself blocks robot-speed sends and a hidden trap field; delete junk rows in the sheet if it ever happens.
- A repeat sign-up from the same phone for the same Friday is not sent twice; from another phone it adds a new row (the sheet can be filtered by WhatsApp Number).
- GitHub Pages cannot send security headers; the security policy is inside the page instead (`<meta http-equiv="Content-Security-Policy">`). Clickjacking protection (frame blocking) is not possible on GitHub Pages.

## Keep the form working

Never delete and re-create questions (renaming is fine). Keep it published. Keep "Restrict to users…" and "Limit to 1 response" off.
