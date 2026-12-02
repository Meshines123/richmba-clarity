// Restore sign-ups from a daily backup (data/backups/signups-YYYY-MM-DD.json.gz).
//
//   1. Stop the website first.
//   2. node tools/restore-backup.js data/backups/signups-2026-12-04.json.gz [--data-dir=data]
//   3. Start the website again. Restored sign-ups are copied to the Google Sheet by themselves.
//
// Nothing is deleted or overwritten: sign-ups already in data/registrations.jsonl stay as they are and
// only the ones missing from it are added back. The current file is copied to registrations.before-restore-<time>.jsonl first.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const file = process.argv[2];
const dirArg = (process.argv.find((a) => a.startsWith('--data-dir=')) || '').slice(11);
const DATA = path.resolve(dirArg || path.join(__dirname, '..', 'data'));
if (!file || !fs.existsSync(file)) { console.error('Usage: node tools/restore-backup.js <backup .json.gz file> [--data-dir=folder]'); process.exit(2); }

const backup = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));
const saved = Array.isArray(backup.rows) ? backup.rows : [];
const FILE = path.join(DATA, 'registrations.jsonl');
let rows = [];
try { rows = fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { /* empty or missing */ }

const have = new Set(rows.map((r) => r.id));
const haveKey = new Set(rows.map((r) => r.phone + '|' + r.event));
const add = saved.filter((r) => r && r.id && !have.has(r.id) && !haveKey.has(r.phone + '|' + r.event))
  .map((r) => Object.assign({}, r, { sync: { s: 'pending', tries: 0, next: 0 } }));

fs.mkdirSync(DATA, { recursive: true });
if (fs.existsSync(FILE)) fs.copyFileSync(FILE, path.join(DATA, 'registrations.before-restore-' + Date.now() + '.jsonl'));
const all = rows.concat(add);
fs.writeFileSync(FILE + '.tmp', all.map((r) => JSON.stringify(r)).join('\n') + (all.length ? '\n' : ''), { mode: 0o600 });
fs.renameSync(FILE + '.tmp', FILE);
console.log('Backup from ' + backup.at + ': ' + saved.length + ' sign-ups. Already here: ' + (saved.length - add.length) + '. Added back: ' + add.length + '.');
