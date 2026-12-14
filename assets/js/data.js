// data.js — loads every original dataset and builds the in-memory model.
// The relationships (phase assignment by year, person uids, event↔person links) follow the
// original application exactly; no record is filtered, shortened or rewritten.

import { PHASES } from './legacy-data.js?v=20261214b';

const getJSON = (url) => fetch(url, { cache: 'no-cache' }).then((r) => {
  if (!r.ok) throw new Error(url + ' → ' + r.status);
  return r.json();
});

const phaseOfYear = (y) => {
  for (let i = PHASES.length - 1; i >= 0; i--) if (y >= PHASES[i].a) return i;
  return 0;
};

export const state = {
  world50: null,
  world110: null,
  content: [], // [{phase, events, people}] — original order
  events: [], // all events, chronological
  byPhase: PHASES.map(() => []),
  people: {}, // uid -> person
  peopleByPhase: PHASES.map(() => []),
  places: [],
  placeById: {},
  eras: [],
  images: {}, // legacy slots: { slotId: [{src, cap}] } — still honoured
  archive: [], // images.json v2: archival records (see docs/research/A/image-register.json)
  archiveById: {},
  imgBy: { event: {}, person: {}, place: {}, phase: {}, about: {} },
  directory: [], // people merged across phases by stable id
  dirById: {},
  sources: {}, // sources.json: cited works
};

/** Normalise images.json: accepts the legacy slot map and/or {version:2, images:[...]} */
function loadImages(json) {
  const slots = {};
  const list = [];
  if (json && typeof json === 'object') {
    if (Array.isArray(json.images)) list.push(...json.images);
    Object.entries(json).forEach(([k, v]) => {
      if (k !== 'images' && Array.isArray(v)) slots[k] = v.filter((x) => x && x.src);
    });
  }
  state.images = slots;
  state.archive = list.filter((r) => r && r.id && r.src);
  state.archive.forEach((r) => {
    state.archiveById[r.id] = r;
    const link = r.links || {};
    ['event', 'person', 'place', 'phase', 'about'].forEach((k) =>
      (link[k] || []).map((id) => (k === 'person' ? canon(id) : id)).forEach((id) => (state.imgBy[k][id] = state.imgBy[k][id] || []).push(r))
    );
  });
  // primary portrait first
  Object.values(state.imgBy.person).forEach((arr) => arr.sort((a, b) => (b.portrait ? 1 : 0) - (a.portrait ? 1 : 0)));
  Object.entries(PERSON_ALIAS).forEach(([a, id]) => state.imgBy.person[id] && (state.imgBy.person[a] = state.imgBy.person[id]));
}

/** Records attached to an entity, in manifest order. */
export const imagesFor = (kind, id) => (state.imgBy[kind] && state.imgBy[kind][id]) || [];

/** One person recorded under several ids in different phases. Ids stay in the data; the directory merges them. */
export const PERSON_ALIAS = { manukian: 'aram', aknuni: 'aknouni', kachaznuni: 'kajaznuni', kajaz: 'kajaznuni', ohanjanyan: 'ohanj', vrats: 'vratsian', aharonyan: 'ahar' };
const canon = (id) => PERSON_ALIAS[id] || id;

function buildDirectory() {
  const byId = {};
  Object.values(state.people).forEach((p) => {
    const cid = canon(p.id);
    let d = byId[cid];
    if (!d) {
      d = byId[cid] = { id: cid, name: p.name, alt: p.alt, kind: p.kind, born: p.born, died: p.died, pob: p.pob, role: p.role, entries: [], ev: [] };
      state.directory.push(d);
    }
    d.entries.push(p);
    p.ev.forEach((e) => d.ev.includes(e) || d.ev.push(e));
    // keep the most specific dates (longest string wins: "1859 Հոկտեմբեր 18" over "1859")
    ['born', 'died', 'pob'].forEach((k) => {
      if ((p[k] || '').length > (d[k] || '').length && !/^(—|անծանօթ)$/.test(p[k])) d[k] = p[k];
    });
    p.dir = d;
  });
  const yearOf = (d) => {
    const m = /(\d{4})/.exec(d.born || '');
    return m ? +m[1] : 9999;
  };
  state.directory.sort((a, b) => yearOf(a) - yearOf(b) || a.name.localeCompare(b.name, 'hy'));
  state.directory.forEach((d) => (state.dirById[d.id] = d));
  Object.entries(PERSON_ALIAS).forEach(([a, id]) => byId[id] && (state.dirById[a] = byId[id]));
}

export async function loadData() {
  const [w50, w110, content] = await Promise.all(['world50.json', 'world110.json', 'content.json'].map(getJSON));
  state.world50 = w50;
  state.world110 = w110;
  state.content = content;
  try {
    const sr = await fetch('sources.json', { cache: 'no-cache' });
    state.sources = sr.ok ? (await sr.json()).works || {} : {};
  } catch {
    state.sources = {};
  }
  try {
    const im = await fetch('images.json', { cache: 'no-cache' });
    loadImages(im.ok ? await im.json() : {});
  } catch (e) {
    console.warn('images.json unavailable', e);
    loadImages({});
  }
  content.forEach((c, d) => {
    (c.events || []).forEach((ev) => {
      ev.phi = phaseOfYear(ev.y);
      ev._d = d;
      state.events.push(ev);
    });
    (c.people || []).forEach((p) => {
      p.uid = 'p' + d + '_' + p.id;
      p.phi = d;
      state.people[p.uid] = p;
      state.peopleByPhase[d].push(p);
    });
  });
  content.forEach((c, d) =>
    (c.events || []).forEach((ev) => {
      ev.people = (ev.people || []).map((id) => 'p' + d + '_' + id).filter((uid) => state.people[uid]);
    })
  );
  Object.values(state.people).forEach((p) => (p.ev = []));
  state.events.forEach((ev) => ev.people.forEach((uid) => state.people[uid].ev.push(ev.id)));
  state.events.sort((a, b) => a.y - b.y);
  state.events.forEach((ev, i) => {
    ev.gi = i;
    state.byPhase[ev.phi].push(ev);
  });
  state.byPhase.forEach((list) => list.forEach((ev, i) => (ev.pi = i)));

  try {
    state.places = await getJSON('places.json');
  } catch {
    state.places = [];
  }
  state.places.forEach((p) => (state.placeById[p.id] = p));
  buildDirectory();
  try {
    state.eras = (await getJSON('eras.json')).sort((a, b) => a.y0 - b.y0);
  } catch {
    state.eras = [];
  }
  return state;
}

export const phaseInfo = (i) => state.content[i].phase;

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Event by id (stable, survives re-sorting) */
export const eventById = (id) => state.events.find((e) => e.id === id) || null;

export const cleanTitle = (t) => String(t || '').replace(/[«»]/g, '');

/** Armenian-style zero-padded numerals for page counters */
export const pad2 = (n) => String(n).padStart(2, '0');

export const phaseRange = (i) => {
  const p = PHASES[i];
  return `${Math.floor(p.a)} — ${Math.min(2026, Math.ceil(p.b) - (i < 6 ? 0 : 1))}`;
};
