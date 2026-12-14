// flag.js — the ARF flag (arf-flag.png, untouched) rendered as free-floating waving fabric.
// Free cloth by default (journey openings, entrance); the map marker adds its own pole. The cloth is drawn as thin vertical strips whose top and bottom edges follow two
// travelling waves of different phase, so the strips stretch and compress like real folds;
// each strip is lit from the slope of the surface (crests lighter, troughs darker).

let flagImg = null;
let flagReady = null;

export function loadFlag(src = 'arf-flag.png') {
  if (flagReady) return flagReady;
  flagReady = new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      flagImg = img;
      res(img);
    };
    img.onerror = () => res(null);
    img.src = src;
  });
  return flagReady;
}

export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Surface height of the cloth at horizontal position u∈[0,1], vertical v∈{0 top,1 bottom}, time t (s). */
function wave(u, v, t, still) {
  if (still) return 0;
  const grow = 0.18 + 0.82 * u; // the free (fly) end moves most, the hoist barely
  const ph = v * 0.9; // top and bottom are out of phase → folds
  return (
    grow *
    (Math.sin(u * 6.1 - t * 2.35 + ph) * 0.62 +
      Math.sin(u * 11.3 - t * 3.7 + ph * 1.7 + 0.8) * 0.22 +
      Math.sin(u * 2.7 - t * 1.25 + 2.1 - ph * 0.6) * 0.38)
  );
}

/**
 * Draw the waving flag with its hoist edge at (x, y) (top-left), size w × h, at time t (s).
 * `amp` is the wave height as a fraction of h.
 */
export function drawWavingFlag(ctx, x, y, w, h, time, { amp = 0.06, strips = 0, shadow = true } = {}) {
  if (!flagImg) return;
  const still = reduceMotion();
  const n = strips || Math.max(24, Math.min(90, Math.round(w / 3)));
  const iw = flagImg.naturalWidth;
  const ih = flagImg.naturalHeight;
  const sw = iw / n;
  const A = h * amp;
  const tops = new Float32Array(n + 1);
  const bots = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    tops[i] = wave(u, 0, time, still) * A;
    bots[i] = wave(u, 1, time, still) * A;
  }
  // horizontal foreshortening: steep parts of the cloth look narrower
  const widths = new Float32Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) {
    const slope = ((tops[i + 1] - tops[i] + bots[i + 1] - bots[i]) / 2) / (w / n);
    widths[i] = 1 / Math.sqrt(1 + slope * slope * 0.9);
    total += widths[i];
  }
  const scale = w / total;
  const xs = new Float32Array(n + 1);
  xs[0] = x;
  for (let i = 0; i < n; i++) xs[i + 1] = xs[i] + widths[i] * scale;
  if (shadow) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.filter = 'blur(6px)';
    ctx.beginPath();
    for (let i = 0; i <= n; i++) ctx.lineTo(xs[i] + 4, y + 8 + tops[i]);
    for (let i = n; i >= 0; i--) ctx.lineTo(xs[i] + 4, y + 8 + h + bots[i]);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  let dx = x;
  for (let i = 0; i < n; i++) {
    const dw = widths[i] * scale;
    const top = (tops[i] + tops[i + 1]) / 2;
    const bot = (bots[i] + bots[i + 1]) / 2;
    const dy = y + top;
    const dh = h + bot - top;
    ctx.drawImage(flagImg, i * sw, 0, sw + 0.5, ih, dx, dy, dw + 0.7, dh);
    if (!still) {
      const slope = (tops[i + 1] - tops[i] + bots[i + 1] - bots[i]) / 2 / (w / n);
      const light = Math.max(-1, Math.min(1, -slope * 2.4));
      ctx.fillStyle = light > 0 ? `rgba(255,255,255,${light * 0.16})` : `rgba(20,8,8,${-light * 0.26})`;
      ctx.fillRect(dx, dy, dw + 0.7, dh);
    }
    dx += dw;
  }
}

/** A self-contained canvas element that waves the flag (journey stage openings, the entrance). */
export class FlagCanvas {
  constructor(el, { width = 180, ratio = 2 / 3 } = {}) {
    this.el = el;
    this.w = width;
    this.h = Math.round(width * ratio);
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.pad = Math.round(this.h * 0.16);
    this.cw = this.w + this.pad * 2;
    this.ch = this.h + this.pad * 2 + 8;
    el.width = this.cw * this.dpr;
    el.height = this.ch * this.dpr;
    el.style.width = this.cw + 'px';
    el.style.height = this.ch + 'px';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', 'Հ.Յ.Դ. դրօշակը');
    this.ctx = el.getContext('2d');
    this.raf = 0;
    this.running = false;
    this.visible = true;
    this.t0 = performance.now();
    this.tick = this.tick.bind(this);
    // only animate while on screen
    if ('IntersectionObserver' in window) {
      this.io = new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        if (this.visible && this.wanted) this.start();
      });
      this.io.observe(el);
    }
  }
  async start() {
    this.wanted = true;
    await loadFlag();
    if (this.running) return;
    this.running = true;
    this.raf = requestAnimationFrame(this.tick);
  }
  stop() {
    this.wanted = false;
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
  tick(now) {
    if (!this.running) return;
    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.cw, this.ch);
    drawWavingFlag(ctx, this.pad, this.pad, this.w, this.h, (now - this.t0) / 1000, { amp: 0.075 });
    if (reduceMotion() || !this.visible) {
      this.running = false;
      return;
    }
    this.raf = requestAnimationFrame(this.tick);
  }
}
