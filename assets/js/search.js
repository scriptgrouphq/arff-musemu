// search.js — one index over events, people, places, phases, archival images and the
// institutional sections. Classical / reformed Armenian spellings are folded together.

import { state, esc, cleanTitle, phaseRange } from './data.js?v=20261214b';
import { PHASES, CATEGORIES, PERSON_KINDS } from './legacy-data.js?v=20261214b';
import { trapFocus, kindLabel } from './viewer.js?v=20261214b';

/** Fold for matching: lower-case, classical→reformed approximations, strip punctuation. */
export function fold(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/և/g, 'եւ')
    .replace(/իւ/g, 'յու')
    .replace(/եա/g, 'յա')
    .replace(/([^ո])ւ/g, '$1վ')
    .replace(/^ւ/g, 'վ')
    .replace(/է/g, 'ե')
    .replace(/օ/g, 'ո')
    .replace(/յ/g, '')
    .replace(/[«»"'՝՛՜՞՚.,:;!?()\[\]—–\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const TYPES = [
  ['all', 'Բոլորը'],
  ['event', 'Դէպքեր'],
  ['person', 'Դէմքեր'],
  ['place', 'Վայրեր'],
  ['image', 'Արխիւ'],
  ['phase', 'Փուլեր'],
  ['about', 'Կուսակցութիւնը'],
];

export class Search {
  constructor(root, { onAction, aboutIndex }) {
    this.root = root;
    this.input = root.querySelector('#sQuery');
    this.res = root.querySelector('#sResults');
    this.filters = root.querySelector('.search-filters');
    this.onAction = onAction;
    this.aboutIndex = aboutIndex || (() => []);
    this.type = 'all';
    this.isOpen = false;
    this.sel = 0;
    this.items = null;
    this.filters.innerHTML = TYPES.map(([k, l]) => `<button type="button" class="chip${k === 'all' ? ' on' : ''}" data-type="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('');
    this.filters.addEventListener('click', (e) => {
      const b = e.target.closest('[data-type]');
      if (!b) return;
      this.type = b.dataset.type;
      this.filters.querySelectorAll('[data-type]').forEach((x) => {
        x.classList.toggle('on', x === b);
        x.setAttribute('aria-pressed', x === b);
      });
      this.run();
      this.input.focus();
    });
    let t = 0;
    this.input.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => this.run(), 90);
    });
    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) return this.close();
      const r = e.target.closest('[data-hit]');
      if (r) this.choose(+r.dataset.hit);
    });
  }

  build() {
    const items = [];
    const add = (o) => {
      o.f = fold(o.title + ' ' + (o.alt || ''));
      o.b = fold(o.body || '');
      items.push(o);
    };
    state.events.forEach((e) =>
      add({
        type: 'event',
        title: cleanTitle(e.title),
        meta: `${e.date} · ${e.place}`,
        tag: (CATEGORIES[e.cat] || [''])[0],
        snippet: e.lead,
        body: [e.lead, e.date, e.place, ...(e.body || []), ...(e.pts || []), e.arf || '', String(Math.floor(e.y))].join(' '),
        act: ['goto-event', { gi: e.gi }],
        y: e.y,
      })
    );
    state.directory.forEach((d) =>
      add({
        type: 'person',
        title: d.name,
        alt: d.alt || '',
        meta: [d.born, d.died].filter(Boolean).join(' — '),
        tag: PERSON_KINDS[d.kind] || 'Դէմք',
        snippet: d.role,
        body: [d.role, d.pob, ...d.entries.map((p) => p.bio || ''), ...d.entries.flatMap((p) => p.deeds || [])].join(' '),
        act: ['person-dir', { id: d.id }],
      })
    );
    state.places.forEach((p) =>
      add({
        type: 'place',
        title: p.name,
        alt: (p.other || []).join(' ') + ' ' + (p.curHy || '') + ' ' + (p.cur || ''),
        meta: p.curHy || '',
        tag: p.kind === 'site' ? 'Պատմական վայր' : 'Քաղաք',
        snippet: (p.then || '').slice(0, 160),
        body: [p.then, p.now, ...(p.arf || [])].join(' '),
        act: ['place', { id: p.id }],
      })
    );
    state.content.forEach((c, i) =>
      add({
        type: 'phase',
        title: `Փուլ ${PHASES[i].r} · ${cleanTitle(c.phase.title)}`,
        meta: phaseRange(i),
        tag: 'Փուլ',
        snippet: c.phase.kicker,
        body: (c.phase.essay || []).join(' '),
        act: ['goto-phase', { phi: i }],
      })
    );
    state.archive.forEach((r) =>
      add({
        type: 'image',
        title: r.title || r.caption,
        meta: [r.date, r.where].filter(Boolean).join(' · '),
        tag: kindLabel(r.kind),
        snippet: r.caption,
        body: [r.caption, r.alt, r.note].join(' '),
        act: ['image', { id: r.id }],
        thumb: r.thumb || r.src,
      })
    );
    this.aboutIndex().forEach((s) => add({ type: 'about', ...s }));
    this.items = items;
  }

  open(q = '') {
    if (!this.items) this.build();
    this.lastFocus = document.activeElement;
    this.root.hidden = false;
    requestAnimationFrame(() => this.root.classList.add('open'));
    this.isOpen = true;
    if (q) this.input.value = q;
    this.run();
    setTimeout(() => this.input.focus(), 30);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('open');
    setTimeout(() => !this.isOpen && (this.root.hidden = true), 220);
    if (this.lastFocus && this.lastFocus.focus) this.lastFocus.focus({ preventScroll: true });
  }

  query(q) {
    const terms = fold(q).split(' ').filter((t) => t.length > 0);
    if (!terms.length) return [];
    const out = [];
    for (const it of this.items) {
      if (this.type !== 'all' && it.type !== this.type) continue;
      let score = 0;
      let ok = true;
      for (const t of terms) {
        const inT = it.f.indexOf(t);
        if (inT >= 0) score += inT === 0 || it.f[inT - 1] === ' ' ? 12 : 7;
        else if (it.b.indexOf(t) >= 0) score += 2;
        else {
          ok = false;
          break;
        }
      }
      if (ok) out.push([score + (it.type === 'event' ? 0.5 : 0), it]);
    }
    return out.sort((a, b) => b[0] - a[0]).slice(0, 60).map((x) => x[1]);
  }

  run() {
    const q = this.input.value.trim();
    if (!q) {
      this.hits = [];
      this.res.innerHTML = `<div class="search-empty"><p>Գրեցէք անուն, վայր, տարեթիւ կամ բառ։</p><div class="chip-row">${['Միքայէլեան', 'Խանասոր', 'Սասուն', '1896', 'Դրօշակ', 'Ծրագիր']
        .map((s) => `<button type="button" class="chip" data-suggest="${esc(s)}">${esc(s)}</button>`)
        .join('')}</div></div>`;
      this.res.querySelectorAll('[data-suggest]').forEach((b) =>
        b.addEventListener('click', () => {
          this.input.value = b.dataset.suggest;
          this.run();
          this.input.focus();
        })
      );
      return;
    }
    this.hits = this.query(q);
    this.sel = 0;
    if (!this.hits.length) {
      this.res.innerHTML = `<div class="search-empty"><p>«${esc(q)}» — արդիւնք չկայ։ Փորձեցէք այլ ուղղագրութիւն կամ աւելի կարճ բառ։</p></div>`;
      return;
    }
    const label = Object.fromEntries(TYPES);
    this.res.innerHTML = `<p class="search-count">${this.hits.length} արդիւնք</p>` + this.hits
      .map(
        (h, i) => `<button type="button" class="hit${i === 0 ? ' on' : ''}" role="option" aria-selected="${i === 0}" data-hit="${i}" id="hit${i}">
        ${h.thumb ? `<img src="${esc(h.thumb)}" alt="" loading="lazy">` : `<span class="hit-type">${esc(label[h.type] || '')}</span>`}
        <span class="hit-main"><b>${esc(h.title)}</b><small>${esc([h.tag, h.meta].filter(Boolean).join(' · '))}</small>${h.snippet ? `<em>${esc(h.snippet)}</em>` : ''}</span>
      </button>`
      )
      .join('');
    this.input.setAttribute('aria-activedescendant', 'hit0');
  }

  move(d) {
    if (!this.hits || !this.hits.length) return;
    this.sel = (this.sel + d + this.hits.length) % this.hits.length;
    this.res.querySelectorAll('.hit').forEach((n, i) => {
      n.classList.toggle('on', i === this.sel);
      n.setAttribute('aria-selected', i === this.sel);
    });
    const cur = this.res.querySelector(`#hit${this.sel}`);
    if (cur) cur.scrollIntoView({ block: 'nearest' });
    this.input.setAttribute('aria-activedescendant', `hit${this.sel}`);
  }

  choose(i) {
    const h = this.hits && this.hits[i];
    if (!h) return;
    this.close();
    this.onAction(h.act[0], { ...h.act[1] });
  }

  onKey(e) {
    if (!this.isOpen) return false;
    if (e.key === 'Escape') this.close();
    else if (e.key === 'ArrowDown') this.move(1);
    else if (e.key === 'ArrowUp') this.move(-1);
    else if (e.key === 'Enter' && document.activeElement === this.input) this.choose(this.sel);
    else if (e.key === 'Tab') return trapFocus(e, this.root), true;
    else return true;
    e.preventDefault();
    return true;
  }
}
