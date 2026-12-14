// stage.js — the horizontal "book": a track of pages that slide sideways, with a segmented
// progress pager, keyboard / touch / wheel navigation, and lazily-created map plates.

import { buildPhasePages, SECTION_LABEL } from './pages.js?v=20261214b';
import { Atlas } from './atlas.js?v=20261214b';
import { FlagCanvas, reduceMotion } from './flag.js?v=20261214b';
import { state, pad2 } from './data.js?v=20261214b';
import { PHASES } from './legacy-data.js?v=20261214b';

export class Stage {
  constructor({ book, track, pager, geoLo, geoHi, landmark, onChange, onAction }) {
    this.book = book;
    this.track = track;
    this.pager = pager;
    this.geoLo = geoLo;
    this.geoHi = geoHi;
    this.landmark = landmark;
    this.onChange = onChange || (() => {});
    this.onAction = onAction || (() => {});
    this.phi = -1;
    this.index = 0;
    this.pages = [];
    this.sections = [];
    this.slides = [];
    this.plates = new Map(); // page id -> {atlas, canvas}
    this.flags = [];
    this.locked = false;
    this._bind();
  }

  get page() {
    return this.pages[this.index];
  }
  get length() {
    return this.pages.length;
  }

  /** Load a phase and show page `index` (a negative index counts from the end). */
  load(phi, index = 0, { instant = false } = {}) {
    const same = phi === this.phi;
    const resolve = (ix) => (ix && typeof ix === 'object' ? Math.max(0, this.indexOfEvent(ix.ev)) : ix < 0 ? this.pages.length + ix : ix);
    if (same) return this.go(resolve(index), { instant });
    const swap = () => {
      this._teardown();
      this.phi = phi;
      const { pages, sections } = buildPhasePages(phi);
      this.pages = pages;
      this.sections = sections;
      this.track.innerHTML = '';
      this.slides = pages.map((p, i) => {
        const el = document.createElement('div');
        el.className = 'slide';
        el.dataset.i = i;
        el.setAttribute('role', 'group');
        el.setAttribute('aria-roledescription', 'page');
        el.innerHTML = p.html;
        this.track.appendChild(el);
        // stagger index for the entrance choreography
        el.querySelectorAll('.col-text > *, .open-main > *, .pg-head, .pg > ol, .pg > .note, .after-grid > *, .cast-cols, .close-main > *').forEach((n, k) => n.style.setProperty('--i', k));
        return el;
      });
      this._buildPagerSegments();
      this.index = -1;
      this.go(resolve(index), { instant: true, force: true });
      this.book.classList.remove('is-swapping');
    };
    if (instant || this.phi < 0 || reduceMotion()) swap();
    else {
      this.book.classList.add('is-swapping');
      setTimeout(swap, 320);
    }
  }

  _teardown() {
    this.plates.forEach((p) => this._disposePlate(p));
    this.plates.clear();
    this.flags.forEach((f) => f.stop());
    this.flags = [];
  }

  go(i, { instant = false, force = false } = {}) {
    i = Math.max(0, Math.min(this.pages.length - 1, i));
    if (i === this.index && !force) return;
    const prev = this.index;
    this.index = i;
    this.track.classList.toggle('no-anim', instant || reduceMotion());
    this.track.style.transform = `translate3d(${-i * 100}%,0,0)`;
    this.slides.forEach((el, k) => {
      el.classList.toggle('active', k === i);
      el.classList.toggle('past', k < i);
      el.inert = k !== i;
      el.setAttribute('aria-hidden', k === i ? 'false' : 'true');
    });
    if (instant) void this.track.offsetWidth;
    this._syncPlates(prev < 0);
    this._syncFlags();
    this._updatePager();
    this.onChange({ phi: this.phi, index: i, page: this.pages[i], stage: this });
  }

  next() {
    if (this.index < this.pages.length - 1) this.go(this.index + 1);
    else if (this.phi < PHASES.length - 1) this.onAction('goto-phase', { phi: this.phi + 1 });
  }
  prev() {
    if (this.index > 0) this.go(this.index - 1);
    else if (this.phi > 0) this.onAction('goto-phase', { phi: this.phi - 1, last: true });
  }

  /** Index of the first page belonging to a given event id */
  indexOfEvent(evId) {
    return this.pages.findIndex((p) => p.kind === 'event' && p.ev && p.ev.id === evId);
  }

  /* ───────── map plates ───────── */

  _syncPlates(first) {
    const want = new Set();
    for (let k = this.index - 1; k <= this.index + 1; k++) if (this.pages[k] && this.pages[k].plate) want.add(this.pages[k].id);
    this.plates.forEach((p, id) => {
      if (!want.has(id)) {
        this._disposePlate(p);
        this.plates.delete(id);
      }
    });
    want.forEach((id) => {
      const k = this.pages.findIndex((p) => p.id === id);
      let rec = this.plates.get(id);
      if (!rec) {
        rec = this._makePlate(k);
        if (rec) this.plates.set(id, rec);
      }
      if (rec) {
        const isCurrent = k === this.index;
        rec.atlas.setActive(true);
        if (isCurrent && !rec.arrived) {
          rec.arrived = true;
          this._arrive(rec);
        }
      }
    });
  }

  _makePlate(k) {
    const page = this.pages[k];
    const canvas = this.slides[k].querySelector('.plate-map canvas');
    if (!canvas) return null;
    const cfg = page.plate;
    const atlas = new Atlas(canvas, { geoLo: this.geoLo, geoHi: this.geoHi, interactive: false, labels: true, compact: true, minZoom: 2.4, maxZoom: 11 });
    atlas.setPlaces(state.places);
    atlas.setLandmark(this.landmark);
    atlas.setYear(cfg.year, true);
    atlas.setEvents(cfg.events ? state.byPhase[page.phi] : cfg.sel != null ? state.byPhase[page.phi] : [], cfg.sel ?? -1);
    atlas.setFlag(!!cfg.flag);
    atlas.setShowModern(false);
    this._aim(atlas, cfg, true, false);
    return { atlas, canvas, cfg, page, arrived: false };
  }

  _aim(atlas, cfg, instant, wide) {
    if (cfg.focus) {
      const view = { lon: cfg.focus.lon, lat: cfg.focus.lat, zoom: cfg.focus.zoom - 0.6 };
      if (instant) atlas.setView(view);
      else atlas.flyTo(view, { duration: 1800 });
    } else if (cfg.fit) {
      if (instant) {
        const r = atlas.fit(cfg.fit, { pad: 34, maxZoom: 7.2, instant: true });
        void r;
      } else atlas.fit(cfg.fit, { pad: 34, maxZoom: 7.2, duration: 1800 });
    }
  }

  /** When a plate becomes the current one, give it a small arrival motion. */
  _arrive(rec) {
    const { atlas, cfg } = rec;
    if (reduceMotion()) return;
    // start slightly wider, then settle on the target
    if (cfg.focus) {
      atlas.setView({ lon: cfg.focus.lon, lat: cfg.focus.lat, zoom: Math.max(3.6, cfg.focus.zoom - 2.2) });
      atlas.flyTo({ lon: cfg.focus.lon, lat: cfg.focus.lat, zoom: cfg.focus.zoom - 0.6 }, { duration: 1700 });
    } else if (cfg.fit) {
      const v = atlas.fit(cfg.fit, { pad: 34, maxZoom: 7.2, instant: true });
      atlas.setView({ lon: v.lon, lat: v.lat, zoom: Math.max(3.2, v.zoom - 1.1) });
      atlas.flyTo({ lon: v.lon, lat: v.lat, zoom: v.zoom }, { duration: 1700 });
    }
  }

  _disposePlate(p) {
    p.atlas.destroy();
    p.canvas.width = 0;
    p.canvas.height = 0;
    p.atlas.base.width = 0;
    p.atlas.base.height = 0;
  }

  _syncFlags() {
    this.flags.forEach((f) => f.stop());
    this.flags = [];
    const el = this.slides[this.index] && this.slides[this.index].querySelector('canvas[data-flag]');
    if (el) {
      const f = new FlagCanvas(el, { width: 190 });
      f.start();
      this.flags.push(f);
    }
  }

  /* ───────── pager ───────── */

  _buildPagerSegments() {
    const bar = this.pager.bar;
    bar.innerHTML = '';
    const total = this.pages.length;
    this.segEls = this.sections.map((s) => {
      const n = s.end - s.start + 1;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'seg';
      el.style.flexGrow = Math.max(n, total * 0.07);
      el.title = s.label;
      el.setAttribute('aria-label', s.label);
      el.innerHTML = '<i></i>';
      el.addEventListener('click', () => this.go(s.start));
      bar.appendChild(el);
      return el;
    });
  }

  _updatePager() {
    const { index, pages, sections } = this;
    const sec = sections.find((s) => index >= s.start && index <= s.end);
    this.pager.count.textContent = `${pad2(index + 1)} / ${pad2(pages.length)}`;
    this.pager.label.textContent = sec ? sec.label : '';
    this.segEls.forEach((el, k) => {
      const s = sections[k];
      const n = s.end - s.start + 1;
      const f = index > s.end ? 1 : index < s.start ? 0 : (index - s.start + 1) / n;
      el.firstChild.style.transform = `scaleX(${f})`;
      el.classList.toggle('on', index >= s.start && index <= s.end);
    });
    this.pager.prev.disabled = this.phi === 0 && index === 0;
    this.pager.next.disabled = this.phi === PHASES.length - 1 && index === pages.length - 1;
  }

  /* ───────── input ───────── */

  _bind() {
    this.pager.prev.addEventListener('click', () => this.prev());
    this.pager.next.addEventListener('click', () => this.next());

    // delegate in-page actions
    this.track.addEventListener('click', (e) => {
      const t = e.target.closest('[data-act]');
      if (t) {
        const act = t.dataset.act;
        if (act === 'next') return this.next();
        this.onAction(act, { ...t.dataset, el: t, stage: this });
        return;
      }
      const plate = e.target.closest('.plate-map');
      if (plate) this.onAction('atlas', { stage: this });
    });

    // touch / pen swipe
    let sx = 0, sy = 0, tracking = false, sid = null;
    this.book.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      sx = e.clientX;
      sy = e.clientY;
      sid = e.pointerId;
      tracking = true;
    });
    this.book.addEventListener('pointerup', (e) => {
      if (!tracking || e.pointerId !== sid) return;
      tracking = false;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? this.next() : this.prev());
    });
    this.book.addEventListener('pointercancel', () => (tracking = false));

    // horizontal trackpad scroll
    this.book.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.3 && Math.abs(e.deltaX) > 24 && !this.locked) {
          this.locked = true;
          e.deltaX > 0 ? this.next() : this.prev();
          setTimeout(() => (this.locked = false), 800);
          e.preventDefault();
        }
      },
      { passive: false }
    );
  }
}
