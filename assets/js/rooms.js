// rooms.js — the museum's reference sections, rendered as full pages over the Journey:
//   Library (book cards → story pages) · Characters (portrait cards → profile pages)
//   Cities & regions (cover cards → city pages) · Archive (gallery → viewer)
// All text comes from the data layer; this module only arranges it.
// One filter pattern everywhere: a compact bar, a Show/Hide panel, active-filter count and reset.

import { state, esc, cleanTitle, pad2, phaseRange, imagesFor, eventById } from './data.js?v=20261214b';
import { PHASES, CATEGORIES, PERSON_KINDS, PERSON_KINDS_PLURAL } from './legacy-data.js?v=20261214b';
import { figureHtml, portraitHtml, refsHtml, imgTag, monogram } from './media.js?v=20261214b';
import { KINDS, kindLabel } from './viewer.js?v=20261214b';
import { fold } from './search.js?v=20261214b';

/* ───────── shared helpers ───────── */

export const PLACE_CATS = {
  capital: 'Մայրաքաղաքներ',
  city: 'Քաղաքներ',
  region: 'Պատմական շրջաններ',
  battle: 'Կռիւ եւ ինքնապաշտպանութիւն',
  sacred: 'Վանքեր եւ սրբավայրեր',
  memory: 'Յիշատակի վայրեր',
  org: 'Կազմակերպական կեդրոններ',
  diaspora: 'Սփիւռքի կեդրոններ',
};

const LEGEND_LABEL = { trad: 'Աւանդութիւն', fact: 'Փաստ', interp: 'Մեկնաբանութիւն' };
const words = (s) => String(s || '').split(/\s+/).filter(Boolean).length;
export const readMinutes = (e) => Math.max(2, Math.round(words([e.lead, ...(e.body || []), e.arf, e.legend && e.legend.t, e.note].join(' ')) / 170));

/** Cover image for a story: its first archival image, else its map cover. */
export function storyCover(e) {
  const img = imagesFor('event', e.id)[0];
  return img ? { src: img.src, archival: true, rec: img } : { src: `assets/images/covers/ev-${e.id}.webp`, archival: false };
}
/** Cover image for a place: landmark photograph if registered, else its map cover. */
export function placeCover(p) {
  if (p.cover && p.cover.src) return { src: p.cover.src, photo: true, credit: p.cover };
  const img = imagesFor('place', p.id)[0];
  if (img) return { src: img.src, photo: true, rec: img };
  return { src: `assets/images/covers/pl-${p.id}.webp`, photo: false };
}

/** Events linked to a place: those listed on the place plus events within ~25 km. */
export function placeEvents(p) {
  const ids = new Set(p.ev || []);
  state.events.forEach((e) => {
    if (Math.abs(e.lat - p.lat) < 0.22 && Math.abs(e.lon - p.lon) < 0.28) ids.add(e.id);
  });
  return [...ids].map(eventById).filter(Boolean).sort((a, b) => a.y - b.y);
}
export const eventPlaces = (e) => state.places.filter((p) => placeEvents(p).includes(e));
const eventPeople = (e) => [...new Set((e.people || []).map((u) => state.people[u] && state.people[u].dir).filter(Boolean))];
const personEvents = (d) => d.ev.map(eventById).filter(Boolean).sort((a, b) => a.y - b.y);
const phaseLabel = (phi) => `Փուլ ${PHASES[phi].r} · ${PHASES[phi].s}`;

function yearsOf(d) {
  const y = (s) => {
    const m = /(\d{4})/.exec(s || '');
    return m ? m[1] : '';
  };
  const a = y(d.born), b = y(d.died);
  return a || b ? `${a || '?'} — ${b || ''}`.trim() : '';
}

/* ───────── filter bar (shared Show/Hide pattern) ───────── */

function filterBar(room, { q, qph, groups, sort }) {
  const f = room.f;
  const active = groups.reduce((n, g) => n + (f[g.key] && f[g.key] !== 'all' ? 1 : 0), 0);
  return `<div class="fbar">
    <label class="fbar-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
      <span class="sr">${esc(qph)}</span><input type="search" data-q value="${esc(q || '')}" placeholder="${esc(qph)}"></label>
    ${
      sort
        ? `<label class="fbar-sort"><span>Դասաւորել</span><select data-sort>${sort.options.map(([v, l]) => `<option value="${v}"${f.sort === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`
        : ''
    }
    <button type="button" class="fbar-toggle" data-ftoggle aria-expanded="${room.fopen ? 'true' : 'false'}" aria-controls="fpanel">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>
      <span>${room.fopen ? 'Թաքցնել զտիչները' : 'Ցուցադրել զտիչները'}</span>${active ? `<em>${active}</em>` : ''}
    </button>
    ${active || q ? `<button type="button" class="fbar-reset" data-freset>Մաքրել</button>` : ''}
  </div>
  <div class="fpanel${room.fopen ? ' open' : ''}" id="fpanel"><div class="fpanel-in">
    ${groups
      .map(
        (g) => `<div class="fgroup" role="group" aria-label="${esc(g.label)}"><h4>${esc(g.label)}</h4><div class="chip-group">${g.options
          .map(([v, l, n]) => `<button type="button" class="chip${(f[g.key] || 'all') === v ? ' on' : ''}" data-f="${g.key}" data-v="${esc(v)}" aria-pressed="${(f[g.key] || 'all') === v}">${esc(l)}${n != null ? `<em>${n}</em>` : ''}</button>`)
          .join('')}</div></div>`
      )
      .join('')}
  </div></div>`;
}

/* ───────── page frame ───────── */

const head = (kicker, title, lead, extra = '') => `<header class="vh">
  <p class="eyebrow"><b>${esc(kicker)}</b></p>
  <h1 class="vh-title" id="roomTitle">${esc(title)}</h1>
  ${lead ? `<p class="vh-lead">${esc(lead)}</p>` : ''}
  ${extra}
</header>`;

const backBtn = (route, label) => `<button type="button" class="back-link" data-act="route" data-route="${route}"><i aria-hidden="true">←</i> ${esc(label)}</button>`;

/* ═════════════════════════ Rooms ═════════════════════════ */

const LISTS = {
  library: { kicker: 'Գրադարան', title: 'Պատմութեան գրադարան', lead: 'Դաշնակցութեան եւ հայ ժողովուրդի պատմութիւնը՝ առանձին պատմութիւններով։ Իւրաքանչիւր գիրք կը պատմէ դէպք մը, իր դէմքերով, վայրերով եւ աղբիւրներով։' },
  people: { kicker: 'Դէմքեր', title: 'Պատմական դէմքեր', lead: 'Հիմնադիրներ, ֆետայիներ, հրամանատարներ, մտաւորականներ եւ գործիչներ՝ իրենց կեանքով, գործով եւ պատմական դէպքերով։' },
  places: { kicker: 'Քաղաքներ եւ շրջաններ', title: 'Քաղաքներ եւ շրջաններ', lead: 'Հայկական պատմութեան եւ Դաշնակցութեան գործունէութեան վայրերը՝ Հայաստանէն մինչեւ Սփիւռք։' },
  archive: { kicker: 'Արխիւ', title: 'Թուանշային արխիւ', lead: 'Լուսանկարներ, վաւերագրեր, թերթեր եւ խորհրդանիշներ՝ իրենց աղբիւրով ու էջով։' },
};

export class Rooms {
  constructor(root, { onAction }) {
    this.root = root;
    this.inner = root.querySelector('.room-inner');
    this.onAction = onAction;
    this.name = null;
    this.detail = null;
    this.state = {
      library: { f: { cat: 'all', phase: 'all', sort: 'chrono' }, q: '', fopen: false },
      people: { f: { kind: 'all', phase: 'all', sort: 'chrono' }, q: '', fopen: false },
      places: { f: { cat: 'all', region: 'all', sort: 'name' }, q: '', fopen: false },
      archive: { f: { kind: 'all' }, q: '', fopen: false },
    };
    root.addEventListener('click', (e) => this._click(e));
    root.addEventListener('input', (e) => {
      if (e.target.matches('[data-q]')) {
        this.state[this.name].q = e.target.value;
        this._list();
      }
    });
    root.addEventListener('change', (e) => {
      if (e.target.matches('[data-sort]')) {
        this.state[this.name].f.sort = e.target.value;
        this._list();
      }
    });
  }

  get isOpen() {
    return !!this.name;
  }

  /** Open a section list, or a detail page when `id` is given. */
  open(name, id = null) {
    if (!LISTS[name]) return;
    const same = this.name === name && this.detail === id;
    this.name = name;
    this.detail = id;
    this.root.dataset.room = name;
    this.root.hidden = false;
    document.body.classList.add('room-open');
    if (!same) {
      this.inner.classList.remove('vt-in');
      void this.inner.offsetWidth;
      this.inner.classList.add('vt-in');
      if (id) this._renderDetail(name, id);
      else this._renderList(name);
      this.inner.scrollTop = 0;
    }
    requestAnimationFrame(() => this.root.classList.add('open'));
    this.inner.focus({ preventScroll: true });
    if (this.onRender) this.onRender(this.inner);
  }

  close() {
    if (!this.name) return;
    this.name = null;
    this.detail = null;
    this.root.classList.remove('open');
    document.body.classList.remove('room-open');
    setTimeout(() => !this.name && (this.root.hidden = true), 300);
  }

  /* ───────── list pages ───────── */

  _renderList(name) {
    const m = LISTS[name];
    this.inner.innerHTML = `<div class="view">${head(m.kicker, m.title, m.lead)}<div class="vfilters"></div><p class="vcount" aria-live="polite"></p><div class="vlist"></div></div>`;
    this._list();
  }

  _groups(name) {
    const R = this.state[name];
    if (name === 'library') {
      const cats = Object.keys(CATEGORIES).filter((k) => state.events.some((e) => e.cat === k));
      return {
        qph: 'Որոնել պատմութիւն, դէմք կամ վայր…',
        groups: [
          { key: 'cat', label: 'Տեսակ', options: [['all', 'Բոլորը', state.events.length], ...cats.map((k) => [k, CATEGORIES[k][0], state.events.filter((e) => e.cat === k).length])] },
          { key: 'phase', label: 'Պատմական շրջան', options: [['all', 'Բոլոր շրջանները'], ...PHASES.map((p, i) => [String(i), `${p.r} · ${p.s}`, state.byPhase[i].length])] },
        ],
        sort: { options: [['chrono', 'Ժամանակագրական'], ['title', 'Խորագիր'], ['short', 'Կարճ ընթերցում']] },
      };
    }
    if (name === 'people') {
      const kinds = Object.keys(PERSON_KINDS).filter((k) => state.directory.some((d) => d.kind === k));
      return {
        qph: 'Որոնել անունով…',
        groups: [
          { key: 'kind', label: 'Դասակարգում', options: [['all', 'Բոլորը', state.directory.length], ...kinds.map((k) => [k, PERSON_KINDS_PLURAL[k] || k, state.directory.filter((d) => d.kind === k).length])] },
          { key: 'phase', label: 'Պատմական շրջան', options: [['all', 'Բոլոր շրջանները'], ...PHASES.map((p, i) => [String(i), `${p.r} · ${p.s}`])] },
        ],
        sort: { options: [['chrono', 'Ծննդեան տարի'], ['name', 'Անուն'], ['events', 'Դէպքերու թիւ']] },
      };
    }
    if (name === 'places') {
      return {
        qph: 'Որոնել քաղաք կամ շրջան…',
        groups: [
          { key: 'cat', label: 'Դասակարգում', options: [['all', 'Բոլորը', state.places.length], ...Object.entries(PLACE_CATS).map(([k, l]) => [k, l, state.places.filter((p) => (p.cats || []).includes(k)).length])] },
          {
            key: 'region',
            label: 'Աշխարհագրական շրջան',
            options: [['all', 'Բոլորը'], ['west', 'Արեւմտեան Հայաստան եւ Կիլիկիա'], ['east', 'Հայաստան, Արցախ եւ Կովկաս'], ['world', 'Միջին Արեւելք եւ աշխարհ']],
          },
        ],
        sort: { options: [['name', 'Անուն'], ['events', 'Դէպքերու թիւ']] },
      };
    }
    const kinds = Object.keys(KINDS).filter((k) => state.archive.some((r) => r.kind === k));
    return {
      qph: 'Որոնել նկարագրութեան մէջ…',
      groups: [{ key: 'kind', label: 'Տեսակ', options: [['all', 'Բոլորը', state.archive.length], ...kinds.map((k) => [k, kindLabel(k), state.archive.filter((r) => r.kind === k).length])] }],
    };
  }

  _list() {
    const name = this.name;
    const R = this.state[name];
    const fl = this.inner.querySelector('.vfilters');
    if (!fl) return;
    const focusQ = document.activeElement && document.activeElement.matches('[data-q]');
    const caret = focusQ ? document.activeElement.selectionStart : 0;
    fl.innerHTML = filterBar(R, { q: R.q, ...this._groups(name) });
    if (focusQ) {
      const inp = fl.querySelector('[data-q]');
      inp.focus();
      inp.setSelectionRange(caret, caret);
    }
    const q = fold(R.q);
    const out = this.inner.querySelector('.vlist');
    const count = this.inner.querySelector('.vcount');
    let html = '';
    let n = 0;
    if (name === 'library') {
      let list = state.events.filter(
        (e) =>
          (R.f.cat === 'all' || e.cat === R.f.cat) &&
          (R.f.phase === 'all' || String(e.phi) === R.f.phase) &&
          (!q || fold([e.title, e.lead, e.place, e.date, ...eventPeople(e).map((d) => d.name)].join(' ')).includes(q))
      );
      if (R.f.sort === 'title') list = [...list].sort((a, b) => cleanTitle(a.title).localeCompare(cleanTitle(b.title), 'hy'));
      if (R.f.sort === 'short') list = [...list].sort((a, b) => readMinutes(a) - readMinutes(b));
      n = list.length;
      html = `<ul class="books">${list.map((e, i) => `<li class="reveal" style="--i:${i % 12}">${bookCard(e)}</li>`).join('')}</ul>`;
    } else if (name === 'people') {
      let list = state.directory.filter(
        (d) => (R.f.kind === 'all' || d.kind === R.f.kind) && (R.f.phase === 'all' || d.entries.some((p) => String(p.phi) === R.f.phase)) && (!q || fold(d.name + ' ' + d.role).includes(q))
      );
      if (R.f.sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'hy'));
      if (R.f.sort === 'events') list = [...list].sort((a, b) => b.ev.length - a.ev.length);
      n = list.length;
      html = `<ul class="profiles">${list.map((d, i) => `<li class="reveal" style="--i:${i % 12}">${profileCard(d)}</li>`).join('')}</ul>`;
    } else if (name === 'places') {
      const WEST = (p) => /Թուրքիա/.test(p.curHy || '');
      const EAST = (p) => /Հայաստան|Արցախ|Վրաստան|Ատրպէյճան|Իրան|Նախիջեւան/.test(p.curHy || '');
      let list = state.places.filter(
        (p) =>
          (R.f.cat === 'all' || (p.cats || []).includes(R.f.cat)) &&
          (R.f.region === 'all' || (R.f.region === 'west' ? WEST(p) : R.f.region === 'east' ? EAST(p) && !WEST(p) : !WEST(p) && !EAST(p))) &&
          (!q || fold([p.name, ...(p.other || []), p.curHy].join(' ')).includes(q))
      );
      list = [...list].sort(R.f.sort === 'events' ? (a, b) => placeEvents(b).length - placeEvents(a).length : (a, b) => a.name.localeCompare(b.name, 'hy'));
      n = list.length;
      html = `<ul class="cities">${list.map((p, i) => `<li class="reveal" style="--i:${i % 12}">${cityCard(p)}</li>`).join('')}</ul>`;
    } else {
      const list = state.archive.filter((r) => (R.f.kind === 'all' || r.kind === R.f.kind) && (!q || fold([r.title, r.caption, r.date, r.where].join(' ')).includes(q)));
      const ids = list.map((r) => r.id);
      n = list.length;
      html = `<div class="archive-grid">${list.map((r) => `<div class="reveal archive-item">${figureHtml(r, { ctx: ids, sizes: '(max-width:700px) 50vw, 300px' })}</div>`).join('')}</div>`;
    }
    count.textContent = `${n} ${name === 'library' ? 'պատմութիւն' : name === 'people' ? 'դէմք' : name === 'places' ? 'վայր' : 'պատկեր'}`;
    out.innerHTML = n ? html : `<div class="empty-state"><p>Արդիւնք չկայ։</p><button type="button" class="btn" data-freset>Մաքրել զտիչները</button></div>`;
    if (this.onRender) this.onRender(out);
  }

  /* ───────── detail pages ───────── */

  _renderDetail(name, id) {
    let html = '';
    if (name === 'library') {
      const e = eventById(id);
      html = e ? storyPage(e) : notFound('library', 'Պատմութիւնը չգտնուեցաւ։');
    } else if (name === 'people') {
      const d = state.dirById[id];
      html = d ? personPage(d) : notFound('people', 'Դէմքը չգտնուեցաւ։');
    } else if (name === 'places') {
      const p = state.placeById[id];
      html = p ? placePage(p) : notFound('places', 'Վայրը չգտնուեցաւ։');
    }
    this.inner.innerHTML = html;
  }

  _click(e) {
    const t = e.target;
    if (t.closest('[data-ftoggle]')) {
      const R = this.state[this.name];
      R.fopen = !R.fopen;
      const btn = t.closest('[data-ftoggle]');
      btn.setAttribute('aria-expanded', R.fopen);
      btn.querySelector('span').textContent = R.fopen ? 'Թաքցնել զտիչները' : 'Ցուցադրել զտիչները';
      this.inner.querySelector('.fpanel').classList.toggle('open', R.fopen);
      return;
    }
    if (t.closest('[data-freset]')) {
      const R = this.state[this.name];
      Object.keys(R.f).forEach((k) => k !== 'sort' && (R.f[k] = 'all'));
      R.q = '';
      return this._list();
    }
    const f = t.closest('[data-f]');
    if (f) {
      this.state[this.name].f[f.dataset.f] = f.dataset.v;
      return this._list();
    }
    const a = t.closest('[data-act]');
    if (a) {
      e.preventDefault();
      this.onAction(a.dataset.act, { ...a.dataset });
    }
  }

  onKey() {
    return false;
  }
}

function notFound(route, msg) {
  return `<div class="view">${backBtn(route, 'Վերադառնալ')}<div class="empty-state"><p>${esc(msg)}</p></div></div>`;
}

/* ───────── cards ───────── */

function bookCard(e) {
  const c = storyCover(e);
  const cat = CATEGORIES[e.cat] || ['', ''];
  return `<a class="book" href="#/library/${esc(e.id)}" data-act="story" data-id="${esc(e.id)}" style="--pc:var(--ph${e.phi})">
    <span class="book-cover${c.archival ? ' is-photo' : ''}">
      <img src="${esc(c.src)}" alt="" loading="lazy" decoding="async">
      <span class="book-spine" aria-hidden="true"></span>
      <span class="book-band"><b>${esc(PHASES[e.phi].r)}</b><small>${esc(e.date)}</small></span>
      <span class="book-title-on">${esc(cleanTitle(e.title))}</span>
    </span>
    <span class="book-meta">
      <small class="book-cat"><i style="background:var(--cat-${esc(e.cat)})"></i>${esc(cat[0])}</small>
      <b class="book-title">${esc(cleanTitle(e.title))}</b>
      <span class="book-desc">${esc(e.lead)}</span>
      <span class="book-foot"><span>${esc(e.place)}</span><span>${readMinutes(e)} վ. ընթերցում</span></span>
    </span>
  </a>`;
}

function profileCard(d) {
  const yrs = yearsOf(d);
  const phases = [...new Set(d.entries.map((p) => p.phi))].sort();
  return `<a class="profile" href="#/people/${esc(d.id)}" data-act="person-dir" data-id="${esc(d.id)}">
    <span class="profile-portrait">${portraitHtml(d, { size: 'card', interactive: false })}</span>
    <span class="profile-body">
      <small class="profile-kind">${esc(PERSON_KINDS[d.kind] || 'Դէմք')}</small>
      <b class="profile-name">${esc(d.name)}</b>
      <span class="profile-years">${esc(yrs || phases.map((i) => PHASES[i].r).join(' · '))}</span>
      <span class="profile-role">${esc(d.role)}</span>
    </span>
  </a>`;
}

function cityCard(p) {
  const c = placeCover(p);
  const n = placeEvents(p).length;
  return `<a class="city" href="#/places/${esc(p.id)}" data-act="place-page" data-id="${esc(p.id)}">
    <span class="city-img${c.photo ? ' is-photo' : ' is-map'}"><img src="${esc(c.src)}" alt="${c.photo ? esc(p.name) : ''}" loading="lazy" decoding="async"></span>
    <span class="city-shade" aria-hidden="true"></span>
    <span class="city-body">
      <small>${esc((p.cats || []).map((k) => PLACE_CATS[k]).slice(0, 2).join(' · '))}</small>
      <b>${esc(p.name)}</b>
      <span>${esc(p.curHy || '')}</span>
      ${n ? `<em>${n} դէպք</em>` : ''}
    </span>
  </a>`;
}

const storyChip = (e) => `<a class="story-chip" href="#/library/${esc(e.id)}" data-act="story" data-id="${esc(e.id)}"><img src="${esc(storyCover(e).src)}" alt="" loading="lazy"><span><small>${esc(e.date)}</small><b>${esc(cleanTitle(e.title))}</b></span></a>`;
const personChip = (d) => `<a class="person-chip" href="#/people/${esc(d.id)}" data-act="person-dir" data-id="${esc(d.id)}">${portraitHtml(d, { size: 'xs', interactive: false })}<span><b>${esc(d.name)}</b><small>${esc(d.role)}</small></span></a>`;
const placeChip = (p) => `<a class="place-chip" href="#/places/${esc(p.id)}" data-act="place-page" data-id="${esc(p.id)}"><img src="${esc(placeCover(p).src)}" alt="" loading="lazy"><span><b>${esc(p.name)}</b><small>${esc(p.curHy || '')}</small></span></a>`;

/* ───────── story page ───────── */

function storyPage(e) {
  const c = storyCover(e);
  const cat = CATEGORIES[e.cat] || ['', ''];
  const imgs = imagesFor('event', e.id);
  const ids = imgs.map((r) => r.id);
  const people = eventPeople(e);
  const places = eventPlaces(e);
  // related stories: shared people, then same place, then neighbours in the same period
  const rel = new Map();
  state.events.forEach((x) => {
    if (x === e) return;
    let s = 0;
    (x.people || []).forEach((u) => (e.people || []).includes(u) && (s += 3));
    if (places.some((p) => placeEvents(p).includes(x))) s += 2;
    if (x.phi === e.phi && Math.abs(x.gi - e.gi) <= 2) s += 1;
    if (s) rel.set(x, s);
  });
  const related = [...rel.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map((x) => x[0]);
  const body = e.body || [];
  // interleave archival images into the narrative
  const flow = [];
  body.forEach((p, i) => {
    flow.push(`<p${i === 0 ? ' class="dropcap"' : ''}>${esc(p)}</p>`);
    const img = imgs[i + 1];
    if (img && i < body.length - 1) flow.push(`<div class="story-fig">${figureHtml(img, { ctx: ids, sizes: '(max-width:900px) 100vw, 640px' })}</div>`);
  });
  const prevE = state.events[e.gi - 1], nextE = state.events[e.gi + 1];
  return `<article class="story" style="--pc:var(--ph${e.phi})">
    <div class="story-hero">
      <div class="story-hero-img${c.archival ? ' is-photo' : ''}"><img src="${esc(c.src)}" alt="${c.archival ? esc(c.rec.alt || '') : ''}" decoding="async"></div>
      <div class="story-hero-text">
        ${backBtn('library', 'Գրադարան')}
        <p class="eyebrow"><b>${esc(phaseLabel(e.phi))}</b><span>${esc(e.date)} · ${esc(e.place)}</span></p>
        <h1 class="story-title">${esc(cleanTitle(e.title))}</h1>
        <p class="story-lead">${esc(e.lead)}</p>
        <p class="story-meta"><span><i style="background:var(--cat-${esc(e.cat)})"></i>${esc(cat[0])}</span><span>${readMinutes(e)} վայրկեան ընթերցում</span></p>
        <div class="story-actions">
          <button type="button" class="btn btn-primary" data-act="goto-event" data-gi="${e.gi}">Կարդալ ճանապարհին մէջ <i aria-hidden="true">→</i></button>
          <button type="button" class="btn" data-act="event-map" data-gi="${e.gi}">Քարտէզին վրայ</button>
        </div>
      </div>
    </div>
    <div class="story-grid">
      <div class="story-text">
        ${flow.join('')}
        ${e.arf ? `<section class="story-arf"><h2>Դաշնակցութեան դերը</h2><p>${esc(e.arf)}</p></section>` : ''}
        ${
          (e.legend && e.legend.t) || e.note
            ? `<section class="story-notes">
              ${e.legend && e.legend.t ? `<div class="kv-note"><span class="tag tag-${esc(e.legend.l || 'trad')}">${esc(LEGEND_LABEL[e.legend.l] || LEGEND_LABEL.trad)}</span><p>${esc(e.legend.t)}</p></div>` : ''}
              ${e.note ? `<div class="kv-note"><span class="tag tag-note">Պատմագիտական ծանօթութիւն</span><p>${esc(e.note)}</p></div>` : ''}
            </section>`
            : ''
        }
        ${refsHtml(e.src, { title: 'Աղբիւրներ եւ վաւերագրեր' })}
      </div>
      <aside class="story-side">
        ${imgs.length ? `<div class="side-block">${figureHtml(imgs[0], { ctx: ids, sizes: '360px' })}</div>` : `<div class="side-block side-map"><img src="assets/images/covers/ev-${esc(e.id)}.webp" alt="" loading="lazy"><small>${esc(e.place)}</small></div>`}
        ${people.length ? `<div class="side-block"><h3>Դէմքեր</h3><div class="chips-v">${people.map(personChip).join('')}</div></div>` : ''}
        ${places.length ? `<div class="side-block"><h3>Վայրեր</h3><div class="chips-v">${places.map(placeChip).join('')}</div></div>` : ''}
      </aside>
    </div>
    ${related.length ? `<section class="story-related"><h2>Առնչուող պատմութիւններ</h2><div class="related-row">${related.map(storyChip).join('')}</div></section>` : ''}
    <nav class="story-pn" aria-label="Նախորդ եւ յաջորդ պատմութիւն">
      ${prevE ? `<a href="#/library/${esc(prevE.id)}" data-act="story" data-id="${esc(prevE.id)}"><small>← Նախորդ</small><b>${esc(cleanTitle(prevE.title))}</b></a>` : '<span></span>'}
      ${nextE ? `<a href="#/library/${esc(nextE.id)}" data-act="story" data-id="${esc(nextE.id)}" class="pn-next"><small>Յաջորդ →</small><b>${esc(cleanTitle(nextE.title))}</b></a>` : '<span></span>'}
    </nav>
  </article>`;
}

/* ───────── person page ───────── */

function personPage(d) {
  const evs = personEvents(d);
  const rel = new Map();
  evs.forEach((e) => eventPeople(e).forEach((q) => q !== d && rel.set(q.id, q)));
  const pls = state.places.filter((p) => placeEvents(p).some((e) => d.ev.includes(e.id)));
  const imgs = imagesFor('person', d.id);
  const others = imgs.filter((r) => !r.portrait);
  const src = d.entries.flatMap((p) => p.src || []);
  const row = (k, v) => (v && !/^(—|անծանօթ)$/.test(v) ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '');
  const phases = [...new Set(d.entries.map((p) => p.phi))].sort();
  return `<article class="person-page">
    ${backBtn('people', 'Դէմքեր')}
    <header class="pp-head">
      <div class="pp-portrait">${portraitHtml(d, { size: 'hero' })}</div>
      <div class="pp-id">
        <p class="eyebrow"><b>${esc(PERSON_KINDS[d.kind] || 'Դէմք')}</b><span>${esc(phases.map(phaseLabel).join(' · '))}</span></p>
        <h1 class="pp-name">${esc(d.name)}</h1>
        <p class="pp-role">${esc(d.role)}</p>
        <dl class="pp-facts">${row('Ծնունդ', d.born)}${row('Ծննդավայր', d.pob)}${row('Վախճան', d.died)}${row('Պատմական շրջան', phases.map((i) => `${PHASES[i].r} (${phaseRange(i)})`).join(', '))}</dl>
      </div>
    </header>
    <div class="pp-grid">
      <div class="pp-main">
        ${d.entries
          .map(
            (p) => `<section class="pp-section">
            <h2>${d.entries.length > 1 ? esc(phaseLabel(p.phi)) : 'Կենսագրութիւն'}</h2>
            ${p.role && d.entries.length > 1 ? `<p class="pp-sub">${esc(p.role)}</p>` : ''}
            ${p.bio ? `<p>${esc(p.bio)}</p>` : ''}
            ${p.quote ? `<blockquote class="pp-quote">${esc(p.quote)}</blockquote>` : ''}
            ${(p.deeds || []).length ? `<h3>Գործն ու աւանդը</h3><ul class="pp-deeds">${p.deeds.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
            ${p.fate ? `<h3>Վախճանը եւ յիշատակը</h3><p>${esc(p.fate)}</p>` : ''}
          </section>`
          )
          .join('')}
        ${others.length ? `<section class="pp-section"><h2>Արխիւային պատկերներ</h2><div class="pp-gallery">${others.map((r) => figureHtml(r, { ctx: imgs.map((x) => x.id), sizes: '280px' })).join('')}</div></section>` : ''}
        ${evs.length ? `<section class="pp-section"><h2>Պատմական դէպքեր եւ պատմութիւններ</h2><div class="related-row">${evs.map(storyChip).join('')}</div></section>` : ''}
        ${refsHtml(src, { title: 'Աղբիւրներ' })}
      </div>
      <aside class="pp-side">
        ${rel.size ? `<div class="side-block"><h3>Զինակիցներ եւ ժամանակակիցներ</h3><div class="chips-v">${[...rel.values()].slice(0, 12).map(personChip).join('')}</div></div>` : ''}
        ${pls.length ? `<div class="side-block"><h3>Վայրեր</h3><div class="chips-v">${pls.map(placeChip).join('')}</div></div>` : ''}
      </aside>
    </div>
  </article>`;
}

/* ───────── place page ───────── */

function placePage(p) {
  const c = placeCover(p);
  const evs = placeEvents(p);
  const ppl = new Map();
  evs.forEach((e) => eventPeople(e).forEach((d) => ppl.set(d.id, d)));
  const imgs = imagesFor('place', p.id);
  const evImgs = evs.flatMap((e) => imagesFor('event', e.id)).slice(0, 6);
  const allImgs = [...new Set([...imgs, ...evImgs])];
  const ids = allImgs.map((r) => r.id);
  return `<article class="place-page">
    <div class="place-hero${c.photo ? ' is-photo' : ' is-map'}">
      <img src="${esc(c.src)}" alt="${c.photo ? esc(p.name) : ''}" decoding="async">
      <div class="place-hero-text">
        ${backBtn('places', 'Քաղաքներ եւ շրջաններ')}
        <p class="eyebrow"><b>${esc((p.cats || []).map((k) => PLACE_CATS[k]).join(' · '))}</b></p>
        <h1 class="place-title">${esc(p.name)}</h1>
        <p class="place-sub">${esc(p.curHy || '')}</p>
      </div>
    </div>
    ${c.credit ? `<p class="photo-credit">${esc(c.credit.caption || '')} ${c.credit.author ? '· ' + esc(c.credit.author) : ''}</p>` : ''}
    <div class="pp-grid">
      <div class="pp-main">
        <section class="pp-section"><h2>Պատմական ակնարկ</h2><p class="dropcap">${esc(p.then || '')}</p></section>
        ${p.now ? `<section class="pp-section"><h2>Այսօր</h2><p>${esc(p.now)}</p></section>` : ''}
        ${(p.arf || []).length ? `<section class="pp-section"><h2>Դաշնակցութիւնը այս վայրին մէջ</h2><ul class="pp-deeds">${p.arf.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''}
        ${evs.length ? `<section class="pp-section"><h2>Պատմական դէպքեր</h2><div class="related-row">${evs.map(storyChip).join('')}</div></section>` : ''}
        ${allImgs.length ? `<section class="pp-section"><h2>Պատկերներ եւ վաւերագրեր</h2><div class="pp-gallery">${allImgs.map((r) => figureHtml(r, { ctx: ids, sizes: '280px' })).join('')}</div></section>` : ''}
        ${refsHtml([{ w: 'SITE', sec: 'Վայրերու տեղեկագիր' }], { title: 'Աղբիւրներ' })}
      </div>
      <aside class="pp-side">
        <div class="side-block"><h3>Աշխարհագրութիւն</h3>
          <dl class="pp-facts pp-facts-1">
            <div><dt>Ներկայ անուն եւ երկիր</dt><dd>${esc(p.curHy || '')}</dd></div>
            ${(p.other || []).length ? `<div><dt>Այլ անուններ</dt><dd>${esc(p.other.filter((o) => !/[A-Za-z]/.test(o)).join(', ') || '—')}</dd></div>` : ''}
            <div><dt>Աշխարհագրական դիրք</dt><dd>${p.lat.toFixed(2)}° հս., ${p.lon.toFixed(2)}° արլ.</dd></div>
          </dl>
          <button type="button" class="btn btn-block" data-act="place-focus" data-id="${esc(p.id)}">Բանալ քարտէզին վրայ <i aria-hidden="true">→</i></button>
        </div>
        ${ppl.size ? `<div class="side-block"><h3>Դէմքեր</h3><div class="chips-v">${[...ppl.values()].slice(0, 14).map(personChip).join('')}</div></div>` : ''}
      </aside>
    </div>
  </article>`;
}

export { monogram, imgTag };
