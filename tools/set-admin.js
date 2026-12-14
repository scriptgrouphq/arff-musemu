// Create / update the admin account in the local .env (password is stored only as a scrypt hash).
//   npm run set-admin                       (asks for e-mail and password)
//   ADMIN_EMAIL=a@b.c ADMIN_PASSWORD='…' node tools/set-admin.js   (non-interactive)
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), readline = require('readline');
const envPath = path.join(__dirname, '..', '.env');
const ask = (q) => new Promise((r) => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(q, (a) => { rl.close(); r(a); }); });
(async () => {
  const email = (process.env.ADMIN_EMAIL || (await ask('Admin e-mail: '))).trim().toLowerCase();
  const pw = process.env.ADMIN_PASSWORD || (await ask('Admin password: '));
  if (!/^\S+@\S+\.\S+$/.test(email) || pw.length < 10) { console.error('Need a valid e-mail and a password of 10+ characters.'); process.exit(1); }
  const salt = crypto.randomBytes(16), N = 16384;
  const hash = crypto.scryptSync(pw, salt, 32, { N, r: 8, p: 1 }).toString('hex');
  let old = ''; try { old = fs.readFileSync(envPath, 'utf8'); } catch {}
  const keep = old.split(/\r?\n/).filter((l) => l.trim() && !/^(ADMIN_EMAIL|ADMIN_PASSWORD_HASH)=/.test(l));
  if (!keep.some((l) => l.startsWith('SESSION_SECRET='))) keep.push('SESSION_SECRET=' + crypto.randomBytes(32).toString('hex'));
  keep.push('ADMIN_EMAIL=' + email, `ADMIN_PASSWORD_HASH=scrypt$${N}$${salt.toString('hex')}$${hash}`);
  fs.writeFileSync(envPath, keep.join('\n') + '\n', { mode: 0o600 });
  console.log('Saved to .env (git-ignored). Restart the server.');
})();
