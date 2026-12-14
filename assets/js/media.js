// media.js — archival figures, portraits (with a typographic fallback, never an invented face)
// and the small, unobtrusive source-reference blocks.

import { state, esc } from './data.js?v=20261214b';

/** Works cited across the museum (sources.json). */
export const work = (id) => (state.sources && state.sources[id]) || null;

/** "Ա. հատոր, էջ 120" style label for one citation */
export function citeLabel(c) {
  const w = work(c.w);
  const parts = [];
  if (w) parts.push(w.short || w.title);
  if (c.pr) parts.push(`տպ. էջ ${c.pr}`);
  if (c.sec) parts.push(c.sec);
  return parts.join(' · ');
}

/** Technical locator (split-PDF file + page inside it) */
export function citeLocator(c) {
  const bits = [];
  const m = /part0*(\d+)/.exec(c.file || '');
  if (m) bits.push(`թուանշային պատճէն, մաս ${m[1]}`);
  if (c.p) bits.push(`մասին էջ ${c.p}`);
  if (c.g) bits.push(`ամբողջական պատճէնին էջ ${c.g}`);
  return bits.join(' · ');
}

export function refsHtml(list, { title = 'Աղբիւրներ' } = {}) {
  if (!list || !list.length) return '';
  return `<details class="refs">
    <summary><span>${esc(title)}</span><em>${list.length}</em></summary>
    <ol>${list
      .map((c) => {
        const w = work(c.w);
        const url = c.url || (w && w.url);
        return `<li><b>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(citeLabel(c))}</a>` : esc(citeLabel(c))}</b>${
          citeLocator(c) ? `<small>${esc(citeLocator(c))}</small>` : ''
        }${c.note ? `<small class="refs-note">${esc(c.note)}</small>` : ''}</li>`;
      })
      .join('')}</ol>
  </details>`;
}

/** Responsive <img> for an archive record. Uses the web derivative; the full file opens in the viewer. */
export function imgTag(r, { sizes = '(max-width: 900px) 100vw, 40vw', cls = '', eager = false } = {}) {
  const ratio = r.w && r.h ? `aspect-ratio:${r.w}/${r.h}` : '';
  const srcset = [r.thumb ? `${r.thumb} 480w` : '', r.src ? `${r.src} ${r.sw || 1400}w` : ''].filter(Boolean).join(', ');
  return `<img class="${cls}" src="${esc(r.src)}" ${srcset ? `srcset="${esc(srcset)}" sizes="${esc(sizes)}"` : ''} alt="${esc(r.alt || r.caption || '')}" ${
    eager ? '' : 'loading="lazy"'
  } decoding="async" style="${ratio}" onerror="this.closest('figure')&&this.closest('figure').classList.add('img-missing')">`;
}

/** An archival figure that opens the viewer. `ctx` = list of ids for prev/next inside the viewer. */
export function figureHtml(r, { ctx = [], cls = '', sizes, caption = true, eager = false } = {}) {
  if (!r) return '';
  return `<figure class="arch-fig ${cls}" data-kind="${esc(r.kind || '')}">
    <button type="button" class="arch-open" data-act="image" data-id="${esc(r.id)}" data-ctx="${esc(ctx.join(','))}" aria-label="Բանալ պատկերը. ${esc(r.title || r.caption || '')}">
      ${imgTag(r, { sizes, eager })}
      <span class="arch-zoom" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg></span>
    </button>
    ${
      caption
        ? `<figcaption><span>${esc(r.caption || r.title || '')}</span><small>${esc(sourceShort(r))}</small></figcaption>`
        : ''
    }
  </figure>`;
}

export function sourceShort(r) {
  const c = r.source || {};
  const w = work(c.w);
  return [w ? w.short : '', c.pr ? `էջ ${c.pr}` : ''].filter(Boolean).join(', ');
}

/** Monogram from a name: first letters of the first two words (Armenian-aware). */
export function monogram(name) {
  const words = String(name || '')
    .replace(/[«»()՝.,]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && /[Ա-ևA-Za-z]/.test(w));
  return (words[0] ? words[0][0] : '') + (words[1] ? words[1][0] : '');
}

/** Portrait for a person: archival photograph when one exists, otherwise a typographic plate. */
export function portraitHtml(dirOrPerson, { size = 'm', ctx, interactive = true } = {}) {
  const id = dirOrPerson.dir ? dirOrPerson.dir.id : dirOrPerson.id;
  const name = dirOrPerson.name;
  const imgs = (state.imgBy.person[id] || []).filter((r) => r.portrait);
  if (imgs.length) {
    const r = imgs[0];
    if (!interactive) return `<span class="portrait portrait-${size}">${imgTag(r, { sizes: '96px', cls: 'portrait-img' })}</span>`;
    return `<figure class="portrait portrait-${size}">
      <button type="button" class="arch-open" data-act="image" data-id="${esc(r.id)}" data-ctx="${esc((ctx || imgs.map((x) => x.id)).join(','))}" aria-label="Բանալ դիմանկարը">
        ${imgTag(r, { sizes: size === 's' ? '96px' : '280px', cls: 'portrait-img' })}
      </button>
    </figure>`;
  }
  const tag = interactive ? 'div' : 'span';
  return `<${tag} class="portrait portrait-${size} portrait-mono" aria-hidden="true"><span>${esc(monogram(name))}</span></${tag}>`;
}
