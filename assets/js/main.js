// main.js — application controller.
// Story (horizontal book) is the primary experience; the atlas, timeline and reader sheets support it.

import { loadData, state, esc, cleanTitle, pad2, phaseRange, eventById } from './data.js?v=20261214b';
import { Rooms, PLACE_CATS, placeEvents, placeCover } from './rooms.js?v=20261214b';
import { About } from './about.js?v=20261214b';
import { Search } from './search.js?v=20261214b';
import { Viewer, trapFocus } from './viewer.js?v=20261214b';
import { revealIn, initMotion } from './motion.js?v=20261214b';
import { buildGeoSet } from './geo.js?v=20261214b';
import { zoomFromEventZ } from './geo.js?v=20261214b';
import { Atlas } from './atlas.js?v=20261214b';
import { Stage } from './stage.js?v=20261214b';
import { Timeline } from './timeline.js?v=20261214b';
import { Sheet, personHtml, personDirHtml, placeHtml, castMapHtml, bindCastMap, chaptersHtml } from './sheets.js?v=20261214b';
import { Songbook } from './songs.js?v=20261214b';
import { initAuth, guardVisitor } from './auth.js?v=20261214b';
import { swipeToClose } from './touch.js?v=20261214b';
import { BordersExplorer } from './borders.js?v=20261214b';
import { FlagCanvas, loadFlag, reduceMotion } from './flag.js?v=20261214b';
import { buildEiffelSprite } from './eiffel.js?v=20261214b';
import { phasePoints } from './pages.js?v=20261214b';
import { PHASES, eraFlagSvg, eraAt } from './legacy-data.js?v=20261214b';

const $ = (id) => document.getElementById(id);
const app = { atlasOpen: false, present: false, geoLo: null, geoHi: null, view: 'journey', homeOpen: true };
const landmark = { id: 'paris', lon: 2.2945, lat: 48.8584, sprite: null };

let stage, timeline, sheet, songs, atlas, borders, introAtlas, introDrift, introFlag, rooms, about, search, viewer;

/* ───────────────────────── helpers ───────────────────────── */

const phaseOfPage = () => (stage ? stage.phi : 0);
const curEvent = () => (stage && stage.page && stage.page.ev ? stage.page.ev : null);

function setHash() {
  if (app.view !== 'journey' || app.homeOpen) return;
  const ev = curEvent();
  const h = ev ? ev.id : 'p' + stage.phi;
  try {
    history.replaceState(null, '', '#' + h);
  } catch {}
}

function updateChapterChip() {
  const phi = stage.phi;
  $('chRoman').textContent = PHASES[phi].r;
  $('chTitle').textContent = PHASES[phi].s;
  $('chRange').textContent = phaseRange(phi);
  $('chPrev').disabled = phi === 0;
  $('chNext').disabled = phi === PHASES.length - 1;
}

/* ───────────────────────── navigation ───────────────────────── */

function goPhase(phi, { last = false } = {}) {
  sheet.close();
  stage.load(phi, last ? -1 : 0);
}

function goEvent(gi) {
  const ev = state.events[gi];
  if (!ev) return;
  sheet.close();
  stage.load(ev.phi, { ev: ev.id });
}

function stepEvent(d) {
  const ev = curEvent();
  let gi;
  if (ev) gi = ev.gi + d;
  else gi = d > 0 ? (state.byPhase[stage.phi][0] || { gi: 0 }).gi : Math.max(0, (state.byPhase[stage.phi][0] || { gi: 1 }).gi - 1);
  gi = Math.max(0, Math.min(state.events.length - 1, gi));
  goEvent(gi);
}

function onStageChange({ phi, index, page }) {
  updateChapterChip();
  const ev = page.ev || null;
  timeline.set({ gi: ev ? ev.gi : null, phi, year: ev ? ev.y : PHASES[phi].a });
  setHash();
  syncAtlas();
  // presentation HUD
  $('prCount').textContent = `${pad2(index + 1)} / ${pad2(stage.length)}`;
  $('presentProgress').firstElementChild.style.transform = `scaleX(${(index + 1) / stage.length})`;
}

/* ───────────────────────── atlas view ───────────────────────── */

function syncAtlas() {
  if (!atlas) return;
  const phi = stage.phi;
  const ev = curEvent();
  const list = state.byPhase[phi];
  atlas.setEvents(list, ev ? ev.pi : -1);
  const year = ev ? ev.y : PHASES[phi].a + 0.01;
  atlas.setYear(year);
  atlas.setFlag(!!ev);
  const era = eraAt(year);
  $('eraBadge').querySelector('.era-flag').innerHTML = eraFlagSvg(era.k);
  $('eraBadge').querySelector('b').textContent = era.n;
  $('eraBadge').title = era.s;
  // caption
  const cap = $('atlasCaption');
  if (ev) {
    cap.innerHTML = `<p class="eyebrow"><b>Փուլ ${esc(PHASES[phi].r)} · ${pad2(ev.pi + 1)} / ${pad2(list.length)}</b><span>${esc(ev.date)} · ${esc(ev.place)}</span></p>
      <h2>${esc(cleanTitle(ev.title))}</h2>
      <p>${esc(ev.lead)}</p>
      <div class="cap-actions"><button class="btn btn-primary" type="button" data-act="read">Կարդալ <i aria-hidden="true">↗</i></button>
      <button class="icon-btn" type="button" data-act="ev-prev" aria-label="Նախորդ դէպք">‹</button><button class="icon-btn" type="button" data-act="ev-next" aria-label="Յաջորդ դէպք">›</button></div>`;
  } else {
    cap.innerHTML = `<p class="eyebrow"><b>Փուլ ${esc(PHASES[phi].r)}</b><span>${esc(phaseRange(phi))}</span></p>
      <h2>${esc(cleanTitle(state.content[phi].phase.title))}</h2>
      <p>${esc(state.content[phi].phase.kicker || '')}</p>
      <div class="cap-actions"><button class="btn btn-primary" type="button" data-act="read">Կարդալ <i aria-hidden="true">↗</i></button>
      <button class="icon-btn" type="button" data-act="ev-next" aria-label="Առաջին դէպք">›</button></div>`;
  }
  if (app.atlasOpen && !borders.isOpen) frameAtlas();
}

function initCapToggle() {
  const v = $('atlasView'), b = $('capToggle'), cap = $('atlasCaption');
  if (!b) return;
  const apply = (hide) => {
    v.classList.toggle('cap-hidden', hide);
    b.setAttribute('aria-expanded', String(!hide));
    b.firstElementChild.textContent = hide ? 'Ցոյց տալ' : 'Թաքցնել';
  };
  const measure = () => v.style.setProperty('--cap-h', (v.classList.contains('cap-hidden') ? 0 : cap.offsetHeight) + 'px');
  apply(matchMedia('(max-width:700px)').matches);
  b.addEventListener('click', () => { apply(!v.classList.contains('cap-hidden')); measure(); });
  if (window.ResizeObserver) new ResizeObserver(measure).observe(cap);
  measure();
}

function frameAtlas({ instant = false } = {}) {
  const ev = curEvent();
  const wide = innerWidth > 900;
  const padL = wide ? 460 : 40;
  if (ev) {
    // keep the focused event in the free area right of the caption card
    atlas.fit([[ev.lon, ev.lat]], { padL: wide ? 380 : 30, padR: 30, padT: 70, padB: wide ? 40 : 190, minZoom: zoomFromEventZ(ev.z) - 0.5, maxZoom: zoomFromEventZ(ev.z) - 0.5, instant });
  } else {
    atlas.fit(phasePoints(stage.phi), { padL, padR: 60, padT: 90, padB: wide ? 70 : 200, maxZoom: 7.2, instant });
  }
}

function openAtlas({ overview = false } = {}) {
  if (app.atlasOpen) return;
  atlas.placeZoomShift = 1.4;
  app.atlasOpen = true;
  const v = $('atlasView');
  v.hidden = false;
  document.body.classList.add('atlas-open');
  atlas.setActive(true);
  atlas.resize();
  // start from the plate-like wide view, then glide to the focus
  const ev = curEvent();
  const pts = phasePoints(stage.phi);
  atlas.fit(pts, { padL: innerWidth > 900 ? 460 : 40, padR: 60, padT: 90, padB: 100, maxZoom: 7, instant: true });
  syncAtlas();
  requestAnimationFrame(() => v.classList.add('open'));
  if (overview) {
    const all = state.places.filter((p) => p.lon > 25 && p.lon < 50 && p.lat > 30 && p.lat < 45).map((p) => [p.lon, p.lat]);
    atlas.fit(all, { padL: 60, padR: innerWidth > 900 ? 380 : 40, padT: 90, padB: 110, maxZoom: 6.4, duration: 1400 });
  } else if (ev) setTimeout(() => app.atlasOpen && frameAtlas(), 80);
}

function closeAtlas() {
  if (!app.atlasOpen) return;
  app.atlasOpen = false;
  const v = $('atlasView');
  v.classList.remove('open');
  document.body.classList.remove('atlas-open');
  hideMapInfo();
  if (app.view === 'map') {
    app.view = 'journey';
    setNav('journey');
    writeUrl(curEvent() ? curEvent().id : 'p' + stage.phi, false);
  }
  if (borders.isOpen) borders.close();
  setTimeout(() => {
    if (!app.atlasOpen) {
      v.hidden = true;
      atlas.setActive(false);
    }
  }, 420);
}

/* ───────────────────────── sheets ───────────────────────── */

function openPersonDir(id, back = null) {
  const d = state.dirById[id];
  if (!d) return;
  sheet.open({ kicker: 'Դէմք', html: personDirHtml(d), back, cls: 'person' });
}

function openPerson(uid, backToCast = false) {
  const p = state.people[uid];
  if (!p) return;
  sheet.open({
    kicker: 'Դէմք',
    html: p.dir ? personDirHtml(p.dir) : personHtml(p),
    back: backToCast ? () => openCast() : sheet.isOpen && sheet.panel.dataset.cls === 'cast' ? () => openCast() : null,
    cls: 'person',
  });
}

function openCast() {
  const body = sheet.open({ kicker: 'Հերոսներու քարտէզ', html: castMapHtml(stage.phi), wide: true, cls: 'cast' });
  bindCastMap(body, (uid) => openPerson(uid, true));
}

function openPlace(p, tab = 0) {
  if (!p) return;
  atlas.selPlace = p.id;
  atlas.invalidate();
  sheet.open({ kicker: p.kind === 'site' ? 'Պատմական վայր' : 'Քաղաք', html: placeHtml(p, tab), cls: 'place' });
  sheet.currentPlace = p;
}

function openChapters() {
  const ev = curEvent();
  sheet.open({ kicker: 'Փուլերու ցանկ', html: chaptersHtml(stage.phi, ev ? ev.gi : null, stage.sections), cls: 'chapters' });
  const cur = sheet.body.querySelector('.ch-events .on') || sheet.body.querySelector('.ch-list li.cur');
  if (cur) cur.scrollIntoView({ block: 'center' });
}

function onAction(act, d) {
  switch (act) {
    case 'goto-phase':
      showView('journey');
      return goPhase(+d.phi, { last: !!d.last });
    case 'goto-event':
      showView('journey');
      return goEvent(+d.gi);
    case 'goto-event-id': {
      const e = eventById(d.id);
      if (e) {
        showView('journey');
        goEvent(e.gi);
      }
      return;
    }
    case 'event-map': {
      const e = state.events[+d.gi];
      if (!e) return;
      showView('journey');
      goEvent(e.gi);
      openAtlas();
      return;
    }
    case 'person-dir':
      return route('people', d.id);
    case 'story':
      return route('library', d.id);
    case 'place-page':
      return route('places', d.id);
    case 'route':
      return route(d.route, d.id || '');
    case 'place': {
      const p = state.placeById[d.id];
      if (!p) return;
      if (app.atlasOpen) return showMapInfo(p);
      return route('places', p.id);
    }
    case 'image':
      return viewer.open(d.id, (d.ctx || '').split(',').filter(Boolean));
    case 'about':
      return route('about', d.sec || '');
    case 'close-about':
      return route('journey');
    case 'goto-section':
      sheet.close();
      return stage.go(+d.start);
    case 'person': {
      const p = state.people[d.uid];
      return p && p.dir ? route('people', p.dir.id) : openPerson(d.uid, sheet.isOpen && sheet.panel.dataset.cls === 'cast');
    }
    case 'cast-map':
      return openCast();
    case 'atlas':
      if (app.view !== 'journey') showView('journey');
      return openAtlas();
    case 'read':
      closeAtlas();
      return;
    case 'ev-prev':
      return stepEvent(-1);
    case 'ev-next':
      return stepEvent(1);
    case 'home':
      return route('home');
    case 'place-tab': {
      const p = state.placeById[d.id];
      return sheet.open({ kicker: p.kind === 'site' ? 'Պատմական վայր' : 'Քաղաք', html: placeHtml(p, +d.tab), cls: 'place' });
    }
    case 'place-focus':
      return route('map', d.id);
  }
}

/* ───────────────────────── museum views & routing ─────────────────────────
   Views: home · journey (the book) · map (journey + atlas) · library · people · places · archive · about.
   URLs:  #/home  #/library[/<eventId>]  #/people[/<id>]  #/places[/<id>]  #/archive[/<imageId>]
          #/map[/<placeId>]  #/about[/<section>]  — and the original journey links #e1_1, #p3. */

const ROOMS = ['library', 'people', 'places', 'archive'];

function setNav(view) {
  const nav = $('mainNav');
  let cur = null;
  nav.querySelectorAll('[data-route]').forEach((b) => {
    if (b.dataset.route === view) {
      b.setAttribute('aria-current', 'page');
      cur = b;
    } else b.removeAttribute('aria-current');
  });
  const ink = nav.querySelector('.nav-ink');
  if (ink) {
    if (cur && getComputedStyle(nav).flexDirection === 'row') {
      ink.style.width = cur.offsetWidth - 24 + 'px';
      ink.style.transform = `translateX(${cur.offsetLeft + 12}px)`;
      ink.style.opacity = 1;
    } else ink.style.opacity = 0;
  }
  document.body.dataset.view = view;
}

function showView(view, opts = {}) {
  if (view !== 'home') hideHome();
  if (view === 'journey' && app.view === 'map' && app.atlasOpen) closeAtlas();
  if (view !== 'journey' && view !== 'map') {
    sheet.close();
    if (app.atlasOpen) closeAtlas();
    if (app.present) setPresent(false);
  }
  if (ROOMS.includes(view)) {
    about.close();
    rooms.open(view, opts.id || null);
  } else rooms.close();
  if (view === 'about') about.open(opts.sec);
  else about.close();
  app.view = view === 'home' ? app.view : view;
  setNav(view === 'home' ? 'home' : view);
  if (view === 'journey') {
    setHash();
    requestAnimationFrame(() => $('book').focus({ preventScroll: true }));
  }
  if (view === 'map') {
    sheet.close();
    if (!app.atlasOpen) openAtlas({ overview: !opts.id });
    app.view = 'map';
    setNav('map');
    if (opts.id && state.placeById[opts.id]) {
      const p = state.placeById[opts.id];
      atlas.selPlace = p.id;
      atlas.flyTo({ lon: p.lon, lat: p.lat, zoom: 7.8 }, { duration: 1500 });
      showMapInfo(p);
    }
  }
}

function writeUrl(h, push) {
  const url = '#' + h;
  if (location.hash === url) return;
  try {
    push ? history.pushState(null, '', url) : history.replaceState(null, '', url);
  } catch {}
}

/** Navigate to a museum area (pushes a history entry). */
function route(view, arg = '', { push = true } = {}) {
  if (viewer.isOpen && !(view === 'archive' && arg)) viewer.close();
  if (view === 'home') {
    showHome();
    writeUrl('/home', push);
    return;
  }
  if (view === 'journey') {
    showView('journey');
    const ev = curEvent();
    writeUrl(ev ? ev.id : 'p' + stage.phi, push);
    return;
  }
  if (view === 'about') {
    showView('about', { sec: arg });
    writeUrl('/about' + (arg ? '/' + arg : ''), push);
    return;
  }
  if (view === 'map') {
    showView('map', { id: arg });
    writeUrl('/map' + (arg ? '/' + arg : ''), push);
    return;
  }
  if (ROOMS.includes(view)) {
    if (view === 'archive' && arg) {
      showView('archive');
      writeUrl('/archive/' + arg, push);
      if (state.archiveById[arg]) viewer.open(arg, state.archive.map((r) => r.id));
      return;
    }
    showView(view, { id: arg });
    writeUrl('/' + view + (arg ? '/' + arg : ''), push);
  }
}

/** Read the current URL and show the matching view (deep links + back/forward). */
function applyUrl() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (viewer.isOpen && !/^\/archive\/./.test(h)) viewer.close();
  if (h.startsWith('/')) {
    const [view, arg] = h.slice(1).split('/');
    if (view === 'home') return showHome();
    if (view === 'about') return showView('about', { sec: arg });
    if (view === 'map') return showView('map', { id: arg });
    if (ROOMS.includes(view)) {
      if (view === 'archive') {
        showView('archive');
        if (arg && state.archiveById[arg]) viewer.open(arg, state.archive.map((r) => r.id));
        return;
      }
      return showView(view, { id: arg });
    }
  }
  const hev = state.events.find((e) => e.id === h);
  showView('journey');
  if (hev) {
    if (!(curEvent() && curEvent().id === hev.id)) stage.load(hev.phi, { ev: hev.id });
  } else if (/^p\d$/.test(h) && +h[1] < PHASES.length && stage.phi !== +h[1]) stage.load(+h[1], 0);
}

/* ── map: category layers & location panel ── */
const mapCats = new Set(Object.keys(PLACE_CATS));
let mapEvents = true;

function buildMapLayers() {
  const list = $('mlList');
  const count = (k) => state.places.filter((p) => (p.cats || []).includes(k)).length;
  list.innerHTML =
    Object.entries(PLACE_CATS)
      .map(([k, l]) => `<li><label><input type="checkbox" data-mlcat="${k}" checked><i class="ml-sw ml-${k}"></i><span>${esc(l)}</span><em>${count(k)}</em></label></li>`)
      .join('') + `<li class="ml-sep"><label><input type="checkbox" data-mlcat="__events" checked><i class="ml-sw ml-events"></i><span>Պատմական դէպքերը</span><em>${state.events.length}</em></label></li>`;
  const apply = () => {
    atlas.placeVisible = (p) => (p.cats || []).some((c) => mapCats.has(c));
    atlas.hideEvents = !mapEvents;
    atlas.invalidate();
    list.querySelectorAll('[data-mlcat]').forEach((i) => (i.checked = i.dataset.mlcat === '__events' ? mapEvents : mapCats.has(i.dataset.mlcat)));
    const off = Object.keys(PLACE_CATS).length - mapCats.size + (mapEvents ? 0 : 1);
    $('mlCount').textContent = off ? `${off} թաքուն` : '';
    const sp = state.placeById[atlas.selPlace];
    if (sp && !atlas.placeVisible(sp)) hideMapInfo();
  };
  list.addEventListener('change', (e) => {
    const k = e.target.dataset.mlcat;
    if (!k) return;
    if (k === '__events') mapEvents = e.target.checked;
    else e.target.checked ? mapCats.add(k) : mapCats.delete(k);
    apply();
  });
  $('mapLayers').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ml]');
    if (!b) return;
    if (b.dataset.ml === 'all-on') Object.keys(PLACE_CATS).forEach((k) => mapCats.add(k));
    else mapCats.clear();
    apply();
  });
  $('mlToggle').onclick = () => {
    const open = $('mlPanel').hidden;
    $('mlPanel').hidden = !open;
    $('mlToggle').setAttribute('aria-expanded', open);
    $('mapLayers').classList.toggle('open', open);
  };
  apply();
}

function showMapInfo(p) {
  const box = $('mapInfo');
  atlas.selPlace = p.id;
  atlas.invalidate();
  const evs = placeEvents(p);
  const cover = placeCover(p);
  const ppl = new Map();
  evs.forEach((e) => (e.people || []).forEach((u) => state.people[u] && state.people[u].dir && ppl.set(state.people[u].dir.id, state.people[u].dir)));
  box.innerHTML = `
    <button class="icon-btn mi-close" type="button" data-mi="close" aria-label="Փակել">✕</button>
    <div class="mi-img${cover.photo ? '' : ' is-map'}"><img src="${esc(cover.src)}" alt="" loading="lazy"></div>
    <div class="mi-body">
      <p class="eyebrow"><b>${esc((p.cats || []).map((k) => PLACE_CATS[k]).join(' · '))}</b></p>
      <h2>${esc(p.name)}</h2>
      <p class="mi-sub">${esc(p.curHy || '')}</p>
      <p class="mi-text">${esc((p.then || '').slice(0, 260))}${(p.then || '').length > 260 ? '…' : ''}</p>
      ${evs.length ? `<h3>Դէպքեր</h3><ul class="mi-list">${evs.slice(0, 5).map((e) => `<li><a href="#/library/${esc(e.id)}" data-act="story" data-id="${esc(e.id)}"><small>${esc(e.date)}</small>${esc(cleanTitle(e.title))}</a></li>`).join('')}</ul>` : ''}
      ${ppl.size ? `<h3>Դէմքեր</h3><p class="mi-people">${[...ppl.values()].slice(0, 6).map((d) => `<a href="#/people/${esc(d.id)}" data-act="person-dir" data-id="${esc(d.id)}">${esc(d.name)}</a>`).join('')}</p>` : ''}
      <button type="button" class="btn btn-primary btn-block" data-act="place-page" data-id="${esc(p.id)}">Վայրին էջը <i aria-hidden="true">→</i></button>
    </div>`;
  box.hidden = false;
  $('atlasView').classList.add('info-open');
  requestAnimationFrame(() => box.classList.add('open'));
}

function hideMapInfo() {
  const box = $('mapInfo');
  if (!box || box.hidden) return;
  box.classList.remove('open');
  $('atlasView').classList.remove('info-open');
  atlas.selPlace = null;
  atlas.invalidate();
  setTimeout(() => !box.classList.contains('open') && (box.hidden = true), 260);
}

/* ── the entrance (home) stays alive: it can be re-opened from the brand ── */
function showHome() {
  const intro = $('intro');
  if (!intro) return;
  app.homeOpen = true;
  sheet.close();
  if (app.present) setPresent(false);
  rooms.close();
  about.close();
  intro.hidden = false;
  intro.classList.remove('gone', 'leaving');
  document.body.classList.add('home-open');
  introAtlas.setActive(true);
  introAtlas.resize();
  introAtlas.setView({ lon: 26, lat: 28, zoom: 2.55 });
  startDrift();
  introFlag.start();
  setNav('home');
  $('go').focus({ preventScroll: true });
}

function hideHome({ animate = false } = {}) {
  if (!app.homeOpen) return;
  app.homeOpen = false;
  const intro = $('intro');
  document.body.classList.remove('is-loading', 'home-open');
  document.body.classList.add('ready');
  clearInterval(introDrift);
  const done = () => {
    intro.classList.add('gone');
    setTimeout(() => {
      if (app.homeOpen) return;
      intro.hidden = true;
      introAtlas.setActive(false);
      introFlag.stop();
    }, 900);
  };
  if (animate && !reduceMotion()) {
    intro.classList.add('leaving');
    introAtlas.flyTo({ lon: 44.5, lat: 40.6, zoom: 5.8 }, { duration: 2000 });
    setTimeout(done, 1250);
  } else done();
}

function startDrift() {
  clearInterval(introDrift);
  if (reduceMotion()) return;
  introDrift = setInterval(() => {
    introAtlas.cam.x += 0.0035;
    introAtlas.invalidate();
  }, 40);
}

/* ───────────────────────── presentation mode ───────────────────────── */

let hudTimer = 0;
function showHud() {
  const bar = $('presentBar');
  bar.classList.add('show');
  document.body.classList.remove('idle');
  clearTimeout(hudTimer);
  hudTimer = setTimeout(() => {
    bar.classList.remove('show');
    document.body.classList.add('idle');
  }, 2800);
}

async function setPresent(on) {
  if (on === app.present) return;
  app.present = on;
  document.body.classList.toggle('present', on);
  $('presentBar').hidden = !on;
  $('presentProgress').hidden = !on;
  if (on) {
    showHud();
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    } catch {}
  } else {
    clearTimeout(hudTimer);
    document.body.classList.remove('idle');
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
    } catch {}
  }
  // let layout settle, then refresh canvases
  setTimeout(() => {
    window.dispatchEvent(new Event('resize'));
    if (app.atlasOpen) frameAtlas({ instant: true });
  }, 120);
}

/* ───────────────────────── keyboard ───────────────────────── */

function typing(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
}

function onKey(e) {
  if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K') && search) {
    e.preventDefault();
    return search.open();
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (viewer && viewer.onKey(e)) return;
  if (search && search.onKey(e)) return;
  if (sheet && sheet.isOpen && e.key === 'Tab') return trapFocus(e, sheet.panel);
  if (!window.__ready) return;
  if (!typing(e) && e.key === '/') {
    e.preventDefault();
    return search.open();
  }
  if (app.homeOpen) return;
  if (e.key === 'Escape') {
    if ($('sform').classList.contains('on')) return $('sform').classList.remove('on');
    if (songs.isOpen) return songs.close();
    if (sheet.isOpen) return sheet.close();
    if (borders.isOpen) return borders.close();
    if (!$('mapInfo').hidden) return hideMapInfo();
    if (app.atlasOpen) return closeAtlas();
    if (app.present) return setPresent(false);
    if (rooms.isOpen || about.isOpen) return route('journey');
    return;
  }
  if (typing(e) || songs.isOpen) return;
  if (about.isOpen) return about.onKey(e);
  if (rooms.isOpen) return rooms.onKey(e);
  if (app.present) showHud();
  const k = e.key;
  if (sheet.isOpen) return;
  if (k === 'ArrowRight' || k === 'PageDown' || (k === ' ' && !app.atlasOpen)) {
    e.preventDefault();
    return app.atlasOpen ? stepEvent(1) : stage.next();
  }
  if (k === 'ArrowLeft' || k === 'PageUp') {
    e.preventDefault();
    return app.atlasOpen ? stepEvent(-1) : stage.prev();
  }
  if (k === 'Home' && !app.atlasOpen) return stage.go(0);
  if (k === 'End' && !app.atlasOpen) return stage.go(stage.length - 1);
  if (k === 'm' || k === 'M') return app.atlasOpen ? closeAtlas() : route('map');
  if (k === 'p' || k === 'P') return setPresent(!app.present);
  if (k === 'i' || k === 'I') return openChapters();
  if (app.atlasOpen && (k === '+' || k === '=')) return atlas.zoomBy(0.8);
  if (app.atlasOpen && (k === '-' || k === '_')) return atlas.zoomBy(-0.8);
}

/* ───────────────────────── tooltip on the atlas ───────────────────────── */

function bindAtlasInteractions() {
  const tip = $('tip');
  atlas.onPickEvent = (i) => {
    const e = state.byPhase[stage.phi][i];
    if (e) goEvent(e.gi);
  };
  atlas.onPickPlace = (p) => showMapInfo(p);
  buildMapLayers();
  $('mapInfo').addEventListener('click', (e) => {
    if (e.target.closest('[data-mi="close"]')) return hideMapInfo();
    const a = e.target.closest('[data-act]');
    if (a) {
      e.preventDefault();
      onAction(a.dataset.act, { ...a.dataset });
    }
  });
  atlas.onPickLandmark = () => showMapInfo(state.placeById.paris);
  atlas.onHover = (h, x, y) => {
    if (!h) return (tip.hidden = true);
    let text = '';
    if (h.kind === 'event') {
      const e = state.byPhase[stage.phi][h.ref];
      text = `<b>${pad2(h.ref + 1)}</b> ${esc(cleanTitle(e.title))}<small>${esc(e.date)}</small>`;
    } else if (h.kind === 'place') text = `<b>${esc(h.ref.name)}</b><small>${esc(h.ref.curHy || '')}</small>`;
    else text = `<b>Փարիզ</b>`;
    tip.innerHTML = text;
    tip.hidden = false;
    tip.style.left = Math.min(innerWidth - 280, x + 16) + 'px';
    tip.style.top = Math.max(60, y - 8) + 'px';
  };
  const c = $('atlasCanvas');
  c.addEventListener('pointerleave', () => (tip.hidden = true));

  $('zIn').onclick = () => atlas.zoomBy(0.8);
  $('zOut').onclick = () => atlas.zoomBy(-0.8);
  $('zFit').onclick = () => {
    if (borders.isOpen) borders.refresh(true);
    else frameAtlas();
  };
  $('zArm').onclick = () => {
    const on = $('zArm').getAttribute('aria-pressed') !== 'true';
    $('zArm').setAttribute('aria-pressed', on);
    atlas.setShowModern(on);
  };
  $('zBorders').onclick = () => borders.toggle();
  $('atlasCaption').addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]');
    if (t) onAction(t.dataset.act, t.dataset);
  });
}

/* ───────────────────────── boot ───────────────────────── */

async function boot() {
  initMotion();
  const go = $('go');
  await Promise.all([document.fonts ? document.fonts.load('400 16px AMU') : null, document.fonts ? document.fonts.load('400 16px AG') : null, loadFlag()]).catch(() => {});
  await loadData();
  app.geoLo = buildGeoSet(state.world110);
  app.geoHi = buildGeoSet(state.world50);

  // intro backdrop: a slow, quiet world
  introAtlas = new Atlas($('introMap'), { geoLo: app.geoLo, geoHi: app.geoHi, interactive: false, labels: false, minZoom: 1.5, maxZoom: 12 });
  introAtlas.setView({ lon: 26, lat: 28, zoom: 2.55 });
  introAtlas.setYear(1890, true);
  startDrift();
  introFlag = new FlagCanvas($('introFlag'), { width: 88 });
  introFlag.start();

  sheet = new Sheet($('sheet'), { onAction });
  viewer = new Viewer($('viewer'), { onAction });
  rooms = new Rooms($('room'), { onAction });
  rooms.onRender = (root) => revealIn(root);
  about = new About($('about'), { onAction });
  about.onChange = (sec) => app.view === 'about' && writeUrl('/about/' + sec, false);
  await about.load().catch((e) => console.warn('about.json unavailable', e));
  search = new Search($('search'), { onAction, aboutIndex: () => about.index() });
  guardVisitor();
  initAuth();
  initCapToggle();
  // swipe down closes panels on touch screens
  swipeToClose(document.querySelector('#sheet .sheet-panel'), { scroller: document.querySelector('#sheet .sheet-body'), isOpen: () => sheet.isOpen, onClose: () => sheet.close() });
  swipeToClose(document.querySelector('#viewer .viewer-panel'), { scroller: document.querySelector('#viewer .viewer-meta') || document.querySelector('#viewer .viewer-panel'), isOpen: () => viewer.isOpen, onClose: () => viewer.close() });
  swipeToClose(document.querySelector('#search .search-panel'), { scroller: document.getElementById('sResults'), isOpen: () => !document.getElementById('search').hidden, onClose: () => search.close() });
  swipeToClose($('mapInfo'), { isOpen: () => !$('mapInfo').hidden && $('mapInfo').classList.contains('open'), onClose: () => hideMapInfo() });
  swipeToClose($('songs'), { scroller: document.getElementById('scont'), isOpen: () => songs.isOpen, onClose: () => songs.close() });
  swipeToClose(document.querySelector('#authForm'), { isOpen: () => !$('authBox').hidden, onClose: () => ($('authBox').hidden = true) });
  songs = new Songbook();
  songs.init();

  atlas = new Atlas($('atlasCanvas'), { geoLo: app.geoLo, geoHi: app.geoHi, interactive: true, labels: true, minZoom: 2.2, maxZoom: 12 });
  atlas.setPlaces(state.places);
  atlas.setLandmark(landmark);
  atlas.setActive(false);
  borders = new BordersExplorer({
    atlas,
    panel: $('borders'),
    onToggle: (open) => {
      $('zBorders').setAttribute('aria-pressed', open);
      $('atlasView').classList.toggle('with-borders', open);
      if (!open) {
        syncAtlas();
      }
    },
  });
  buildEiffelSprite()
    .then((sprite) => {
      landmark.sprite = sprite;
      atlas.invalidate();
      stage.plates.forEach((p) => p.atlas.invalidate());
    })
    .catch((err) => console.warn('Eiffel landmark unavailable', err));

  stage = new Stage({
    book: $('book'),
    track: $('track'),
    pager: { bar: $('pgBar'), count: $('pgCount'), label: $('pgLabel'), prev: $('pgPrev'), next: $('pgNext') },
    geoLo: app.geoLo,
    geoHi: app.geoHi,
    landmark,
    onChange: onStageChange,
    onAction,
  });

  timeline = new Timeline({
    root: $('timeline'),
    onSelect: (gi, o) => (o && o.phase ? goPhase(state.events[gi].phi) : goEvent(gi)),
    onPrev: () => stepEvent(-1),
    onNext: () => stepEvent(1),
  });

  bindAtlasInteractions();

  // global navigation
  document.addEventListener('click', (e) => {
    const r = e.target.closest('[data-route]');
    if (!r || r.disabled) return;
    e.preventDefault();
    $('mainNav').classList.remove('open');
    $('bMenu').setAttribute('aria-expanded', 'false');
    if (r.id === 'brand') return route('home');
    if (app.homeOpen && r.dataset.route !== 'home') hideHome({ animate: r.dataset.route === 'journey' });
    route(r.dataset.route);
  });
  $('bMenu').onclick = () => {
    const open = !$('mainNav').classList.contains('open');
    $('mainNav').classList.toggle('open', open);
    $('bMenu').setAttribute('aria-expanded', open);
  };
  $('bSearch').onclick = () => search.open();
  addEventListener('popstate', applyUrl);
  addEventListener('hashchange', () => !location.hash.startsWith('#/') && app.view === 'journey' && applyUrl());

  // top bar
  $('bSongs').onclick = () => songs.open();
  $('chChip').onclick = openChapters;
  $('chPrev').onclick = () => goPhase(stage.phi - 1);
  $('chNext').onclick = () => goPhase(stage.phi + 1);

  // present bar
  $('bPresent').onclick = () => {
    if (app.view !== 'journey') route('journey');
    setPresent(true);
  };
  $('prExit').onclick = () => setPresent(false);
  $('prNext').onclick = () => (app.atlasOpen ? stepEvent(1) : stage.next());
  $('prPrev').onclick = () => (app.atlasOpen ? stepEvent(-1) : stage.prev());
  $('prMap').onclick = () => (app.atlasOpen ? closeAtlas() : openAtlas());
  $('prIndex').onclick = openChapters;
  addEventListener('mousemove', () => app.present && showHud());
  addEventListener('touchstart', () => app.present && showHud(), { passive: true });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && app.present) setPresent(false);
  });
  addEventListener('keydown', onKey);

  // start position (deep links: #eventId, #p3, #/people/…, #/about/…)
  const hash = location.hash.slice(1);
  let start = { phi: 0, index: 0 };
  const hev = state.events.find((e) => e.id === hash);
  if (hev) start = { phi: hev.phi, index: { ev: hev.id } };
  else if (/^p\d$/.test(hash) && +hash[1] < PHASES.length) start = { phi: +hash[1], index: 0 };
  stage.load(start.phi, start.index, { instant: true });

  window.__arf = { state, stage, atlas, timeline, sheet, app, rooms, about, search, viewer, route, goEvent, goPhase, openAtlas, closeAtlas, setPresent };
  window.__ready = true;

  go.disabled = false;
  go.textContent = 'Սկսիլ ճանապարհորդութիւնը';
  document.querySelectorAll('#intro [data-route]').forEach((b) => (b.disabled = false));
  go.onclick = () => {
    hideHome({ animate: true });
    route('journey');
  };
  const deep = hash && hash !== '/home';
  if (new URLSearchParams(location.search).has('skip') || deep) {
    hideHome();
    applyUrl();
  } else {
    setNav('home');
    document.body.classList.add('home-open');
  }
}

boot().catch((err) => {
  console.error(err);
  const go = $('go');
  if (go) go.textContent = 'Սխալ՝ ' + err.message;
});
