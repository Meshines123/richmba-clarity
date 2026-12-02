# Going live: Rich MBA · Business Clarity (do this only after the owner approves)

Nothing here has been run. Target: a small Linux server (for example AWS Lightsail, Ubuntu 24.04, 1 GB), one domain such as `event.richmba.com`.

1. **Server user and Node.js**
   `sudo adduser --system --group richmba` · install Node.js 22 LTS · `sudo mkdir -p /srv/richmba-clarity && sudo chown richmba: /srv/richmba-clarity`
2. **Copy the website** (everything except `data-preview/`, `tests/`, `qa/`, `_old/`) to `/srv/richmba-clarity`.
3. **Data folder.** Start with an empty `data/` folder (do not copy test sign-ups). The Google Form settings are already in `config.json`. `sudo chown -R richmba: /srv/richmba-clarity/data && sudo chmod 700 /srv/richmba-clarity/data`
4. **Settings:** copy `richmba-clarity.env` to `/etc/richmba-clarity.env` (`chmod 600`). In `config.json` set `siteUrl` (`https://event.richmba.com`) and `metaPixelId`.
5. **Start it:** copy `richmba-clarity.service` to `/etc/systemd/system/`, then `sudo systemctl daemon-reload && sudo systemctl enable --now richmba-clarity`. Check: `curl http://127.0.0.1:4360/healthz` → `ok`.
6. **HTTPS:** install Caddy, copy `Caddyfile` to `/etc/caddy/Caddyfile` (change the domain), point the domain's DNS A record to the server, `sudo systemctl reload caddy`. Caddy gets and renews the certificate by itself.
7. **Firewall:** allow only 22 (SSH, your IP if possible), 80 and 443. Port 4360 stays closed (the site listens on 127.0.0.1 only).
8. **Updates:** `sudo apt install unattended-upgrades` for security updates.
9. **Backups:** the site writes a daily backup to `data/backups/`. Also keep a copy off the server: turn on Lightsail automatic daily snapshots, or copy `data/backups/` to S3 / Google Drive every night.
10. **Check after going live:** admin page → Google Sheet → Test connection (green). Make one test sign-up from a phone with `?utm_source=ig&utm_medium=paid&utm_campaign=golive-test`, see it in the sheet, then delete that test row in the sheet and in the admin data.
11. **Meta Ads:** URL parameters `utm_source={{site_source_name}}&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}`.

Restore from a backup: stop the site (`sudo systemctl stop richmba-clarity`), `node tools/restore-backup.js data/backups/signups-YYYY-MM-DD.json.gz`, start it again. Missing sign-ups are added back and copied to the sheet.
