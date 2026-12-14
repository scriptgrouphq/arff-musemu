// auth.js — local admin session. The museum is open to everyone (visitor = read & see everything);
// editing tools (add / delete music) appear only for a signed-in admin. On a static host (GitHub Pages)
// there is no /api, so the site simply stays in visitor mode.

const $ = (id) => document.getElementById(id);
export const auth = { admin: false, email: null, enabled: false };
const listeners = [];
export const onAuth = (fn) => (listeners.push(fn), fn(auth));

function apply() {
  document.body.classList.toggle('is-admin', auth.admin);
  document.body.classList.toggle('visitor', !auth.admin);
  const b = $('bAuth');
  if (b) {
    b.hidden = !auth.enabled;
    b.classList.toggle('on', auth.admin);
    b.title = auth.admin ? 'Ելք (' + auth.email + ')' : 'Ադմինի մուտք';
    b.querySelector('span').textContent = auth.admin ? 'Ելք' : 'Մուտք';
  }
  listeners.forEach((f) => f(auth));
}

export async function api(path, opts = {}) {
  const r = await fetch(path, { credentials: 'same-origin', ...opts, headers: { 'X-Requested-With': 'arf', ...(opts.headers || {}) } });
  let data = null;
  try { data = await r.json(); } catch {}
  return { ok: r.ok, status: r.status, data };
}

export async function initAuth() {
  document.body.classList.add('visitor');
  try {
    const r = await fetch('api/me', { credentials: 'same-origin', headers: { 'X-Requested-With': 'arf' } });
    const ct = r.headers.get('content-type') || '';
    if (r.ok && ct.includes('json')) {
      const d = await r.json();
      auth.admin = !!d.admin; auth.email = d.email; auth.enabled = !!d.authEnabled;
    }
  } catch {}
  apply();

  const box = $('authBox'), form = $('authForm'), err = $('authErr');
  const close = () => { box.hidden = true; err.textContent = ''; form.reset(); };
  $('bAuth').onclick = async () => {
    if (auth.admin) {
      await api('api/logout', { method: 'POST' });
      auth.admin = false; auth.email = null; apply();
      return;
    }
    box.hidden = false;
    $('authEmail').focus();
  };
  $('authCancel').onclick = close;
  box.addEventListener('pointerdown', (e) => e.target === box && close());
  addEventListener('keydown', (e) => e.key === 'Escape' && !box.hidden && close());
  form.onsubmit = async (e) => {
    e.preventDefault();
    err.textContent = '';
    const r = await api('api/login', { method: 'POST', body: JSON.stringify({ email: $('authEmail').value, password: $('authPw').value }) });
    if (r.ok && r.data && r.data.admin) {
      auth.admin = true; auth.email = r.data.email; apply(); close();
    } else {
      err.textContent = r.status === 429 ? 'Չափազանց շատ փորձ. քիչ ետք կրկին փորձեցէք։' : 'Էլ. փոստը կամ գաղտնաբառը սխալ է։';
      $('authPw').value = '';
    }
  };
}

/* Deterrents for visitors (not a security boundary — nothing on screen can be made un-copyable). */
export function guardVisitor() {
  const isMedia = (t) => t && t.closest && t.closest('img,canvas,video,.viewer,.plate,.cover,.fig');
  document.addEventListener('contextmenu', (e) => { if (!auth.admin && isMedia(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', (e) => { if (!auth.admin && isMedia(e.target)) e.preventDefault(); });
  document.addEventListener('keydown', (e) => {
    if (auth.admin) return;
    if ((e.ctrlKey || e.metaKey) && /^[sSpP]$/.test(e.key) && !/INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) e.preventDefault();
  });
}
