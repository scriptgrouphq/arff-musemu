// borders.js — the "Armenia's borders by year" explorer (eras.json), now drawn on the main atlas
// instead of in a separate little map. Same data, same confidence/dispute/source information.

import { CONFIDENCE, KEY_YEARS } from './legacy-data.js?v=20261214b';
import { state, esc } from './data.js?v=20261214b';

const $ = (id) => document.getElementById(id);
const yearLabel = (y) => (y < 0 ? 'Ք.ա. ' + Math.ceil(-y) : String(Math.floor(y)));

export class BordersExplorer {
  constructor({ atlas, panel, onToggle }) {
    this.atlas = atlas;
    this.panel = panel;
    this.onToggle = onToggle || (() => {});
    this.year = 2026;
    this.bc = false;
    this.wide = false;
    this.isOpen = false;
    this._build();
  }

  _build() {
    $('amkr').innerHTML = KEY_YEARS.map((k) => `<button type="button" class="amk" data-y="${k[0]}">${k[1]}</button>`).join('');
    const sync = () => {
      const r = +$('aminp').value || 0;
      this.set(this.bc ? -r : r);
    };
    $('aminp').oninput = sync;
    $('ambc').onclick = () => {
      this.bc = !this.bc;
      sync();
    };
    $('amm').onclick = () => this.set(this.year - 1);
    $('amp').onclick = () => this.set(this.year + 1);
    $('amsl').oninput = (e) => this.set(+e.target.value);
    $('amw').onclick = () => {
      this.wide = !this.wide;
      $('amw').classList.toggle('on', this.wide);
      this.refresh(true);
    };
    $('amkr').querySelectorAll('.amk').forEach((b) => (b.onclick = () => this.set(+b.dataset.y)));
    $('amx').onclick = () => this.close();
  }

  eraFor(y) {
    const eras = state.eras;
    let list = eras.filter((n) => y >= Math.floor(n.y0) && y <= n.y1);
    if (list.length > 4) list = list.sort((a, b) => a.y1 - a.y0 - (b.y1 - b.y0)).slice(0, 4);
    if (list.length) return { list, gap: false };
    const prev = eras.filter((n) => n.y1 < y).sort((a, b) => b.y1 - a.y1)[0];
    return { list: prev ? [prev] : [eras[0]], gap: true };
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.panel.hidden = false;
    requestAnimationFrame(() => this.panel.classList.add('open'));
    this.onToggle(true);
    this.refresh(true);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.panel.classList.remove('open');
    setTimeout(() => !this.isOpen && (this.panel.hidden = true), 300);
    this.atlas.setEra(null);
    this.onToggle(false);
  }

  toggle() {
    this.isOpen ? this.close() : this.open();
  }

  set(y, fit = false) {
    this.year = Math.max(-900, Math.min(2026, Math.round(y)));
    this.bc = this.year < 0;
    $('aminp').value = Math.abs(this.year);
    $('ambc').classList.toggle('on', this.bc);
    this.refresh(fit);
  }

  refresh(fit = false) {
    if (!this.isOpen) return;
    const sel = this.eraFor(this.year);
    const modern = this.atlas.armenia ? this.atlas.armenia.rings : [];
    this.atlas.setEra({ ...sel, modernRings: modern });
    $('amyr').textContent = yearLabel(this.year);
    $('amsl').value = this.year;
    $('amkr').querySelectorAll('.amk').forEach((b) => b.classList.toggle('on', +b.dataset.y === this.year));
    this._info(sel);
    // frame the geography of the selected era
    const pts = [];
    if (this.wide) pts.push([30, 30.5], [52, 45]);
    else
      sel.list.forEach((e) => {
        const modernEra = e.use === 'modern' || !(e.polygons || []).length;
        if (modernEra) this.atlas.armenia && this.atlas.armenia.polygons.forEach((p) => p[0].forEach((c) => pts.push(c)));
        else (e.polygons || []).forEach((r) => r.forEach((c) => pts.push(c)));
        (e.extra_polygons || []).forEach((x) => x.ring.forEach((c) => pts.push(c)));
      });
    if (pts.length) {
      const key = pts.length + ':' + sel.list.map((e) => e.id).join(',') + this.wide;
      if (fit || key !== this._frameKey) {
        this._frameKey = key;
        const pad = innerWidth < 800 ? 40 : 80;
        this.atlas.fit(pts, { padL: pad, padT: pad + 40, padB: pad + 90, padR: innerWidth < 800 ? pad : 400, maxZoom: 8.2, duration: 1100 });
      }
    }
  }

  _info({ list, gap }) {
    const first = list[0];
    const fallback = CONFIDENCE[first.confidence] || CONFIDENCE.medium;
    let html = list
      .map((a) => {
        const c = CONFIDENCE[a.confidence] || fallback;
        return `<div class="ame">
          <h3 class="amn">${esc(a.name_hy)}</h3>
          <p class="amy">${yearLabel(a.y0)} — ${yearLabel(a.y1)}${a.capital ? ` · Մայրաքաղաք՝ <b>${esc(a.capital.name_hy)}</b>${a.capital.now && a.capital.now !== a.capital.name_hy ? ` (${esc(a.capital.now)})` : ''}` : ''}</p>
          <p>${esc(a.note_hy || '')}</p>
          <span class="amb" data-conf="${esc(a.confidence || 'medium')}">${esc(c[0])}</span>
        </div>`;
      })
      .join('');
    if (gap) html = '<p class="amg">Այս թուականին համար հաստատուած պետական սահման չկայ. ցուցադրուած է վերջին յայտնի սահմանը:</p>' + html;
    const extra = list
      .map((a) => {
        const src = (a.sources || []).map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 46))}</a>`).join('<br>');
        return `${esc(a.disputes || '')}${src ? '<br>' + src : ''}`;
      })
      .join('<hr>');
    html += `<details class="amd"><summary>Բանավէճ եւ աղբիւրներ</summary><div>${extra}</div></details>`;
    $('aminfo').innerHTML = html;
  }
}
