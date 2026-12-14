// atlas.js — the historical atlas: a restrained, canvas-based Web-Mercator map with
// zoom-dependent detail, collision-managed labels, historical territory overlays,
// the waving ARF flag marker and smooth camera motion.
//
// It consumes the original datasets (world50 / world110 topologies, territory rings,
// label tables, eras and places) — nothing is hard-coded to a subset.

import { project0, unproject0, packRing, boundsOf, centroid } from './geo.js';
import { drawWavingFlag, reduceMotion } from './flag.js';
import { COL } from './theme.js';
import { TERRITORIES, COUNTRY_LABELS, CITY_LABELS, REGION_LABELS, HIDDEN_CITY_LABELS } from './legacy-data.js';

// palette lives in theme.js (single fixed identity)


const FONT = 'AMU, system-ui, sans-serif';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

let hatch = null, hatchV = -1;
function hatchPattern(ctx) {
  if (!hatch || hatchV !== COL.v) {
    hatchV = COL.v;
    const c = document.createElement('canvas');
    c.width = c.height = 12;
    const g = c.getContext('2d');
    g.strokeStyle = `rgba(${COL.hist},0.5)`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-3, 15);
    g.lineTo(15, -3);
    g.moveTo(-3, 9);
    g.lineTo(9, -3);
    g.moveTo(3, 15);
    g.lineTo(15, 3);
    g.stroke();
    hatch = c;
  }
  return ctx.createPattern(hatch, 'repeat');
}

export class Atlas {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{geoLo:any, geoHi:any, interactive?:boolean, labels?:boolean, minZoom?:number, maxZoom?:number}} opts
   */
  constructor(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.geoLo = opts.geoLo;
    this.geoHi = opts.geoHi;
    this.interactive = !!opts.interactive;
    this.showLabels = opts.labels !== false;
    this.minZoom = opts.minZoom ?? 2.2;
    this.maxZoom = opts.maxZoom ?? 12;
    this.compact = !!opts.compact; // small plate: fewer decorations
    this.W = 300;
    this.H = 200;
    this.dpr = Math.min(devicePixelRatio || 1, 2);

    const [cx, cy] = project0(44, 40);
    this.cam = { x: cx, y: cy, z: 5.4 };
    this.anim = null;
    this.inertia = null;

    // data layers
    this.territories = [];
    this.year = 1890;
    this.era = null; // {list, gap, modern}
    this.events = [];
    this.sel = -1;
    this.places = [];
    this.placeVisible = null; // optional filter (p) => bool — hidden places fade out
    this.placeZoomShift = 0; // lower thresholds in the map view
    this.selPlace = null;
    this.showFlag = false;
    this.flagPos = null; // world0 coords of the (animated) flag foot
    this.flagHop = null;
    this.showModern = false;
    this.landmark = null;
    this.hits = [];
    this.labelState = new Map();
    this.textW = new Map();

    this.active = true;
    this.raf = 0;
    this.dirty = true;
    this.base = document.createElement('canvas');
    this.baseKey = '';
    this.t0 = performance.now();
    this.frame = this.frame.bind(this);

    this.onPickEvent = null;
    this.onPickPlace = null;
    this.onPickLandmark = null;
    this.onHover = null;
    this.onUserMove = null;

    this._buildLabels();
    this._buildTerritories();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement || canvas);
    this.resize();
    if (this.interactive) this._bind();
    document.fonts && document.fonts.ready.then(() => this.invalidate());
  }

  /* ───────────────────────── setup ───────────────────────── */

  _buildTerritories() {
    const armenia = this.geoHi.byId['051'] || this.geoLo.byId['051'];
    this.armenia = armenia;
    this.territories = TERRITORIES.map((t) => {
      let rings;
      let ll;
      if (t.src === 'world') {
        rings = armenia ? armenia.rings : [];
        ll = [45, 40.2];
      } else {
        const closed = t.ring.concat([t.ring[0]]);
        rings = [packRing(closed)];
        ll = centroid(t.ring);
      }
      return { t, rings, a: 0, tgt: 0, ll, label: t.n.split('՝')[0].split(' (')[0] };
    });
  }

  _buildLabels() {
    const L = [];
    Object.keys(COUNTRY_LABELS).forEach((k) => {
      const [name, lon, lat, rank] = COUNTRY_LABELS[k];
      const arm = k === 'Armenia';
      const z = arm ? [4.3, 8.4] : rank === 1 ? [2.2, 5.6] : rank === 2 ? [3.9, 6.8] : [5.0, 7.6];
      L.push({ text: name, lon, lat, kind: 'country', rank, minZ: z[0], maxZ: z[1], pri: arm ? 62 : rank === 1 ? 58 : rank === 2 ? 48 : 36, size: arm ? 14 : rank === 1 ? 13 : 12, arm });
    });
    CITY_LABELS.filter((c) => !HIDDEN_CITY_LABELS.has(c[0]) && c[0] !== 'Փարիզ').forEach((c) => {
      const rank = c[3];
      L.push({ text: c[0], lon: c[1], lat: c[2], kind: 'city', rank, minZ: rank === 1 ? 4.5 : rank === 2 ? 5.9 : 7.0, maxZ: 13, pri: rank === 1 ? 56 : rank === 2 ? 44 : 30, size: 12, dot: true });
    });
    REGION_LABELS.forEach((r) => {
      L.push({ text: r[0], lon: r[1], lat: r[2], kind: 'region', minZ: 5.7, maxZ: 8.4, pri: 40, size: 11, spaced: true });
    });
    this.labels = L.map((l) => {
      const [x, y] = project0(l.lon, l.lat);
      return { ...l, wx: x, wy: y, a: 0 };
    });
  }

  setPlaces(places) {
    this.places = places.map((p) => {
      const [x, y] = project0(p.lon, p.lat);
      return { ...p, wx: x, wy: y, a: 0 };
    });
    // suppress duplicate generic city labels that a place already covers
    const near = (l, p) => Math.abs(l.lon - p.lon) < 0.35 && Math.abs(l.lat - p.lat) < 0.35;
    this.labels.forEach((l) => {
      if (l.kind === 'city') l.covered = this.places.some((p) => near(l, p));
    });
    this.invalidate();
  }

  setLandmark(lm) {
    if (!lm) return (this.landmark = null);
    if (lm.wx == null) {
      const [x, y] = project0(lm.lon, lm.lat);
      lm.wx = x;
      lm.wy = y;
    }
    this.landmark = lm; // shared object: the sprite may arrive after the atlas is created
    this.invalidate();
  }

  setEvents(list, sel = -1) {
    this.events = list.map((e) => {
      const [x, y] = project0(e.lon, e.lat);
      return { e, wx: x, wy: y };
    });
    this.setSelected(sel, false);
  }

  setSelected(i, animate = true) {
    const prev = this.sel;
    this.sel = i;
    const ev = this.events[i];
    if (ev && this.showFlag) {
      if (animate && this.flagPos && prev !== i) {
        this.flagHop = { t0: performance.now(), dur: 1100, from: { ...this.flagPos }, to: { x: ev.wx, y: ev.wy } };
      } else {
        this.flagPos = { x: ev.wx, y: ev.wy };
        this.flagHop = null;
      }
    }
    this.invalidate();
  }

  setFlag(on) {
    this.showFlag = on;
    const ev = this.events[this.sel];
    if (on && ev) this.flagPos = { x: ev.wx, y: ev.wy };
    this.invalidate();
  }

  setYear(y, snap = false) {
    this.year = y;
    this.territories.forEach((t) => {
      t.tgt = y >= t.t.from && y < t.t.to ? 1 : 0;
      if (snap) t.a = t.tgt;
    });
    this.invalidate();
  }

  setEra(era) {
    this.era = era;
    this.invalidate();
  }

  setShowModern(v) {
    this.showModern = v;
    this.invalidate();
  }

  setActive(v) {
    this.active = v;
    if (v) this.invalidate();
  }

  resize() {
    const p = this.canvas.parentElement || this.canvas;
    const r = p.getBoundingClientRect();
    const W = Math.max(40, Math.round(r.width));
    const H = Math.max(40, Math.round(r.height));
    if (W === this.W && H === this.H && this.canvas.width === W * this.dpr) return;
    this.W = W;
    this.H = H;
    this.canvas.width = W * this.dpr;
    this.canvas.height = H * this.dpr;
    this.canvas.style.width = W + 'px';
    this.canvas.style.height = H + 'px';
    this.base.width = W * this.dpr;
    this.base.height = H * this.dpr;
    this.baseKey = '';
    this._clampCam();
    this.invalidate();
  }

  /* ───────────────────────── camera ───────────────────────── */

  get scale() {
    return Math.pow(2, this.cam.z);
  }

  _clampCam() {
    const c = this.cam;
    c.z = clamp(c.z, this.minZoom, this.maxZoom);
    const s = this.scale;
    const hh = this.H / 2 / s;
    c.y = 256 <= 2 * hh ? 128 : clamp(c.y, hh, 256 - hh);
    c.x = ((c.x % 256) + 256) % 256;
  }

  /** world px -> screen px (for a given wrap offset in world units) */
  toScreen(wx, wy, off = 0) {
    const s = this.scale;
    return [(wx + off - this.cam.x) * s + this.W / 2, (wy - this.cam.y) * s + this.H / 2];
  }

  lonLatToScreen(lon, lat) {
    const [x, y] = project0(lon, lat);
    let dx = x - this.cam.x;
    if (dx > 128) dx -= 256;
    if (dx < -128) dx += 256;
    const s = this.scale;
    return [dx * s + this.W / 2, (y - this.cam.y) * s + this.H / 2];
  }

  screenToWorld(sx, sy) {
    const s = this.scale;
    return [(sx - this.W / 2) / s + this.cam.x, (sy - this.H / 2) / s + this.cam.y];
  }

  setView({ lon, lat, zoom }) {
    const [x, y] = project0(lon, lat);
    this.anim = null;
    this.cam = { x, y, z: zoom };
    this._clampCam();
    this.invalidate();
  }

  flyTo({ lon, lat, zoom }, { duration = 1500, instant = false } = {}) {
    const [tx, ty] = project0(lon, lat);
    zoom = clamp(zoom, this.minZoom, this.maxZoom);
    if (instant || reduceMotion()) return this.setView({ lon, lat, zoom });
    const c = this.cam;
    let dx = tx - c.x;
    if (dx > 128) dx -= 256;
    if (dx < -128) dx += 256;
    const dy = ty - c.y;
    const zlow = Math.min(c.z, zoom);
    const panPx = Math.hypot(dx, dy) * Math.pow(2, zlow);
    const diag = Math.hypot(this.W, this.H);
    let dip = 0;
    if (panPx > diag * 0.55) dip = Math.min(2.2, 0.55 * Math.log2(panPx / (diag * 0.55)) + 0.45);
    dip = Math.min(dip, Math.max(0, Math.min(c.z, zoom) - this.minZoom));
    const dur = clamp(duration * (0.8 + Math.min(0.9, Math.abs(zoom - c.z) * 0.08 + panPx / diag * 0.35)), 700, 3200);
    this.anim = { type: 'fly', t0: performance.now(), dur, x0: c.x, y0: c.y, z0: c.z, dx, dy, z1: zoom, dip };
    this.inertia = null;
    this.invalidate();
  }

  /** Fit a set of [lon,lat] points (or a bbox) into the view with padding (css px). */
  fit(points, { pad = 60, maxZoom = 9, minZoom, padL, padR, padT, padB, ...flyOpts } = {}) {
    const b = Array.isArray(points) ? boundsOf(points) : points;
    const [x0, y0] = project0(b.w, b.n);
    const [x1, y1] = project0(b.e, b.s);
    const pl = padL ?? pad, pr = padR ?? pad, pt = padT ?? pad, pb = padB ?? pad;
    const availW = Math.max(60, this.W - pl - pr);
    const availH = Math.max(60, this.H - pt - pb);
    const w0 = Math.max(1e-4, x1 - x0);
    const h0 = Math.max(1e-4, y1 - y0);
    let z = Math.log2(Math.min(availW / w0, availH / h0));
    z = clamp(z, minZoom ?? this.minZoom, maxZoom);
    // shift center so that padding asymmetry is respected
    const s = Math.pow(2, z);
    const cxw = (x0 + x1) / 2 - (pl - pr) / 2 / s;
    const cyw = (y0 + y1) / 2 - (pt - pb) / 2 / s;
    const [lon, lat] = unproject0(cxw, cyw);
    this.flyTo({ lon, lat, zoom: z }, flyOpts);
    return { lon, lat, zoom: z };
  }

  zoomAt(sx, sy, z1, duration = 260) {
    const cur = this.anim && this.anim.type === 'zoom' ? this.anim.z1 : this.cam.z;
    z1 = clamp(z1, this.minZoom, this.maxZoom);
    if (z1 === cur && this.anim) return;
    const [wx, wy] = this.screenToWorld(sx, sy);
    if (reduceMotion()) duration = 1;
    this.anim = { type: 'zoom', t0: performance.now(), dur: duration, z0: this.cam.z, z1, wx, wy, sx, sy };
    this.inertia = null;
    this.invalidate();
  }

  zoomBy(dz, duration = 380) {
    const base = this.anim && this.anim.type === 'zoom' ? this.anim.z1 : this.cam.z;
    this.zoomAt(this.W / 2, this.H / 2, base + dz, duration);
  }

  _stepAnim(now) {
    const a = this.anim;
    if (!a) return false;
    const t = clamp((now - a.t0) / a.dur, 0, 1);
    if (a.type === 'fly') {
      const e = easeInOut(t);
      this.cam.x = a.x0 + a.dx * e;
      this.cam.y = a.y0 + a.dy * e;
      this.cam.z = a.z0 + (a.z1 - a.z0) * e - a.dip * Math.sin(Math.PI * t);
    } else if (a.type === 'zoom') {
      const e = easeOut(t);
      this.cam.z = a.z0 + (a.z1 - a.z0) * e;
      const s = Math.pow(2, this.cam.z);
      this.cam.x = a.wx - (a.sx - this.W / 2) / s;
      this.cam.y = a.wy - (a.sy - this.H / 2) / s;
    }
    this._clampCam();
    if (t >= 1) this.anim = null;
    return true;
  }

  /* ───────────────────────── rendering ───────────────────────── */

  invalidate() {
    this.dirty = true;
    if (!this.raf && this.active) this.raf = requestAnimationFrame(this.frame);
  }

  frame(now) {
    this.raf = 0;
    if (!this.active) return;
    let moving = this._stepAnim(now);
    if (this.inertia) {
      const i = this.inertia;
      const s = this.scale;
      this.cam.x -= i.vx / s;
      this.cam.y -= i.vy / s;
      i.vx *= 0.92;
      i.vy *= 0.92;
      this._clampCam();
      if (Math.hypot(i.vx, i.vy) < 0.15) this.inertia = null;
      moving = true;
    }
    if (this.flagHop) {
      const h = this.flagHop;
      const t = clamp((now - h.t0) / h.dur, 0, 1);
      const e = easeInOut(t);
      this.flagPos = { x: h.from.x + (h.to.x - h.from.x) * e, y: h.from.y + (h.to.y - h.from.y) * e };
      if (t >= 1) this.flagHop = null;
      moving = true;
    }
    let fading = false;
    this.territories.forEach((t) => {
      const d = t.tgt - t.a;
      if (Math.abs(d) > 0.004) {
        t.a += d * 0.12;
        fading = true;
      } else t.a = t.tgt;
    });
    this.draw(now);
    const flagLive = this.showFlag && this.flagPos && !reduceMotion() && this._flagVisible;
    if (moving || fading || this.labelsAnimating || flagLive || this.pulseLive) this.raf = requestAnimationFrame(this.frame);
    else this.dirty = false;
  }

  _ringPath(ctx, rings, off, s, cx, cy, hw, hh, close) {
    const W = this.W,
      H = this.H;
    for (let r = 0; r < rings.length; r++) {
      const g = rings[r];
      const sx0 = (g.x0 + off - cx) * s + hw;
      const sx1 = (g.x1 + off - cx) * s + hw;
      const sy0 = (g.y0 - cy) * s + hh;
      const sy1 = (g.y1 - cy) * s + hh;
      if (sx1 < -4 || sx0 > W + 4 || sy1 < -4 || sy0 > H + 4) continue;
      const a = g.a;
      let lx = 0,
        ly = 0;
      for (let i = 0; i < g.n; i++) {
        const x = (a[i * 2] + off - cx) * s + hw;
        const y = (a[i * 2 + 1] - cy) * s + hh;
        if (i === 0) {
          ctx.moveTo(x, y);
          lx = x;
          ly = y;
        } else if (Math.abs(x - lx) + Math.abs(y - ly) >= 0.8 || i === g.n - 1) {
          ctx.lineTo(x, y);
          lx = x;
          ly = y;
        }
      }
      if (close) ctx.closePath();
    }
  }

  _offsets() {
    const s = this.scale;
    const half = this.W / 2 / s;
    const offs = [];
    for (const k of [-1, 0, 1]) {
      const o = k * 256;
      if (this.cam.x + half + 0 > o + 0 - 0 && this.cam.x - half < o + 256 + 0) offs.push(o);
    }
    return offs.length ? offs : [0];
  }

  _drawBase() {
    const key = [this.cam.x.toFixed(4), this.cam.y.toFixed(4), this.cam.z.toFixed(4), this.W, this.H, this.cam.z >= 4.4 ? 'hi' : 'lo', COL.v].join('|');
    if (key === this.baseKey) return;
    this.baseKey = key;
    const ctx = this.base.getContext('2d');
    const dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { W, H } = this;
    ctx.fillStyle = COL.sea;
    ctx.fillRect(0, 0, W, H);
    const s = this.scale;
    const cx = this.cam.x,
      cy = this.cam.y,
      hw = W / 2,
      hh = H / 2;
    const set = this.cam.z >= 4.4 ? this.geoHi : this.geoLo;
    const offs = this._offsets();

    // graticule
    const step = this.cam.z < 4 ? 15 : this.cam.z < 6.2 ? 5 : 1;
    ctx.strokeStyle = COL.grat;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const [wl, nl] = unproject0(cx - hw / s, cy - hh / s);
    const [el, sl] = unproject0(cx + hw / s, cy + hh / s);
    for (let lon = Math.floor(wl / step) * step; lon <= Math.ceil(el / step) * step; lon += step) {
      const [x] = this.lonLatToScreenRaw(lon, 0);
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, H);
    }
    for (let lat = Math.floor(Math.min(sl, nl) / step) * step; lat <= Math.ceil(Math.max(sl, nl) / step) * step; lat += step) {
      if (Math.abs(lat) > 84) continue;
      const [, y] = this.lonLatToScreenRaw(0, lat);
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(W, Math.round(y) + 0.5);
    }
    ctx.stroke();

    // land
    ctx.fillStyle = COL.land;
    ctx.beginPath();
    for (const o of offs) set.land.forEach((f) => this._ringPath(ctx, f.rings, o, s, cx, cy, hw, hh, true));
    ctx.fill('evenodd');

    // present-day Armenia: a quiet blue wash
    const arm = set.byId['051'];
    if (arm && this.cam.z > 3.4) {
      ctx.beginPath();
      for (const o of offs) this._ringPath(ctx, arm.rings, o, s, cx, cy, hw, hh, true);
      ctx.fillStyle = COL.arm;
      ctx.fill('evenodd');
    }

    // borders & coast
    const lw = clamp(0.5 + (this.cam.z - 3) * 0.1, 0.5, 1.2);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // coast: quiet steel line
    ctx.strokeStyle = COL.coast;
    ctx.lineWidth = lw * 1.05;
    ctx.beginPath();
    for (const o of offs) this._ringPath(ctx, set.coast, o, s, cx, cy, hw, hh, false);
    ctx.stroke();
    // other countries: thin, light Electric Blue
    ctx.lineWidth = clamp(0.8 + (this.cam.z - 3) * 0.08, 0.8, 1.3);
    ctx.strokeStyle = COL.border;
    ctx.beginPath();
    for (const o of offs) this._ringPath(ctx, set.borders, o, s, cx, cy, hw, hh, false);
    ctx.stroke();
    // present-day Armenia: bold Scarlet Red (same weight as before)
    if (arm) {
      const bw = clamp(1.7 + (this.cam.z - 3) * 0.3, 1.7, 3.4);
      ctx.beginPath();
      for (const o of offs) this._ringPath(ctx, arm.rings, o, s, cx, cy, hw, hh, true);
      ctx.strokeStyle = COL.armBorder;
      ctx.lineWidth = bw;
      ctx.stroke();
    }
  }

  lonLatToScreenRaw(lon, lat) {
    const [x, y] = project0(lon, lat);
    const s = this.scale;
    return [(x - this.cam.x) * s + this.W / 2, (y - this.cam.y) * s + this.H / 2];
  }

  _measure(ctx, text, font, spacing = 0) {
    const k = font + '|' + spacing + '|' + text;
    let w = this.textW.get(k);
    if (w == null) {
      ctx.font = font;
      w = ctx.measureText(text).width + (spacing ? spacing * text.length : 0);
      this.textW.set(k, w);
    }
    return w;
  }

  _text(ctx, text, x, y, { size = 12, weight = 600, color = COL.tx2, align = 'left', alpha = 1, spacing = 0, halo = true } = {}) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = spacing ? spacing + 'px' : '0px';
    if (halo) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = COL.halo;
      ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  draw(now) {
    const ctx = this.ctx;
    const dpr = this.dpr;
    const { W, H } = this;
    this._drawBase();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const s = this.scale;
    const z = this.cam.z;
    const cx = this.cam.x,
      cy = this.cam.y,
      hw = W / 2,
      hh = H / 2;
    const offs = this._offsets();
    this.hits = [];
    const placed = []; // collision rects for labels
    const rect = (x, y, w, h) => ({ x0: x, y0: y, x1: x + w, y1: y + h });
    const hit = (r1, r2) => r1.x0 < r2.x1 && r1.x1 > r2.x0 && r1.y0 < r2.y1 && r1.y1 > r2.y0;

    /* territories (timeline year) or era polygons (borders explorer) */
    const eraMode = !!this.era;
    if (!eraMode) this._eraLabels = null;
    const chips = [];
    if (!eraMode) {
      this.territories.forEach((t) => {
        if (t.a < 0.01) return;
        const k = t.t.kind;
        ctx.save();
        ctx.lineJoin = 'round';
        for (const o of offs) {
          ctx.beginPath();
          this._ringPath(ctx, t.rings, o, s, cx, cy, hw, hh, true);
          if (k === 'solid') {
            ctx.fillStyle = `rgba(${COL.hist},${0.14 * t.a})`;
            ctx.fill('evenodd');
            ctx.strokeStyle = `rgba(${COL.hist},${0.95 * t.a})`;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          } else if (k === 'ghost') {
            ctx.globalAlpha = 0.5 * t.a;
            ctx.fillStyle = hatchPattern(ctx);
            ctx.fill('evenodd');
            ctx.globalAlpha = 1;
            ctx.strokeStyle = `rgba(${COL.hist},${0.6 * t.a})`;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          } else {
            ctx.setLineDash([5, 4]);
            ctx.strokeStyle = `rgba(${COL.hist},${0.9 * t.a})`;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
        ctx.restore();
        if (!this.compact && t.a > 0.5 && z >= 4.4 && z <= 9.2) {
          const [sx, sy] = this.lonLatToScreen(t.ll[0], t.ll[1]);
          chips.push({ text: t.label, x: sx, y: sy, pri: 100 });
        }
      });
    } else {
      this._drawEra(ctx, offs, s, cx, cy, hw, hh, chips);
    }

    /* present-day Armenia dashed outline (toggle) */
    if (this.showModern && this.armenia) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = `rgba(${COL.txr},0.55)`;
      ctx.lineWidth = 1;
      for (const o of offs) {
        ctx.beginPath();
        this._ringPath(ctx, this.armenia.rings, o, s, cx, cy, hw, hh, true);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* route through the phase's events */
    const evs = eraMode ? [] : this.events;
    if (evs.length > 1 && !this.compact) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < evs.length - 1; i++) {
        const A = this.toScreen(evs[i].wx, evs[i].wy, this._nearOff(evs[i].wx));
        const B = this.toScreen(evs[i + 1].wx, evs[i + 1].wy, this._nearOff(evs[i + 1].wx));
        const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
        if (len < 2) continue;
        const active = i === this.sel;
        const mx = (A[0] + B[0]) / 2 - ((B[1] - A[1]) * 0.12);
        const my = (A[1] + B[1]) / 2 + ((B[0] - A[0]) * 0.12);
        ctx.beginPath();
        ctx.moveTo(A[0], A[1]);
        ctx.quadraticCurveTo(mx, my, B[0], B[1]);
        ctx.setLineDash(active ? [6, 5] : [2, 6]);
        ctx.lineDashOffset = active ? -((now || 0) / 90) % 11 : 0;
        ctx.strokeStyle = active ? `rgba(${COL.ac2},0.9)` : `rgba(${COL.ac2},0.28)`;
        ctx.lineWidth = active ? 1.6 : 1;
        ctx.stroke();
      }
      ctx.restore();
      this.pulseLive = this.sel >= 0 && this.sel < evs.length - 1 && !reduceMotion();
    } else this.pulseLive = false;

    /* places */
    this.labelsAnimating = false;
    if (!eraMode) {
      this.places.forEach((p) => {
        const vis = z >= (p.kind === 'site' ? 6.1 : 5.4) - this.placeZoomShift && (!this.placeVisible || this.placeVisible(p)) ? 1 : 0;
        p.a += (vis - p.a) * 0.22;
        if (Math.abs(vis - p.a) > 0.02) this.labelsAnimating = true;
        if (p.a < 0.04) return;
        const [sx, sy] = this.toScreen(p.wx, p.wy, this._nearOff(p.wx));
        if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) return;
        ctx.save();
        ctx.globalAlpha = p.a;
        const isSel = this.selPlace === p.id;
        if (p.kind === 'site') {
          ctx.translate(sx, sy);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = COL.sea;
          ctx.strokeStyle = COL.blue2;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.rect(-3, -3, 6, 6);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, isSel ? 4.6 : 3.2, 0, Math.PI * 2);
          ctx.fillStyle = COL.blue;
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = COL.sea;
          ctx.stroke();
        }
        ctx.restore();
        if (this.interactive) this.hits.push({ x: sx, y: sy, r: 9, kind: 'place', ref: p, pri: 1 });
        placed.push(rect(sx - 4, sy - 4, 8, 8));
      });
    }

    /* event markers */
    if (evs.length && !this.hideEvents) {
      evs.forEach((ev, i) => {
        const [sx, sy] = this.toScreen(ev.wx, ev.wy, this._nearOff(ev.wx));
        if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) return;
        const isSel = i === this.sel;
        if (isSel) return; // drawn last
        const numbered = z >= 5.2 && !this.compact;
        ctx.save();
        if (numbered) {
          const r = 8.5;
          const rc = rect(sx - r, sy - r, r * 2, r * 2);
          if (placed.some((p) => hit(p, rc)) && !(i === 0)) {
            ctx.beginPath();
            ctx.arc(sx, sy, 2.6, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${COL.ac2},0.7)`;
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
            ctx.fillStyle = COL.halo;
            ctx.fill();
            ctx.lineWidth = 1.1;
            ctx.strokeStyle = `rgba(${COL.ac2},0.75)`;
            ctx.stroke();
            ctx.fillStyle = COL.tx2;
            ctx.font = `700 9.5px ${FONT}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(i + 1), sx, sy + 0.5);
            placed.push(rc);
          }
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, this.compact ? 2.6 : 3.4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${COL.ac2},0.85)`;
          ctx.fill();
        }
        ctx.restore();
        if (this.interactive) this.hits.push({ x: sx, y: sy, r: 11, kind: 'event', ref: i, pri: 3 });
      });
    }

    /* landmark (Eiffel) */
    this._flagVisible = false;
    if (this.landmark && this.landmark.sprite && z >= 5.4 && !eraMode) {
      const lm = this.landmark;
      const [sx, sy] = this.toScreen(lm.wx, lm.wy, this._nearOff(lm.wx));
      if (sx > -60 && sx < W + 60 && sy > -80 && sy < H + 60) {
        const mpp = (156543.03392 * Math.cos((lm.lat * Math.PI) / 180)) / Math.pow(2, z);
        const h = clamp(330 / mpp, 28, 74);
        const w = h * (lm.sprite.width / lm.sprite.height);
        ctx.save();
        ctx.globalAlpha = clamp((z - 5.4) * 1.6, 0, 0.95);
        ctx.drawImage(lm.sprite, sx - w / 2, sy - h + 4, w, h);
        ctx.restore();
        if (this.interactive) this.hits.push({ x: sx, y: sy - h / 2, r: Math.max(14, h / 2), kind: 'landmark', ref: lm, pri: 2 });
        placed.push(rect(sx - w / 2, sy - h, w, h + 6));
      }
    }

    /* labels with collision & fade */
    if (this.showLabels) {
      const cand = [];
      this.labels.forEach((l) => {
        if (l.covered) return;
        const inZ = z >= l.minZ && z <= l.maxZ;
        l._in = inZ;
        const [sx, sy] = this.toScreen(l.wx, l.wy, this._nearOff(l.wx));
        l.sx = sx;
        l.sy = sy;
        if (inZ && sx > -80 && sx < W + 80 && sy > -30 && sy < H + 30) cand.push(l);
        else l._target = 0;
      });
      if (!eraMode) {
        this.places.forEach((p) => {
          if (p.a < 0.5) {
            p._lt = 0;
            return;
          }
          const minZ = (p.kind === 'site' ? 6.9 : 6.1) - this.placeZoomShift;
          if (z < minZ || p.a < 0.5) {
            p._lt = 0;
            return;
          }
          const [sx, sy] = this.toScreen(p.wx, p.wy, this._nearOff(p.wx));
          if (sx < -80 || sx > W + 80 || sy < -30 || sy > H + 30) {
            p._lt = 0;
            return;
          }
          const short = p.name.split(' (')[0];
          cand.push({ text: short, sx, sy, pri: p.kind === 'site' ? 46 : 52, size: 12, kind: 'place', place: p, dx: 9, key: 'p:' + p.id });
        });
      }
      chips.forEach((c) => cand.push({ text: c.text, sx: c.x, sy: c.y, pri: c.pri, size: 11, kind: 'chip', key: 'c:' + c.text }));
      if (this._eraLabels) this._eraLabels.forEach((c) => cand.push(c));
      cand.sort((a, b) => b.pri - a.pri);
      const keep = new Set();
      for (const l of cand) {
        const font = `${l.kind === 'region' ? 700 : 600} ${l.size}px ${FONT}`;
        const sp = l.spaced ? 3 : l.kind === 'country' ? 1.2 : 0;
        const w = this._measure(ctx, l.text, font, sp);
        const dx = l.dx ?? (l.dot ? 6 : 0);
        const align = l.kind === 'city' || l.kind === 'place' || l.kind === 'eracity' ? 'left' : 'center';
        const x0 = align === 'left' ? l.sx + dx : l.sx - w / 2;
        const rc = rect(x0 - 3, l.sy - l.size * 0.75, w + 6, l.size * 1.5);
        const ok = !placed.some((p) => hit(p, rc)) && rc.x1 > 0 && rc.x0 < W && rc.y1 > 0 && rc.y0 < H;
        const key = l.key || l.text + l.kind;
        if (!ok) continue;
        placed.push(rc);
        keep.add(key);
        let st = this.labelState.get(key);
        if (!st) this.labelState.set(key, (st = { a: 0 }));
        st.a += (1 - st.a) * 0.2;
        if (st.a < 0.985) this.labelsAnimating = true;
        const color =
          l.kind === 'chip' ? COL.blue2 : l.kind === 'region' ? `rgba(${COL.ac2},0.75)` : l.kind === 'country' ? (l.arm ? COL.tx2 : COL.tx3) : l.kind === 'eracapital' ? COL.tx : COL.tx2;
        if (l.dot && l.kind === 'city') {
          ctx.save();
          ctx.globalAlpha = st.a * 0.8;
          ctx.beginPath();
          ctx.arc(l.sx, l.sy, 1.9, 0, Math.PI * 2);
          ctx.fillStyle = COL.tx2;
          ctx.fill();
          ctx.restore();
        }
        this._text(ctx, l.text, align === 'left' ? l.sx + dx : l.sx, l.sy, {
          size: l.size,
          weight: l.kind === 'chip' ? 700 : l.kind === 'region' ? 700 : 600,
          color,
          align,
          alpha: st.a * (l.kind === 'country' && !l.arm ? 0.85 : 1),
          spacing: sp,
        });
      }
      // fade-out bookkeeping
      this.labelState.forEach((st, key) => {
        if (!keep.has(key)) {
          st.a *= 0.8;
          if (st.a > 0.02) this.labelsAnimating = true;
          else this.labelState.delete(key);
        }
      });
    }

    /* selected event + flag, on top of everything */
    if (!eraMode && this.sel >= 0 && this.events[this.sel]) {
      const ev = this.events[this.sel];
      const [sx, sy] = this.toScreen(ev.wx, ev.wy, this._nearOff(ev.wx));
      const t = (now || performance.now()) / 1000;
      if (!this.showFlag || !this.flagPos) {
        // no flag (e.g. on a small plate): a quiet focus ring
        ctx.save();
        const pr = 7 + (reduceMotion() ? 0 : (Math.sin(t * 2.2) * 0.5 + 0.5) * 6);
        ctx.beginPath();
        ctx.arc(sx, sy, pr, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${COL.ac2},0.35)`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx, sy, 4.6, 0, Math.PI * 2);
        ctx.fillStyle = COL.blue;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = COL.sea;
        ctx.stroke();
        ctx.restore();
        this.pulseLive = this.pulseLive || !reduceMotion();
      }
      if (this.interactive) this.hits.push({ x: sx, y: sy, r: 12, kind: 'event', ref: this.sel, pri: 4 });
    }
    if (this.showFlag && this.flagPos && !eraMode) {
      const fp = this.flagPos;
      const [fx, fy0] = this.toScreen(fp.x, fp.y, this._nearOff(fp.x));
      let hop = 0;
      if (this.flagHop) {
        const tt = clamp((now - this.flagHop.t0) / this.flagHop.dur, 0, 1);
        hop = Math.sin(Math.PI * tt) * 46;
      }
      const fy = fy0 - hop;
      if (fx > -80 && fx < W + 80 && fy > -140 && fy < H + 60) {
        this._flagVisible = true;
        const k = clamp(0.78 + (z - 5) * 0.07, 0.78, 1.15) * (this.compact ? 0.8 : 1);
        const fw = 46 * k;
        const fh = 30 * k;
        const t = (now || performance.now()) / 1000;
        // ground ring
        ctx.save();
        const pr = 7 + (reduceMotion() ? 0 : (Math.sin(t * 2.2) * 0.5 + 0.5) * 7);
        ctx.beginPath();
        ctx.ellipse(fx, fy0, pr, pr * 0.55, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${COL.ac2},0.45)`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(fx, fy0, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = COL.blue;
        ctx.fill();
        ctx.restore();
        // flag on a pole, planted on the place
        const poleH = 60 * k;
        ctx.strokeStyle = COL.tx2;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx, fy - poleH);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(fx, fy - poleH - 1.5, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = COL.tx;
        ctx.fill();
        drawWavingFlag(ctx, fx + 1.5, fy - poleH + 2, fw, fh, t, { amp: 0.07, shadow: false });
        this.pulseLive = true;
      }
    }
  }

  _nearOff(wx) {
    // pick the wrap copy of wx closest to the camera
    let d = wx - this.cam.x;
    if (d > 128) return -256;
    if (d < -128) return 256;
    return 0;
  }

  /* ───────────── borders explorer (eras.json) ───────────── */

  _drawEra(ctx, offs, s, cx, cy, hw, hh, chips) {
    const { list, gap, modernRings } = this.era;
    this._eraLabels = [];
    const toRing = (e) => {
      if (!e._packed) e._packed = (e.polygons || []).map((p) => packRing(p.concat([p[0]])));
      return e._packed;
    };
    ctx.save();
    ctx.lineJoin = 'round';
    list.forEach((e) => {
      const modern = e.use === 'modern' || !(e.polygons || []).length;
      const rings = modern ? modernRings : toRing(e);
      for (const o of offs) {
        ctx.beginPath();
        this._ringPath(ctx, rings, o, s, cx, cy, hw, hh, true);
        const cc = modern ? COL.ac : COL.hist;
        ctx.fillStyle = gap ? `rgba(${cc},0.05)` : `rgba(${cc},0.15)`;
        ctx.fill('evenodd');
        ctx.strokeStyle = modern ? (gap ? 'rgba(195,38,56,0.7)' : COL.armBorder) : gap ? `rgba(${COL.hist},0.6)` : `rgba(${COL.hist},0.95)`;
        ctx.lineWidth = modern ? 2.6 : 1.5;
        ctx.setLineDash(gap ? [6, 5] : []);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      (e.extra_polygons || []).forEach((xp) => {
        if (!xp._packed) xp._packed = packRing(xp.ring.concat([xp.ring[0]]));
        for (const o of offs) {
          ctx.beginPath();
          this._ringPath(ctx, [xp._packed], o, s, cx, cy, hw, hh, true);
          ctx.fillStyle = `rgba(${COL.txr},0.06)`;
          ctx.fill();
          ctx.setLineDash([3, 4]);
          ctx.strokeStyle = `rgba(${COL.txr},0.5)`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        const c = centroid(xp.ring);
        const [sx, sy] = this.lonLatToScreen(c[0], c[1]);
        const lab = (xp.label_hy || '').length > 28 ? xp.label_hy.slice(0, 27) + '…' : xp.label_hy || '';
        if (lab) this._eraLabels.push({ text: lab, sx, sy, pri: 70, size: 11, kind: 'chip', key: 'x:' + lab });
      });
      (e.cities || []).forEach((c) => {
        if (e.capital && c.name_hy === e.capital.name_hy) return;
        const [sx, sy] = this.lonLatToScreen(c.lon, c.lat);
        if (sx < -20 || sx > this.W + 20 || sy < -20 || sy > this.H + 20) return;
        ctx.beginPath();
        ctx.arc(sx, sy, 3, 0, Math.PI * 2);
        ctx.fillStyle = COL.blue2;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = COL.sea;
        ctx.stroke();
        const nm = (c.name_hy || '').length > 22 ? c.name_hy.slice(0, 21) + '…' : c.name_hy;
        this._eraLabels.push({ text: nm, sx, sy, pri: 40, size: 11, kind: 'eracity', dx: 7, key: 'e:' + c.name_hy });
      });
      if (e.capital) {
        const [sx, sy] = this.lonLatToScreen(e.capital.lon, e.capital.lat);
        ctx.beginPath();
        ctx.arc(sx, sy, 9, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${COL.ac},0.22)`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = COL.blue;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = COL.tx;
        ctx.stroke();
        this._eraLabels.push({ text: e.capital.name_hy, sx, sy, pri: 90, size: 13, kind: 'eracapital', dx: 12, key: 'k:' + e.capital.name_hy });
      }
    });
    ctx.restore();
  }

  /* ───────────────────────── interaction ───────────────────────── */

  _bind() {
    const c = this.canvas;
    c.style.touchAction = 'none';
    const ptrs = new Map();
    let last = null;
    let moved = 0;
    let pinch0 = null;
    let vel = { vx: 0, vy: 0, t: 0 };

    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      last = { x: e.clientX, y: e.clientY };
      moved = 0;
      this.anim = this.anim && this.anim.type === 'fly' ? null : this.anim;
      this.inertia = null;
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), z: this.cam.z };
      }
      c.classList.add('grabbing');
    });
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect();
      const px = e.clientX - r.left,
        py = e.clientY - r.top;
      if (ptrs.has(e.pointerId)) {
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptrs.size === 2 && pinch0) {
          const [a, b] = [...ptrs.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          const mx = (a.x + b.x) / 2 - r.left,
            my = (a.y + b.y) / 2 - r.top;
          const nz = clamp(pinch0.z + Math.log2(d / pinch0.d), this.minZoom, this.maxZoom);
          const [wx, wy] = this.screenToWorld(mx, my);
          this.cam.z = nz;
          const s = this.scale;
          this.cam.x = wx - (mx - this.W / 2) / s;
          this.cam.y = wy - (my - this.H / 2) / s;
          this._clampCam();
          this.invalidate();
          moved = 99;
        } else if (ptrs.size === 1 && last) {
          const dx = e.clientX - last.x,
            dy = e.clientY - last.y;
          moved += Math.abs(dx) + Math.abs(dy);
          if (moved > 4) {
            const s = this.scale;
            this.cam.x -= dx / s;
            this.cam.y -= dy / s;
            this._clampCam();
            const now = performance.now();
            const dt = Math.max(8, now - vel.t);
            vel = { vx: dx * (16 / dt), vy: dy * (16 / dt), t: now };
            this.invalidate();
            if (this.onUserMove) this.onUserMove();
          }
          last = { x: e.clientX, y: e.clientY };
        }
      } else if (this.onHover) {
        const h = this._hitAt(px, py);
        c.style.cursor = h ? 'pointer' : '';
        this.onHover(h, px, py);
      }
    });
    const up = (e) => {
      const wasDrag = moved > 4;
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch0 = null;
      c.classList.remove('grabbing');
      if (ptrs.size === 0) {
        const r = c.getBoundingClientRect();
        if (!wasDrag && e.type === 'pointerup') {
          const h = this._hitAt(e.clientX - r.left, e.clientY - r.top);
          if (h) {
            if (h.kind === 'event' && this.onPickEvent) this.onPickEvent(h.ref);
            else if (h.kind === 'place' && this.onPickPlace) this.onPickPlace(h.ref);
            else if (h.kind === 'landmark' && this.onPickLandmark) this.onPickLandmark(h.ref);
          }
        } else if (wasDrag && performance.now() - vel.t < 60 && Math.hypot(vel.vx, vel.vy) > 2 && !reduceMotion()) {
          this.inertia = { vx: vel.vx, vy: vel.vy };
          this.invalidate();
        }
      }
      last = ptrs.size === 1 ? { ...[...ptrs.values()][0] } : null;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const r = c.getBoundingClientRect();
        const base = this.anim && this.anim.type === 'zoom' ? this.anim.z1 : this.cam.z;
        const dz = -e.deltaY * (e.ctrlKey ? 0.012 : 0.0017) * (e.deltaMode === 1 ? 16 : 1);
        this.zoomAt(e.clientX - r.left, e.clientY - r.top, base + clamp(dz, -0.9, 0.9), 260);
        if (this.onUserMove) this.onUserMove();
      },
      { passive: false }
    );
    c.addEventListener('dblclick', (e) => {
      const r = c.getBoundingClientRect();
      this.zoomAt(e.clientX - r.left, e.clientY - r.top, this.cam.z + 1, 420);
    });
  }

  _hitAt(px, py) {
    let best = null;
    let bd = 1e9;
    for (const h of this.hits) {
      const d = Math.hypot(h.x - px, h.y - py);
      if (d <= h.r + 3) {
        const score = d - h.pri * 2;
        if (score < bd) {
          bd = score;
          best = h;
        }
      }
    }
    return best;
  }

  destroy() {
    this.active = false;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
  }
}
