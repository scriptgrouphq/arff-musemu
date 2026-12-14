// timeline.js — the compact horizontal orientation strip.
// Native horizontal scrolling (mouse drag, trackpad, touch) with a selected-node centring behaviour.

import { PHASES, eraFlagSvg, eraAt } from './legacy-data.js?v=20261214b';
import { state, cleanTitle } from './data.js?v=20261214b';
import { reduceMotion } from './flag.js?v=20261214b';

// milestones: founding moments, statehood, the Genocide — drawn as larger diamond markers
const MAJOR = new Set(['found', 'state', 'genocide']);

export class Timeline {
  constructor({ root, onSelect, onPrev, onNext }) {
    this.root = root;
    this.scroll = root.querySelector('.tl-scroll');
    this.track = root.querySelector('.tl-track');
    this.fill = root.querySelector('.tl-fill');
    this.yearEl = root.querySelector('#tlYear');
    this.phaseEl = root.querySelector('#tlPhase');
    this.flagEl = root.querySelector('.tl-flag');
    this.onSelect = onSelect;
    root.querySelector('#tlPrev').addEventListener('click', onPrev);
    root.querySelector('#tlNext').addEventListener('click', onNext);
    this.step = innerWidth < 700 ? 60 : 76;
    this.nodes = [];
    this.build();
    this._drag();
    addEventListener('resize', () => {
      const s = innerWidth < 700 ? 60 : 76;
      if (s !== this.step) {
        this.step = s;
        this.build();
        this.set(this.cur, { instant: true });
      }
    });
  }

  build() {
    const evs = state.events;
    const step = this.step;
    this.track.innerHTML = '<div class="tl-line"><i class="tl-fill"></i></div>';
    this.fill = this.track.querySelector('.tl-fill');
    this.track.style.setProperty('--step', step + 'px');
    this.track.style.setProperty('--len', (evs.length - 1) * step + 'px');
    const setPad = () => {
      const w = this.scroll.clientWidth;
      this.track.style.setProperty('--pad', w / 2 + 'px');
      this.track.style.width = `${(evs.length - 1) * step + w}px`;
    };
    setPad();
    new ResizeObserver(setPad).observe(this.scroll);
    const frag = document.createDocumentFragment();
    this.nodes = evs.map((ev, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tl-node' + (MAJOR.has(ev.cat) ? ' major' : '');
      b.style.setProperty('--pc', `var(--ph${ev.phi})`);
      b.style.left = `calc(var(--pad) + ${i * step}px)`;
      b.dataset.gi = i;
      b.innerHTML = `<i></i><span>${Math.floor(ev.y)}</span>`;
      b.title = `${ev.date} · ${cleanTitle(ev.title)}`;
      b.setAttribute('aria-label', `${ev.date} — ${cleanTitle(ev.title)}`);
      b.addEventListener('click', () => {
        if (this._moved) return;
        this.onSelect(i);
      });
      frag.appendChild(b);
      return b;
    });
    if ('IntersectionObserver' in window && !reduceMotion()) {
      const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))), { root: this.scroll, rootMargin: '0px 60px' });
      this.nodes.forEach((n) => io.observe(n));
    } else this.nodes.forEach((n) => n.classList.add('in'));
    // phase markers sit above the first event of each phase
    PHASES.forEach((p, phi) => {
      const first = state.byPhase[phi][0];
      if (!first) return;
      const m = document.createElement('button');
      m.type = 'button';
      m.className = 'tl-phase';
      m.dataset.phi = phi;
      m.style.setProperty('--pc', `var(--ph${phi})`);
      const last = state.byPhase[phi][state.byPhase[phi].length - 1];
      const band = document.createElement('i');
      band.className = 'tl-band';
      band.dataset.phi = phi;
      band.style.setProperty('--pc', `var(--ph${phi})`);
      band.style.left = `calc(var(--pad) + ${first.gi * step - 6}px)`;
      band.style.width = `${(last.gi - first.gi) * step + 12}px`;
      frag.appendChild(band);
      m.style.left = `calc(var(--pad) + ${first.gi * step}px)`;
      m.innerHTML = `<b>${p.r}</b><span>${p.s}</span>`;
      m.addEventListener('click', () => {
        if (this._moved) return;
        this.onSelect(first.gi, { phase: true });
      });
      frag.appendChild(m);
    });
    this.track.appendChild(frag);
    this.phaseEls = [...this.track.querySelectorAll('.tl-phase')];
    this.bandEls = [...this.track.querySelectorAll('.tl-band')];
  }

  /** @param {{gi:number|null, phi:number, year:number}} s */
  set(s, { instant = false } = {}) {
    if (!s) return;
    this.cur = s;
    const { gi, phi } = s;
    const anchor = gi != null ? gi : (state.byPhase[phi][0] || { gi: 0 }).gi - 0.5;
    this.nodes.forEach((n, i) => {
      n.classList.toggle('on', i === gi);
      n.classList.toggle('past', gi != null ? i < gi : i < anchor);
      n.classList.toggle('inphase', state.events[i].phi === phi);
    });
    this.phaseEls.forEach((m) => m.classList.toggle('on', +m.dataset.phi === phi));
    this.bandEls.forEach((m) => m.classList.toggle('on', +m.dataset.phi === phi));
    this.fill.style.width = `${Math.max(0, anchor) * this.step}px`;
    const year = gi != null ? Math.floor(state.events[gi].y) : Math.floor(PHASES[phi].a);
    this.yearEl.textContent = year;
    this.phaseEl.textContent = gi != null ? cleanTitle(state.events[gi].title) : `${PHASES[phi].r} · ${PHASES[phi].s}`;
    this.phaseEl.title = this.phaseEl.textContent;
    const era = eraAt(gi != null ? state.events[gi].y : PHASES[phi].a);
    this.flagEl.innerHTML = eraFlagSvg(era.k);
    this.flagEl.title = era.n;
    this.scroll.scrollTo({ left: Math.max(0, anchor) * this.step, behavior: instant || reduceMotion() ? 'auto' : 'smooth' });
  }

  _drag() {
    let down = false, x0 = 0, s0 = 0;
    this._moved = false;
    this.scroll.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      down = true;
      x0 = e.clientX;
      s0 = this.scroll.scrollLeft;
      this._moved = false;
    });
    addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - x0;
      if (Math.abs(dx) > 4) {
        this._moved = true;
        this.scroll.classList.add('dragging');
      }
      if (this._moved) this.scroll.scrollLeft = s0 - dx;
    });
    addEventListener('pointerup', () => {
      if (!down) return;
      down = false;
      this.scroll.classList.remove('dragging');
      setTimeout(() => (this._moved = false), 0);
    });
    // vertical wheel scrolls the strip sideways
    this.scroll.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          this.scroll.scrollLeft += e.deltaY;
          e.preventDefault();
        }
      },
      { passive: false }
    );
  }
}
