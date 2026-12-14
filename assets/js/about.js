// about.js — the institutional page: a horizontal landing page of eight sections, built from about.json.
// Each section scrolls vertically inside itself; sections change with arrows, dots, keys and swipes.

import { state, esc } from './data.js?v=20261214b';
import { figureHtml, refsHtml } from './media.js?v=20261214b';
import { reduceMotion } from './flag.js?v=20261214b';

const PART_ICON = {
  flag: '<path d="M6 21V4M6 4h11l-2.5 4L17 12H6"/>',
  fist: '<path d="M7 11V8a1.5 1.5 0 0 1 3 0v2M10 10V7a1.5 1.5 0 0 1 3 0v3M13 10V8a1.5 1.5 0 0 1 3 0v4c0 4-2 7-5 7s-5-2-5-5v-2a1.5 1.5 0 0 1 3 0"/>',
  spade: '<path d="M12 3v10M8 13h8l-1 5a3 3 0 0 1-6 0z"/>',
  dagger: '<path d="M12 2l1.5 12h-3zM8 14h8M12 14v6M10.5 21h3"/>',
  pen: '<path d="M4 20l3-1 11-11-2-2L5 17zM14 6l2 2M4 20l1-3"/>',
};

export class About {
  constructor(root, { onAction }) {
    this.root = root;
    this.track = root.querySelector('.about-track');
    this.dots = root.querySelector('.about-dots');
    this.count = root.querySelector('.about-count');
    this.onAction = onAction;
    this.data = null;
    this.i = 0;
    this.isOpen = false;
    root.addEventListener('click', (e) => {
      const n = e.target.closest('[data-about]');
      if (n) {
        const v = n.dataset.about;
        if (v === 'prev') return this.go(this.i - 1);
        if (v === 'next') return this.go(this.i + 1);
        if (v === 'close') return this.onAction('close-about', {});
        return this.go(+v);
      }
      const a = e.target.closest('[data-act]');
      if (a) this.onAction(a.dataset.act, { ...a.dataset });
    });
    let sx = 0, sy = 0, sid = null;
    root.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      sx = e.clientX;
      sy = e.clientY;
      sid = e.pointerId;
    });
    root.addEventListener('pointerup', (e) => {
      if (e.pointerId !== sid) return;
      sid = null;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6) this.go(this.i + (dx < 0 ? 1 : -1));
    });
  }

  async load() {
    if (this.data) return this.data;
    const r = await fetch('about.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('about.json → ' + r.status);
    this.data = await r.json();
    this.render();
    return this.data;
  }

  /** Entries for the global search index */
  index() {
    if (!this.data) return [];
    return this.data.sections.map((s, i) => ({
      type: 'about',
      title: s.title,
      meta: `Կուսակցութիւնը · ${s.n}`,
      tag: s.kicker,
      snippet: s.lead,
      body: JSON.stringify(s.blocks),
      act: ['about', { sec: s.id }],
    }));
  }

  render() {
    const d = this.data;
    this.track.innerHTML = d.sections.map((s, i) => this.sectionHtml(s, i)).join('');
    this.dots.innerHTML = d.sections
      .map((s, i) => `<li><button type="button" data-about="${i}" aria-label="${esc(s.n + ' · ' + s.title)}" title="${esc(s.kicker)}"><span>${esc(s.n)}</span><b>${esc(s.kicker)}</b></button></li>`)
      .join('');
    this.slides = [...this.track.children];
    this.go(this.i, { instant: true });
  }

  sectionHtml(s, i) {
    const all = state.imgBy.about[s.id] || [];
    const ids = all.map((r) => r.id);
    const strip = s.blocks.some((b) => b.type === 'flag');
    const imgs = strip ? [] : all.slice(0, 2);
    let blocks = s.blocks.map((b) => this.block(b)).join('');
    if (strip && all.length)
      blocks += `<div class="ab-strip"><h3>Արխիւէն</h3><div>${all.map((r) => figureHtml(r, { ctx: ids, sizes: '(max-width:900px) 90vw, 360px' })).join('')}</div></div>`;
    return `<section class="ab-sec ab-s-${esc(s.id)}" id="about-${esc(s.id)}" role="group" aria-roledescription="բաժին" aria-label="${esc(s.n + ' · ' + s.title)}">
      <div class="ab-scroll">
        <div class="ab-inner${imgs.length ? ' ab-with-media' : ''}">
          <header class="ab-head">
            <p class="eyebrow"><b>${esc(s.n)} · ${esc(s.kicker)}</b><span>${esc(this.data.title)}</span></p>
            <h2 class="ab-title">${esc(s.title)}</h2>
            <p class="ab-lead">${esc(s.lead)}</p>
          </header>
          <div class="ab-body">${blocks}${refsHtml(s.src, { title: 'Աղբիւրներ' })}</div>
          ${imgs.length ? `<aside class="ab-media">${imgs.map((r) => figureHtml(r, { ctx: ids, sizes: '(max-width:900px) 90vw, 30vw' })).join('')}</aside>` : ''}
        </div>
        ${i < this.data.sections.length - 1 ? `<button type="button" class="ab-next" data-about="${i + 1}"><small>Յաջորդ բաժին · ${esc(this.data.sections[i + 1].n)}</small><b>${esc(this.data.sections[i + 1].title)}</b><i aria-hidden="true">→</i></button>` : `<p class="ab-disclaimer">${esc(this.data.disclaimer)}</p>`}
      </div>
    </section>`;
  }

  block(b) {
    switch (b.type) {
      case 'text':
        return `<div class="ab-text">${b.title ? `<h3>${esc(b.title)}</h3>` : ''}${b.p.map((p) => `<p>${esc(p)}</p>`).join('')}</div>`;
      case 'quote':
        return `<blockquote class="ab-quote"><p>${esc(b.q)}</p><cite>${esc(b.by)}</cite></blockquote>`;
      case 'note':
        return `<p class="note ab-note"><b>Ծանօթութիւն</b>${esc(b.p)}</p>`;
      case 'facts':
        return `<dl class="ab-facts">${b.items.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
      case 'steps':
        return `<ol class="ab-steps">${b.items.map(([h, t], i) => `<li><span>${String(i + 1).padStart(2, '0')}</span><div><h3>${esc(h)}</h3><p>${esc(t)}</p></div></li>`).join('')}</ol>`;
      case 'cards':
        return `<div class="ab-cards">${b.items.map(([h, t]) => `<article><h3>${esc(h)}</h3><p>${esc(t)}</p></article>`).join('')}</div>`;
      case 'compare':
        return `<div class="ab-compare">${b.title ? `<h3>${esc(b.title)}</h3>` : ''}<ol>${b.items.map(([k, v]) => `<li><b>${esc(k)}</b><p>${esc(v)}</p></li>`).join('')}</ol></div>`;
      case 'tiers':
        return `<ol class="ab-tiers">${b.items.map(([h, t], i) => `<li style="--d:${i}"><h3>${esc(h)}</h3><p>${esc(t)}</p></li>`).join('')}</ol>`;
      case 'goals':
        return `<ol class="ab-goals">${b.items.map(([l, h, t]) => `<li><span class="ab-letter">${esc(l)}</span><div><h3>${esc(h)}</h3><p>${esc(t)}</p></div></li>`).join('')}</ol>`;
      case 'layers':
        return `<div class="ab-layers">${b.items.map(([h, t], i) => `<article class="layer-${i}"><h3><i>${i + 1}</i>${esc(h)}</h3><p>${esc(t)}</p></article>`).join('')}</div>`;
      case 'link':
        return `<p><button type="button" class="btn" data-act="${esc(b.act)}" data-id="${esc(b.id)}">${esc(b.label)} <i aria-hidden="true">→</i></button></p>`;
      case 'flag':
        return `<div class="ab-flag">
          <figure class="ab-flag-fig"><div class="ab-flag-cloth"><img src="${esc(b.img)}" alt="${esc(b.alt)}" width="1200" height="800"></div><figcaption>Հ.Յ.Դ. դրօշակը</figcaption></figure>
          <div class="ab-flag-text">
            <p class="ab-flag-intro">${esc(b.intro)}</p>
            <ol class="ab-parts">${b.parts
              .map(([h, t, ic], i) => `<li><svg viewBox="0 0 24 24" aria-hidden="true">${PART_ICON[ic] || ''}</svg><div><h3><small>${String.fromCharCode(0x0531 + i)}.</small> ${esc(h)}</h3><p>${esc(t)}</p></div></li>`)
              .join('')}</ol>
            <p class="ab-flag-whole">${esc(b.whole)}</p>
          </div>
        </div>`;
    }
    return '';
  }

  open(sec) {
    this.isOpen = true;
    this.root.hidden = false;
    document.body.classList.add('about-open');
    requestAnimationFrame(() => this.root.classList.add('open'));
    const i = this.data ? this.data.sections.findIndex((s) => s.id === sec) : -1;
    this.go(i >= 0 ? i : this.i, { instant: true });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('open');
    document.body.classList.remove('about-open');
    setTimeout(() => !this.isOpen && (this.root.hidden = true), 300);
  }

  go(i, { instant = false } = {}) {
    if (!this.data) return;
    const n = this.data.sections.length;
    i = Math.max(0, Math.min(n - 1, i));
    const changed = i !== this.i;
    this.i = i;
    this.track.classList.toggle('no-anim', instant || reduceMotion());
    this.track.style.transform = `translate3d(${-i * 100}%,0,0)`;
    (this.slides || []).forEach((el, k) => {
      el.classList.toggle('active', k === i);
      el.inert = k !== i;
      el.setAttribute('aria-hidden', k === i ? 'false' : 'true');
    });
    this.dots.querySelectorAll('button').forEach((b, k) => {
      b.classList.toggle('on', k === i);
      if (k === i) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
    this.count.textContent = `${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
    this.root.querySelector('[data-about="prev"]').disabled = i === 0;
    this.root.querySelector('[data-about="next"]').disabled = i === n - 1;
    if (changed && this.onChange) this.onChange(this.data.sections[i].id);
    const sc = this.slides && this.slides[i] && this.slides[i].querySelector('.ab-scroll');
    if (sc && changed) sc.scrollTop = 0;
  }

  onKey(e) {
    if (!this.isOpen) return false;
    if (/INPUT|TEXTAREA/.test(e.target.tagName)) return false;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') this.go(this.i + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') this.go(this.i - 1);
    else if (e.key === 'Home') this.go(0);
    else if (e.key === 'End') this.go(this.data.sections.length - 1);
    else return false;
    e.preventDefault();
    return true;
  }
}
