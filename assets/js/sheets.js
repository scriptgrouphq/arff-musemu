// sheets.js — the single "reader sheet" used for every piece of detailed information
// (person dossiers, place notes, the phase cast network, the chapter index).

import { PHASES, PERSON_KINDS, PERSON_KINDS_PLURAL } from './legacy-data.js?v=20261214b';
import { state, esc, cleanTitle, pad2, phaseRange, phaseInfo, imagesFor } from './data.js?v=20261214b';
import { portraitHtml, figureHtml, refsHtml } from './media.js?v=20261214b';

export class Sheet {
  constructor(root, { onAction }) {
    this.root = root;
    this.panel = root.querySelector('.sheet-panel');
    this.body = root.querySelector('.sheet-body');
    this.kicker = root.querySelector('.sheet-kicker');
    this.backBtn = root.querySelector('.sheet-back');
    this.onAction = onAction;
    this.isOpen = false;
    this.backFn = null;
    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) this.close();
      else if (e.target.closest('.sheet-back') && this.backFn) this.backFn();
      else {
        const t = e.target.closest('[data-act]');
        if (t) this.onAction(t.dataset.act, { ...t.dataset, el: t });
      }
    });
  }

  open({ kicker = '', html = '', wide = false, back = null, cls = '' }) {
    this.kicker.textContent = kicker;
    this.body.innerHTML = html;
    this.body.scrollTop = 0;
    this.panel.classList.toggle('wide', wide);
    this.panel.dataset.cls = cls;
    this.backFn = back;
    this.backBtn.hidden = !back;
    this.root.hidden = false;
    requestAnimationFrame(() => this.root.classList.add('open'));
    this.isOpen = true;
    this.lastFocus = document.activeElement;
    this.panel.focus({ preventScroll: true });
    return this.body;
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('open');
    setTimeout(() => {
      if (!this.isOpen) this.root.hidden = true;
    }, 320);
    if (this.lastFocus && this.lastFocus.focus) this.lastFocus.focus({ preventScroll: true });
  }
}

const img = (slot, cls = '') => {
  const list = state.images[slot];
  if (!list || !list.length) return '';
  return `<figure class="d-photo ${cls}"><img src="${esc(list[0].src)}" alt="${esc(list[0].cap || '')}" loading="lazy">${list[0].cap ? `<figcaption>${esc(list[0].cap)}</figcaption>` : ''}</figure>`;
};

const evChip = (e) =>
  `<button type="button" class="chip-ev" data-act="goto-event" data-gi="${e.gi}"><b>${esc(cleanTitle(e.title))}</b><small>${esc(e.date)}</small></button>`;

/* ───────────── person dossier ───────────── */
export function personHtml(p) {
  const evs = (p.ev || []).map((id) => state.events.find((e) => e.id === id)).filter(Boolean);
  const row = (k, v) => (v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '');
  return `
  <article class="dossier">
    <header class="d-head">
      <p class="eyebrow"><b>${esc(PERSON_KINDS[p.kind] || 'Դէմք')}</b><span>${esc(p.role || '')}</span></p>
      <h2 class="d-name">${esc(p.name)}</h2>
      <p class="d-role">${esc(p.role)}</p>
    </header>
    <div class="d-grid">
      <aside class="d-side">
        ${img(p.uid)}
        <dl class="d-meta">
          ${row('Ծնունդ', p.born)}${row('Ծննդավայր', p.pob)}${row('Վախճան', p.died)}
        </dl>
      </aside>
      <div class="d-main">
        <p class="d-bio">${esc(p.bio)}</p>
        ${p.quote ? `<blockquote class="d-quote">${esc(p.quote)}</blockquote>` : ''}
        ${(p.deeds || []).length ? `<h4>Գործը</h4><ul class="d-deeds">${p.deeds.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
        ${p.fate ? `<h4>Վախճանը եւ յիշատակը</h4><p class="d-bio">${esc(p.fate)}</p>` : ''}
        ${evs.length ? `<h4>Առնչուող դէպքեր</h4><div class="chip-row">${evs.map(evChip).join('')}</div>` : ''}
      </div>
    </div>
  </article>`;
}

/* ───────────── person dossier (directory: one person across all phases) ───────────── */
export function personDirHtml(d) {
  const evs = d.ev.map((id) => state.events.find((e) => e.id === id)).filter(Boolean).sort((a, b) => a.y - b.y);
  const row = (k, v) => (v && !/^(—|անծանօթ)$/.test(v) ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '');
  // related people: co-appearing in the same events
  const rel = new Map();
  evs.forEach((e) => (e.people || []).forEach((u) => {
    const q = state.people[u];
    if (q && q.dir && q.dir !== d) rel.set(q.dir.id, q.dir);
  }));
  // related places: places whose event list overlaps
  const pls = state.places.filter((p) => (p.ev || []).some((id) => d.ev.includes(id)));
  const imgs = imagesFor('person', d.id);
  const others = imgs.filter((r) => !r.portrait);
  const src = d.entries.flatMap((p) => p.src || []);
  const multi = d.entries.length > 1;
  const PH = ['Ա', 'Բ', 'Գ', 'Դ', 'Ե', 'Զ', 'Է'];
  return `
  <article class="dossier">
    <header class="d-head d-head-portrait">
      ${portraitHtml(d, { size: 'l' })}
      <div>
        <p class="eyebrow"><b>${esc(PERSON_KINDS[d.kind] || 'Դէմք')}</b><span>${esc(d.role || '')}</span></p>
        <h2 class="d-name">${esc(d.name)}</h2>
        <p class="d-role">${esc(d.role)}</p>
      </div>
    </header>
    <div class="d-grid">
      <aside class="d-side">
        <dl class="d-meta">${row('Ծնունդ', d.born)}${row('Ծննդավայր', d.pob)}${row('Վախճան', d.died)}</dl>
        ${pls.length ? `<h4 class="d-side-h">Վայրեր</h4><div class="chip-row">${pls.map((p) => `<button type="button" class="chip" data-act="place" data-id="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div>` : ''}
      </aside>
      <div class="d-main">
        ${d.entries
          .map(
            (p) => `<section class="d-entry">
          ${multi ? `<h4>Փուլ ${PH[p.phi]} · ${esc(p.role || '')}</h4>` : ''}
          ${p.bio ? `<p class="d-bio">${esc(p.bio)}</p>` : ''}
          ${p.quote ? `<blockquote class="d-quote">${esc(p.quote)}</blockquote>` : ''}
          ${(p.deeds || []).length ? `${multi ? '' : '<h4>Գործը</h4>'}<ul class="d-deeds">${p.deeds.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
          ${p.fate ? `<h4>Վախճանը եւ յիշատակը</h4><p class="d-bio">${esc(p.fate)}</p>` : ''}
        </section>`
          )
          .join('')}
        ${others.length ? `<h4>Արխիւային պատկերներ</h4><div class="d-gallery">${others.map((r) => figureHtml(r, { ctx: imgs.map((x) => x.id), sizes: '260px' })).join('')}</div>` : ''}
        ${evs.length ? `<h4>Առնչուող դէպքեր</h4><div class="chip-row">${evs.map(evChip).join('')}</div>` : ''}
        ${rel.size ? `<h4>Առնչուող դէմքեր</h4><div class="chip-row">${[...rel.values()].map((q) => `<button type="button" class="chip" data-act="person-dir" data-id="${esc(q.id)}">${esc(q.name)}</button>`).join('')}</div>` : ''}
        ${refsHtml(src, { title: 'Արխիւային աղբիւրներ' })}
      </div>
    </div>
  </article>`;
}

/* ───────────── place notes ───────────── */
export function placeHtml(p, tab = 0) {
  const evs = (p.ev || []).map((id) => state.events.find((e) => e.id === id)).filter(Boolean);
  const arch = imagesFor('place', p.id);
  const gallery = (state.images[p.id] && state.images[p.id].length) || arch.length;
  const tabs = [['Ակնարկ', 'overview']];
  if (p.arf && p.arf.length) tabs.push(['ՀՅԴ-ի դերը', 'arf']);
  if (gallery) tabs.push(['Պատկերներ', 'gallery']);
  const t = tabs[tab] ? tabs[tab][1] : 'overview';
  let inner = '';
  if (t === 'overview') {
    inner = `
      ${img(p.id)}
      <dl class="d-meta d-meta-row">
        <div><dt>Ներկայ անունը</dt><dd>${esc(p.curHy || '—')}</dd></div>
        ${(p.other || []).length ? `<div><dt>Նախկին անուններ</dt><dd>${p.other.map(esc).join(' · ')}</dd></div>` : ''}
      </dl>
      <div class="two-col">
        <section><h4>Այսօր</h4><p class="d-bio">${esc(p.now || '')}</p></section>
        <section><h4>Նախապէս</h4><p class="d-bio">${esc(p.then || '')}</p></section>
      </div>`;
  } else if (t === 'arf') {
    inner = `<h4>ՀՅԴ-ի ներկայութիւնը այս վայրին մէջ</h4>
      <ol class="steps">${p.arf.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      ${evs.length ? `<h4>Առնչուող դէպքեր</h4><div class="chip-row">${evs.map(evChip).join('')}</div>` : ''}`;
  } else {
    inner = `<div class="gallery">${(state.images[p.id] || []).map((g) => `<figure><img src="${esc(g.src)}" alt="${esc(g.cap || '')}" loading="lazy">${g.cap ? `<figcaption>${esc(g.cap)}</figcaption>` : ''}</figure>`).join('')}${arch.map((r) => figureHtml(r, { ctx: arch.map((x) => x.id), sizes: '300px' })).join('')}</div>`;
  }
  return `
  <article class="dossier place">
    <header class="d-head">
      <p class="eyebrow"><b>${p.kind === 'site' ? 'Պատմական վայր' : 'Քաղաք'}</b><span>${esc((p.tag ? p.tag + ' · ' : '') + (p.curHy || ''))}</span></p>
      <h2 class="d-name">${esc(p.name)}</h2>
    </header>
    ${tabs.length > 1 ? `<div class="tabs" role="tablist">${tabs.map((x, i) => `<button type="button" role="tab" class="${i === tab ? 'on' : ''}" data-act="place-tab" data-id="${esc(p.id)}" data-tab="${i}">${x[0]}</button>`).join('')}</div>` : ''}
    <div class="d-pane">${inner}</div>
    <p class="sheet-foot"><button class="link-btn" type="button" data-act="place-focus" data-id="${esc(p.id)}">Ցոյց տալ քարտէզին վրայ <i aria-hidden="true">↗</i></button></p>
  </article>`;
}

/* ───────────── the cast network (ported from the original concept map) ───────────── */
const splitName = (name, max) => {
  const words = name.split(' ');
  const out = [];
  let cur = '';
  words.forEach((w) => {
    if ((cur + ' ' + w).trim().length > max && cur) {
      out.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  });
  if (cur) out.push(cur);
  return out.slice(0, 3);
};

export function castMapHtml(phi) {
  const list = state.peopleByPhase[phi];
  const W = 1000, H = 720, cx = W / 2, cy = H / 2 + 10;
  const groups = {};
  list.forEach((m) => (groups[m.kind] = groups[m.kind] || []).push(m));
  const kinds = Object.keys(groups);
  const total = list.length;
  let start = -Math.PI / 2;
  const nodes = [];
  const hubs = [];
  kinds.forEach((k) => {
    const n = groups[k].length;
    const span = Math.max(0.5, (n / total) * Math.PI * 2);
    const mid = start + span / 2;
    const hub = { k, x: cx + Math.cos(mid) * 175, y: cy + Math.sin(mid) * 140 };
    hubs.push(hub);
    groups[k].forEach((p, r) => {
      const a = start + (span * (r + 0.5)) / n;
      const f = 1 + (r % 2) * 0.13;
      nodes.push({ p, k, px: cx + Math.cos(a) * 330 * f, py: cy + Math.sin(a) * 262 * f, hub });
    });
    start += span;
  });
  const curve = (x1, y1, x2, y2, c) => {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    return `M${x1},${y1} Q${mx - (y2 - y1) * c},${my + (x2 - x1) * c} ${x2},${y2}`;
  };
  let svg = `<svg id="cm" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Փուլի հերոսներու կապերը">`;
  // cross links between people who share an event
  const links = [];
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i].p.ev || [], b = nodes[j].p.ev || [];
      if (a.some((x) => b.includes(x)) && nodes[i].k !== nodes[j].k) links.push([i, j]);
    }
  links.slice(0, 40).forEach(([i, j]) => {
    svg += `<path class="edge e${i} e${j}" d="${curve(nodes[i].px, nodes[i].py, nodes[j].px, nodes[j].py, 0.18)}" style="stroke:rgba(var(--tx-rgb),.16)" stroke-width="1" stroke-dasharray="3 5"/>`;
  });
  hubs.forEach((h) => (svg += `<path class="edge" d="${curve(cx, cy, h.x, h.y, 0.12)}" style="stroke:rgba(var(--ac-rgb),.55)" stroke-width="1.8"/>`));
  nodes.forEach((n, i) => (svg += `<path class="edge e${i}" d="${curve(n.hub.x, n.hub.y, n.px, n.py, 0.1)}" style="stroke:rgba(var(--ac2-rgb),.4)" stroke-width="1.2"/>`));
  hubs.forEach(
    (h) =>
      (svg += `<g><rect x="${h.x - 64}" y="${h.y - 14}" width="128" height="28" rx="14" style="fill:var(--s1);stroke:rgba(var(--ac-rgb),.6)" stroke-width="1.2"/><text x="${h.x}" y="${h.y + 4.5}" text-anchor="middle" class="hub">${esc(PERSON_KINDS_PLURAL[h.k] || h.k)}</text></g>`)
  );
  nodes.forEach((n, i) => {
    const lines = splitName(n.p.name, 16);
    svg += `<g class="nd" data-act="person" data-uid="${esc(n.p.uid)}" data-i="${i}" transform="translate(${n.px},${n.py})" tabindex="0" role="button" aria-label="${esc(n.p.name)}">
      <circle class="b" r="27" style="fill:var(--s2);stroke:rgba(var(--ac2-rgb),.75)" stroke-width="1.4"/>
      <text class="mono" y="9" text-anchor="middle">${esc((n.p.name || '?').trim().charAt(0))}</text>
      ${lines.map((l, k) => `<text class="nm" y="${44 + k * 14}" text-anchor="middle">${esc(l)}</text>`).join('')}
    </g>`;
  });
  svg += `<circle cx="${cx}" cy="${cy}" r="62" style="fill:#F2F1EC;stroke:rgba(var(--ac-rgb),.7)" stroke-width="2"/><image href="logo.png" x="${cx - 60}" y="${cy - 60}" width="120" height="120"/></svg>`;
  return `<div class="cast-map-wrap"><p class="eyebrow"><b>Փուլ ${esc(PHASES[phi].r)} · ${esc(PHASES[phi].s)}</b><span>Փուլի հերոսները</span></p>${svg}</div>`;
}

export function bindCastMap(root, onPerson) {
  const svg = root.querySelector('#cm');
  if (!svg) return;
  svg.querySelectorAll('.nd').forEach((m) => {
    const on = () => {
      svg.classList.add('hl');
      svg.querySelectorAll('.e' + m.dataset.i).forEach((p) => p.classList.add('on'));
    };
    const off = () => {
      svg.classList.remove('hl');
      svg.querySelectorAll('.on').forEach((p) => p.classList.remove('on'));
    };
    m.addEventListener('mouseenter', on);
    m.addEventListener('mouseleave', off);
    m.addEventListener('focus', on);
    m.addEventListener('blur', off);
    m.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onPerson(m.dataset.uid);
      }
    });
  });
}

/* ───────────── chapter index ───────────── */
export function chaptersHtml(phi, gi, sections) {
  return `
  <div class="chapters">
    <p class="eyebrow"><b>Ճանապարհացոյց</b><span>1890 — 2026</span></p>
    <ol class="ch-list">
      ${PHASES.map((p, i) => {
        const ph = phaseInfo(i);
        const evs = state.byPhase[i];
        const cur = i === phi;
        return `<li class="${cur ? 'cur' : ''}${i < phi ? ' before' : ''}${i === phi + 1 ? ' after' : ''}">
          <button type="button" class="ch-head" data-act="goto-phase" data-phi="${i}">
            <span class="ch-roman">${esc(p.r)}</span>
            <span class="ch-text"><small>${esc(phaseRange(i))} · ${evs.length} դէպք${cur ? ' · ներկայ փուլը' : i === phi - 1 ? ' · նախորդ' : i === phi + 1 ? ' · յաջորդ' : ''}</small><b>${esc(cleanTitle(ph.title))}</b><em>${esc(ph.kicker || '')}</em></span>
          </button>
          ${
            cur
              ? `<div class="ch-sub">
              <div class="ch-links">${(sections || []).map((s) => `<button type="button" class="link-btn" data-act="goto-section" data-start="${s.start}">${esc(s.label)}</button>`).join('')}</div>
              <ol class="ch-events">${evs
                .map((e, k) => `<li><button type="button" class="${e.gi === gi ? 'on' : ''}" data-act="goto-event" data-gi="${e.gi}"><span>${pad2(k + 1)}</span><i>${esc(e.date)}</i><b>${esc(cleanTitle(e.title))}</b></button></li>`)
                .join('')}</ol>
            </div>`
              : ''
          }
        </li>`;
      }).join('')}
    </ol>
  </div>`;
}
