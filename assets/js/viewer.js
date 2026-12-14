// viewer.js — full-size archival image viewer with caption, attribution and source page.
// Accessible dialog: focus moves in, Esc / arrows work, focus returns to the opener.

import { state, esc, eventById } from './data.js?v=20261214b';
import { citeLabel, citeLocator } from './media.js?v=20261214b';

const KIND = {
  person: 'Դիմանկար',
  group: 'Խմբանկար',
  event: 'Պատմական դէպք',
  congress: 'Ժողով',
  military: 'Զինեալ գործողութիւն',
  organization: 'Կազմակերպութիւն',
  publication: 'Հրատարակութիւն',
  place: 'Վայր',
  document: 'Վաւերագիր',
  map: 'Քարտէզ',
  symbol: 'Խորհրդանիշ',
};
export const kindLabel = (k) => KIND[k] || 'Պատկեր';
export const KINDS = KIND;

export class Viewer {
  constructor(root, { onAction }) {
    this.root = root;
    this.img = root.querySelector('.viewer-fig img');
    this.meta = root.querySelector('.viewer-meta');
    this.kicker = root.querySelector('.viewer-kicker');
    this.onAction = onAction;
    this.list = [];
    this.i = 0;
    this.isOpen = false;
    root.addEventListener('click', (e) => {
      const v = e.target.closest('[data-v]');
      if (v) {
        if (v.dataset.v === 'close') return this.close();
        return this.step(v.dataset.v === 'next' ? 1 : -1);
      }
      const a = e.target.closest('[data-act]');
      if (a) {
        this.close();
        this.onAction(a.dataset.act, { ...a.dataset });
        return;
      }
      if (e.target === root) this.close();
    });
    this.img.addEventListener('error', () => this.root.classList.add('img-missing'));
    this.img.addEventListener('load', () => this.root.classList.remove('img-missing'));
  }

  open(id, ctx = []) {
    const ids = (ctx && ctx.length ? ctx : [id]).filter((x) => state.archiveById[x]);
    if (!state.archiveById[id]) return;
    this.list = ids.includes(id) ? ids : [id];
    this.i = this.list.indexOf(id);
    this.lastFocus = document.activeElement;
    this.root.hidden = false;
    requestAnimationFrame(() => this.root.classList.add('open'));
    this.isOpen = true;
    this.render();
    this.root.querySelector('[data-v="close"]').focus({ preventScroll: true });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('open');
    setTimeout(() => !this.isOpen && (this.root.hidden = true), 260);
    if (this.lastFocus && this.lastFocus.focus) this.lastFocus.focus({ preventScroll: true });
  }

  step(d) {
    if (this.list.length < 2) return;
    this.i = (this.i + d + this.list.length) % this.list.length;
    this.render();
  }

  render() {
    const r = state.archiveById[this.list[this.i]];
    this.root.querySelectorAll('[data-v="prev"],[data-v="next"]').forEach((b) => (b.hidden = this.list.length < 2));
    this.kicker.textContent = `${kindLabel(r.kind)}${this.list.length > 1 ? ` · ${this.i + 1} / ${this.list.length}` : ''}`;
    this.img.src = r.full || r.src;
    this.img.alt = r.alt || r.caption || '';
    const c = r.source || {};
    const links = r.links || {};
    const evs = (links.event || []).map(eventById).filter(Boolean);
    const ppl = (links.person || []).map((id) => state.dirById[id]).filter(Boolean);
    const pls = (links.place || []).map((id) => state.placeById[id]).filter(Boolean);
    const row = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '');
    this.meta.innerHTML = `
      <h2>${esc(r.title || r.caption || '')}</h2>
      ${r.caption && r.caption !== r.title ? `<p class="v-cap">${esc(r.caption)}</p>` : ''}
      ${r.note ? `<p class="v-note">${esc(r.note)}</p>` : ''}
      <dl class="d-meta">
        ${row('Թուական', esc(r.date || ''))}
        ${row('Վայր', esc(r.where || ''))}
        ${row('Աղբիւր', esc(citeLabel(c)))}
        ${row('Տեղորոշում', esc(citeLocator(c)))}
        ${row('Վերագրում', esc(r.attribution || ''))}
      </dl>
      ${
        evs.length || ppl.length || pls.length
          ? `<h4>Առնչուող նիւթեր</h4><div class="chip-row">
        ${evs.map((e) => `<button type="button" class="chip-ev" data-act="goto-event" data-gi="${e.gi}"><b>${esc(e.title)}</b><small>${esc(e.date)}</small></button>`).join('')}
        ${ppl.map((p) => `<button type="button" class="chip-ev" data-act="person-dir" data-id="${esc(p.id)}"><b>${esc(p.name)}</b><small>Դէմք</small></button>`).join('')}
        ${pls.map((p) => `<button type="button" class="chip-ev" data-act="place" data-id="${esc(p.id)}"><b>${esc(p.name)}</b><small>Վայր</small></button>`).join('')}
      </div>`
          : ''
      }`;
  }

  onKey(e) {
    if (!this.isOpen) return false;
    if (e.key === 'Tab') return trapFocus(e, this.root), true;
    if (e.key === 'Escape') this.close();
    else if (e.key === 'ArrowRight') this.step(1);
    else if (e.key === 'ArrowLeft') this.step(-1);
    else return true;
    e.preventDefault();
    return true;
  }
}

export function trapFocus(e, root) {
  const f = [...root.querySelectorAll('button:not([hidden]):not([disabled]),a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter((n) => n.offsetParent !== null);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    last.focus();
    e.preventDefault();
  } else if (!e.shiftKey && document.activeElement === last) {
    first.focus();
    e.preventDefault();
  }
}
