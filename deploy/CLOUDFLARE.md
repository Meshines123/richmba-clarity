# Free hosting: GitHub + Cloudflare Pages

Cost: ₹0. GitHub (free, private repository) keeps the website files; Cloudflare Pages (free plan) publishes them
with HTTPS on its fast network and runs the small sign-up function. Every change pushed to GitHub goes live by itself.

## Why a small function is needed (and not GitHub Pages alone)

A website made only of fixed files cannot do three things this page needs:
1. **Confirm the sign-up reached Google.** A browser sending a Google Form answer from another website cannot read Google's reply, so it would never know if the customer was really saved.
2. **Keep the Google Form address private.** If it were inside the page, anyone could fill your sheet with junk.
3. **Retry when Google has a problem.**

`functions/api/register.js` does these on Cloudflare (free plan: 100,000 requests a day). Nothing else runs on a server.

## What is published

- `dist/` (built by `node tools/build-static.js`): the same page, pictures, videos and styles, the privacy notice,
  a 404 page and the security headers. The phone fills in the next Friday's date itself.
- `functions/api/register.js` and `functions/api/token.js`: checks the form, stops robots (signed form code + hidden trap field + same-site check), sends each NEW sign-up to the Google Form = one row in the Google Sheet, then the page opens WhatsApp.
- Optional backup store (Cloudflare KV "SIGNUPS", free: 1,000 saves a day): keeps a copy of every sign-up, stops repeat sign-ups from adding rows, and re-sends any sign-up Google refused on the next visits.

The admin page, Excel download and daily backups of the Node.js version are not used here: the **Google Sheet is the list** (File → Download → Excel).

## One-time setup (about 30 minutes)

1. **GitHub:** create a free account (or use the company one) and a **private** repository named `richmba-clarity`. Then the files are uploaded (Claude can push them from this PC after you sign in to GitHub once).
2. **Cloudflare:** create a free account at dash.cloudflare.com → Workers & Pages → Create → Pages → **Connect to Git** → choose `richmba-clarity`.
   - Framework preset: None
   - Build command: `node tools/build-static.js`
   - Build output directory: `dist`
   - Environment variables: `NODE_VERSION` = `22`, and `FORM_SECRET` = the long random text in `data/cloudflare-form-secret.txt` on this PC (mark it **Encrypt**). Never put it in GitHub.
   - Save and Deploy. The site appears at `https://richmba-clarity.pages.dev`.
3. **Backup store (recommended):** Workers & Pages → KV → Create namespace `richmba-signups`. Then the Pages project → Settings → Bindings → Add → KV namespace → Variable name `SIGNUPS` → `richmba-signups`. Redeploy (Deployments → … → Retry deployment).
4. **Your address:** Pages project → Custom domains → add `event.richmba.com` (or any name you like). If richmba.com's DNS is elsewhere, add the CNAME record Cloudflare shows at your domain company.
5. **Spam limit (optional, free):** Security → WAF → Rate limiting rules → URI path equals `/api/register` → 5 requests per 10 seconds per IP → Block.
6. **Meta Pixel:** put the Pixel ID in `config.json → metaPixelId`, push the change; Cloudflare republishes by itself.
7. **Check:** open the live address on a phone, sign up with a name starting "TEST", see the row in the Google Sheet, then delete it.

## Keep it working

- Google Form: never delete and re-create questions (renaming is fine), keep it published, keep "Restrict to users…" and "Limit to 1 response" off. The website fills that form; Google does not document this use for developers, so if Google ever changes it, sign-ups are kept in the backup store and re-sent once fixed.
- Pictures and videos are cached by phones for a year: give a changed picture a new file name.
- Check locally before pushing: `node tools/build-static.js` then `node tools/cloudflare-local.mjs 4370` (sends to the real Google Form) and `node tests/cloudflare-tests.mjs` (pretend Google).
