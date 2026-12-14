// pages.js — turns one historical phase into a sequence of horizontally-paged editorial spreads.
// All text is taken verbatim from content.json; this module only decides *composition*.

import { PHASES, CATEGORIES, LEGEND_LABELS, PERSON_KINDS_PLURAL } from './legacy-data.js?v=20261214b';
import { state, esc, cleanTitle, pad2, phaseRange, phaseInfo, imagesFor } from './data.js?v=20261214b';
import { figureHtml, refsHtml, portraitHtml } from './media.js?v=20261214b';
import { zoomFromEventZ } from './geo.js?v=20261214b';

export const SECTION_LABEL = {
  opening: 'Բացում',
  lecture: 'Պատմութիւն',
  chronicle: 'Դէպքեր',
  cast: 'Հերոսներ',
  close: 'Աւարտ',
};

const paras = (arr, cls = '') => arr.map((t) => `<p${cls ? ` class="${cls}"` : ''}>${esc(t)}</p>`).join('');

const plateHtml = (key, caption, { label = 'Քարտէզ' } = {}) => `
  <figure class="plate" data-plate="${esc(key)}">
    <div class="plate-map"><canvas></canvas></div>
    <figcaption><span>${esc(caption || '')}</span><button class="link-btn" data-act="atlas" type="button">${label} <i aria-hidden="true">↗</i></button></figcaption>
  </figure>`;

/** Points describing the geographic extent of a phase (its events). */
export function phasePoints(phi) {
  const pts = state.byPhase[phi].map((e) => [e.lon, e.lat]);
  return pts.length ? pts : [[44.5, 40.2]];
}

const midYear = (phi, f = 0.5) => {
  const p = phaseInfo(phi);
  return p.y0 + (Math.min(p.y1, 2026) - p.y0) * f;
};

const dateSplit = (fact) => {
  const m = /^(.{1,34}?՝)\s*([\s\S]*)$/.exec(fact);
  return m ? { d: m[1], t: m[2] } : { d: '', t: fact };
};

function chunkBody(body, budget = 980) {
  const out = [];
  let cur = [];
  let len = 0;
  body.forEach((p) => {
    if (cur.length && len + p.length > budget) {
      out.push(cur);
      cur = [];
      len = 0;
    }
    cur.push(p);
    len += p.length;
  });
  if (cur.length) out.push(cur);
  return out;
}

export function buildPhasePages(phi) {
  const info = PHASES[phi];
  const ph = phaseInfo(phi);
  const events = state.byPhase[phi];
  const people = state.peopleByPhase[phi];
  const pages = [];
  const roman = info.r;
  const rng = phaseRange(phi);
  const push = (p) => pages.push({ phi, ...p });

  /* ── 1. editorial opening ── */
  push({
    id: `p${phi}-open`,
    section: 'opening',
    kind: 'opening',
    plate: { fit: phasePoints(phi), year: ph.y0, events: true, caption: info.s },
    html: `
    <section class="pg pg-open" data-kind="opening">
      <div class="open-numeral" aria-hidden="true">${esc(roman)}</div>
      <div class="open-main">
        <p class="eyebrow"><b>ՓՈՒԼ ${esc(roman)}</b><span>${esc(rng)}</span></p>
        <h1 class="open-title">${esc(cleanTitle(ph.title))}</h1>
        <p class="open-kicker">${esc(ph.kicker || '')}</p>
        <div class="open-actions">
          <button class="btn btn-primary" data-act="next" type="button">Սկսիլ ընթերցումը <i aria-hidden="true">→</i></button>
          <span class="hint">ընտրեցէք ← → ստեղները</span>
        </div>
      </div>
      <div class="open-side">
        <div class="open-flag"><canvas data-flag></canvas></div>
        ${plateHtml(`p${phi}-open`, info.s)}
      </div>
    </section>`,
  });

  /* ── 3. the essay: one paragraph per page ── */
  const essay = ph.essay || [];
  essay.forEach((text, i) => {
    const v = i % 3;
    const lo = Math.floor((events.length * i) / Math.max(1, essay.length));
    const hi = Math.max(lo + 2, Math.floor((events.length * (i + 1)) / Math.max(1, essay.length)) + 1);
    const slice = events.slice(lo, hi).map((e) => [e.lon, e.lat]);
    const plate =
      v === 1
        ? null
        : {
            fit: v === 0 ? phasePoints(phi) : slice.length > 1 ? slice : phasePoints(phi),
            year: midYear(phi, (i + 0.5) / essay.length),
            events: v === 0,
            caption: v === 0 ? info.s : `${esc(rng)}`,
          };
    const layout = v === 0 ? 'lr' : v === 1 ? 'solo' : 'rl';
    push({
      id: `p${phi}-essay${i}`,
      section: 'lecture',
      kind: 'essay',
      plate,
      html: `
      <section class="pg pg-essay layout-${layout}" data-kind="essay">
        <div class="col-text">
          <p class="eyebrow"><b>Փուլ ${esc(roman)} · Պատմութիւն</b><span>${esc(rng)}</span></p>
          <div class="prose prose-essay"><p>${esc(text)}</p></div>
        </div>
        ${plate ? `<div class="col-plate">${plateHtml(`p${phi}-essay${i}`, plate.caption)}</div>` : `<aside class="col-margin" aria-hidden="true"><span class="margin-n">${pad2(i + 1)}</span><span class="margin-rule"></span><span class="margin-y">${esc(rng)}</span></aside>`}
      </section>`,
    });
  });

  /* ── 7. events: each one a short chapter ── */
  events.forEach((ev, i) => {
    const cat = CATEGORIES[ev.cat] || CATEGORIES.found;
    const plateBase = {
      focus: { lon: ev.lon, lat: ev.lat, zoom: zoomFromEventZ(ev.z) },
      year: ev.y,
      flag: true,
      events: true,
      sel: i,
      caption: ev.place,
    };
    const left = i % 2 === 0;
    push({
      id: `ev-${ev.id}`,
      section: 'chronicle',
      kind: 'event',
      ev,
      plate: plateBase,
      html: `
      <section class="pg pg-event layout-${left ? 'lr' : 'rl'}" data-kind="event">
        <div class="col-text">
          <p class="eyebrow"><b>${pad2(i + 1)} / ${pad2(events.length)}</b><span>${esc(ev.date)} · ${esc(ev.place)}</span></p>
          <p class="cat-tag" style="--c:var(--cat-${esc(ev.cat)})"><i></i>${esc(cat[0])}${ev.folderA && !ev.id.startsWith('a_') ? '<em class="tag-a" title="Հարստացուած Ա. հատորի արխիւային նիւթով">արխիւ Ա</em>' : ''}${ev.id.startsWith('a_') ? '<em class="tag-a" title="Նոր դէպք՝ Ա. հատորի արխիւային նիւթէն">նոր · արխիւ Ա</em>' : ''}${ev.folderB ? `<em class="tag-a" title="Հարստացուած Բ. հատորի նիւթով">${ev.id.startsWith('b_') ? 'նոր · ' : ''}արխիւ Բ</em>` : ''}</p>
          <h2 class="event-title">${esc(cleanTitle(ev.title))}</h2>
          <p class="event-lead">${esc(ev.lead)}</p>
        </div>
        <div class="col-plate">${plateHtml(`ev-${ev.id}`, ev.place)}</div>
      </section>`,
    });

    const chunks = chunkBody(ev.body || []);
    const evImgs = imagesFor('event', ev.id);
    const evIds = evImgs.map((r) => r.id);
    const refs = refsHtml(ev.src);
    const arfBlock = `<aside class="arfbox"><h4>Դաշնակցութեան դերը</h4><p>${esc(ev.arf)}</p></aside>`;
    const lastLen = (chunks[chunks.length - 1] || []).reduce((a, b) => a + b.length, 0);
    const arfOwnPage = lastLen + (ev.arf || '').length > 1250 && chunks.length > 0;
    chunks.forEach((chunk, ci) => {
      const lastChunk = ci === chunks.length - 1;
      const withArf = lastChunk && !arfOwnPage;
      const flip = (i + ci) % 2 === 0;
      push({
        id: `ev-${ev.id}-b${ci}`,
        section: 'chronicle',
        kind: 'event-body',
        ev,
        plate: ci === 0 && !evImgs.length ? { ...plateBase, flag: false, caption: ev.date } : null,
        html: `
        <section class="pg pg-event-body layout-${ci === 0 ? (flip ? 'rl' : 'lr') : 'solo'}" data-kind="event-body">
          <div class="col-text">
            <p class="eyebrow"><b>Բացատրութիւն</b><span>${esc(cleanTitle(ev.title))}${chunks.length > 1 ? ` · ${ci + 1}/${chunks.length}` : ''}</span></p>
            <div class="prose">${paras(chunk)}</div>
            ${withArf ? arfBlock : ''}
            ${withArf || (lastChunk && arfOwnPage === false) ? refs : ''}
          </div>
          ${
            ci === 0
              ? evImgs.length
                ? `<div class="col-plate col-figure">${figureHtml(evImgs[0], { ctx: evIds, sizes: '(max-width:900px) 100vw, 38vw' })}${evImgs.length > 1 ? `<button type="button" class="link-btn more-imgs" data-act="image" data-id="${esc(evImgs[1].id)}" data-ctx="${esc(evIds.join(','))}">Եւս ${evImgs.length - 1} պատկեր <i aria-hidden="true">↗</i></button>` : ''}</div>`
                : `<div class="col-plate col-plate-sm">${plateHtml(`ev-${ev.id}-b${ci}`, ev.date)}</div>`
              : ''
          }
        </section>`,
      });
    });
    if (arfOwnPage || !chunks.length) {
      push({
        id: `ev-${ev.id}-arf`,
        section: 'chronicle',
        kind: 'event-arf',
        ev,
        html: `
        <section class="pg pg-event-body layout-solo" data-kind="event-arf">
          <div class="col-text">
            <p class="eyebrow"><b>Դաշնակցութեան դերը</b><span>${esc(cleanTitle(ev.title))}</span></p>
            ${arfBlock}
            ${refs}
          </div>
        </section>`,
      });
    }

    const evPeople = (ev.people || []).map((u) => state.people[u]).filter(Boolean);
    const hasAfter = (ev.legend && ev.legend.t) || ev.note || evPeople.length;
    if (hasAfter) {
      push({
        id: `ev-${ev.id}-after`,
        section: 'chronicle',
        kind: 'event-after',
        ev,
        html: `
        <section class="pg pg-after" data-kind="event-after">
          <p class="eyebrow"><b>${esc(cleanTitle(ev.title))}</b><span>${esc(ev.date)}</span></p>
          <div class="after-grid">
            ${
              (ev.legend && ev.legend.t) || ev.note
                ? `<div class="after-col"><h4>Աւանդութիւն</h4>
                ${ev.legend && ev.legend.t ? `<p class="legend"><i class="badge badge-${esc(ev.legend.l || 'trad')}">${esc(LEGEND_LABELS[ev.legend.l] || LEGEND_LABELS.trad)}</i>${esc(ev.legend.t)}</p>` : ''}
                ${ev.note ? `<p class="note-p">${esc(ev.note)}</p>` : ''}</div>`
                : ''
            }
            ${
              evPeople.length
                ? `<div class="after-col"><h4>Դէմքեր</h4><ul class="people-list">${evPeople
                    .map(
                      (p) => `<li><button type="button" class="with-portrait" data-act="person" data-uid="${esc(p.uid)}">${portraitHtml(p, { size: 'xs', interactive: false })}<span><b>${esc(p.name)}</b><small>${esc(p.role)}</small></span></button></li>`
                    )
                    .join('')}</ul></div>`
                : ''
            }
          </div>
        </section>`,
      });
    }
  });

  /* ── 8. the phase cast ── */
  if (people.length) {
    const groups = {};
    people.forEach((p) => (groups[p.kind] = groups[p.kind] || []).push(p));
    const order = Object.keys(PERSON_KINDS_PLURAL).filter((k) => groups[k]).concat(Object.keys(groups).filter((k) => !PERSON_KINDS_PLURAL[k]));
    push({
      id: `p${phi}-cast`,
      section: 'cast',
      kind: 'cast',
      html: `
      <section class="pg pg-cast" data-kind="cast">
        <header class="pg-head pg-head-row">
          <p class="eyebrow"><b>Փուլի հերոսները</b><span>${people.length} դէմք</span></p>
          <button class="btn" type="button" data-act="cast-map">Հերոսներու քարտէզ <i aria-hidden="true">↗</i></button>
        </header>
        <div class="cast-cols">
          ${order
            .map(
              (k) => `<div class="cast-group"><h4>${esc(PERSON_KINDS_PLURAL[k] || k)}</h4><ul>${groups[k]
                .map((p) => `<li><button type="button" data-act="person" data-uid="${esc(p.uid)}"><b>${esc(p.name)}</b><small>${esc(p.role)}</small></button></li>`)
                .join('')}</ul></div>`
            )
            .join('')}
        </div>
      </section>`,
    });
  }

  /* ── 9. ending & what comes next ── */
  const next = PHASES[phi + 1];
  const nextPh = next ? phaseInfo(phi + 1) : null;
  push({
    id: `p${phi}-close`,
    section: 'close',
    kind: 'close',
    html: `
    <section class="pg pg-close" data-kind="close">
      <div class="close-main">
        <p class="eyebrow"><b>Փուլ ${esc(roman)} · աւարտ</b><span>${esc(rng)}</span></p>
        ${
          ph.facts && ph.facts.length
            ? `<div class="close-record"><h3>Փուլին հետքերով</h3><ol class="facts facts-compact">${ph.facts
                .map((f) => {
                  const s = dateSplit(f);
                  return `<li><span class="fact-d">${esc(s.d)}</span><span class="fact-t">${esc(s.t)}</span></li>`;
                })
                .join('')}</ol>${ph.mapNote ? `<p class="note"><b>Քարտէզին մասին</b> ${esc(ph.mapNote)}</p>` : ''}${refsHtml(ph.src)}</div>`
            : ''
        }
        <h2 class="close-title">${next ? 'Յաջորդ փուլը' : 'Ճանապարհի աւարտը'}</h2>
        ${
          next
            ? `<button class="close-next" type="button" data-act="goto-phase" data-phi="${phi + 1}">
              <span class="close-roman" aria-hidden="true">${esc(next.r)}</span>
              <span class="close-info"><small>Փուլ ${esc(next.r)} · ${esc(phaseRange(phi + 1))}</small><b>${esc(cleanTitle(nextPh.title))}</b><em>${esc(nextPh.kicker || '')}</em></span>
              <i aria-hidden="true">→</i>
            </button>`
            : `<p class="close-lead">1890 — 2026</p>`
        }
        <div class="close-actions">
          <button class="btn" type="button" data-act="goto-phase" data-phi="${phi}">↺ Փուլի սկիզբը</button>
          <button class="btn" type="button" data-act="atlas">Բացել քարտէզը</button>
          ${phi > 0 ? `<button class="btn" type="button" data-act="goto-phase" data-phi="${phi - 1}">← Նախորդ փուլը</button>` : ''}
          ${!next ? `<button class="btn btn-primary" type="button" data-act="goto-phase" data-phi="0">Սկսիլ նորէն</button>` : ''}
        </div>
      </div>
    </section>`,
  });

  /* section ranges for the pager */
  const sections = [];
  pages.forEach((p, i) => {
    const last = sections[sections.length - 1];
    if (last && last.key === p.section) last.end = i;
    else sections.push({ key: p.section, label: SECTION_LABEL[p.section], start: i, end: i });
  });
  return { pages, sections };
}
