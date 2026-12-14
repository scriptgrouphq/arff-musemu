// songs.js — the songbook (songs.json + user-added songs in localStorage, LRC-synced lyrics,
// audio player, JSON export). Behaviour is ported 1:1 from the original; only the interface changed.

import { SONG_CATEGORIES } from './legacy-data.js?v=20261214b';
import { esc } from './data.js?v=20261214b';
import { auth, api, onAuth } from './auth.js?v=20261214b';

const STORE = 'arf-songs-v1';
const $ = (id) => document.getElementById(id);
const fmt = (s) => ((s = Math.max(0, s | 0)), Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'));

function parseLrc(text) {
  const out = [];
  String(text || '')
    .split(/\r?\n/)
    .forEach((line) => {
      const stamps = [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
      const s = line.replace(/\[[^\]]*\]/g, '').trim();
      if (stamps.length && s) stamps.forEach((m) => out.push({ t: +m[1] * 60 + parseFloat(m[2]), s }));
    });
  return out.sort((a, b) => a.t - b.t);
}

export class Songbook {
  constructor() {
    this.songs = [];
    this.cat = 'ALL';
    this.q = '';
    this.cur = null;
    this.lrc = [];
    this.root = $('songs');
  }

  async init() {
    await this.load();
    onAuth(() => this.root && this.render());

    $('sx').onclick = () => this.close();
    $('sq').oninput = (e) => {
      this.q = e.target.value;
      $('sdet').classList.remove('on');
      this.render();
    };
    $('sadd').onclick = () => this.openForm();
    $('fx').onclick = () => $('sform').classList.remove('on');
    $('sexp').onclick = () => this.exportJson();
    $('fcat').onchange = (e) => ($('fcat2').style.display = e.target.value === '__n' ? 'block' : 'none');
    $('fsave').onclick = () => this.save();

    const a = $('aud');
    a.ontimeupdate = a.onloadedmetadata = () => this.tick();
    a.onplay = () => ($('pp').innerHTML = '❚❚');
    a.onpause = () => ($('pp').innerHTML = '▶');
    a.onended = () => this.step(1);
    $('pp').onclick = () => (a.paused ? a.play() : a.pause());
    $('pn').onclick = () => this.step(1);
    $('pv').onclick = () => this.step(-1);
    $('prog').oninput = (e) => {
      if (a.duration) a.currentTime = (e.target.value / 1000) * a.duration;
    };
  }

  async load() {
    const get = (u) => fetch(u, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
    const [base, lib] = await Promise.all([get('songs.json'), get('music.json')]);
    this.songs = [...(Array.isArray(base) ? base : []).map((s, i) => ({ id: 's' + i, ...s })), ...(Array.isArray(lib) ? lib : [])];
    this.render();
  }

  open() {
    this.root.hidden = false;
    requestAnimationFrame(() => this.root.classList.add('open'));
    this.render();
    $('sq').focus({ preventScroll: true });
  }

  close() {
    this.root.classList.remove('open');
    $('aud').pause();
    $('pbar').classList.remove('on');
    setTimeout(() => {
      if (!this.root.classList.contains('open')) this.root.hidden = true;
    }, 300);
  }

  get isOpen() {
    return this.root.classList.contains('open');
  }

  filtered() {
    const q = this.q.trim().toLowerCase();
    return this.songs.filter((s) => (this.cat === 'ALL' || s.cat === this.cat) && (!q || [s.title, s.desc, s.lyrics, s.author, s.composer].join(' ').toLowerCase().includes(q)));
  }

  renderCats() {
    const count = {};
    this.songs.forEach((s) => (count[s.cat] = (count[s.cat] || 0) + 1));
    const cats = ['ALL', ...new Set([...SONG_CATEGORIES, ...this.songs.map((s) => s.cat)])];
    $('scats').innerHTML = cats
      .map((c) => `<button class="sc${c === this.cat ? ' on' : ''}" data-c="${esc(c)}"><span>${c === 'ALL' ? 'Բոլորը' : esc(c)}</span><em>${c === 'ALL' ? this.songs.length : count[c] || 0}</em></button>`)
      .join('');
    $('scats').querySelectorAll('.sc').forEach((b) => {
      b.onclick = () => {
        this.cat = b.dataset.c;
        $('sdet').classList.remove('on');
        this.render();
      };
    });
  }

  render() {
    this.renderCats();
    const list = this.filtered();
    $('scount').textContent = list.length + ' երգ';
    if (!this.songs.length) {
      $('sgrid').innerHTML = `<div class="sempty"><i aria-hidden="true">♪</i><b>Երգարանը դեռ դատարկ է</b>${auth.admin ? '<p>Սեղմեցէք «Նոր երգ»՝ առաջին երգը աւելցնելու համար։</p>' : '<p>Երգերը շուտով կ՚աւելնան։</p>'}</div>`;
      return;
    }
    if (!list.length) {
      $('sgrid').innerHTML = '<div class="sempty"><b>Արդիւնք չկայ</b></div>';
      return;
    }
    const groups = {};
    list.forEach((s) => (groups[s.cat] = groups[s.cat] || []).push(s));
    $('sgrid').innerHTML = Object.keys(groups)
      .map(
        (c) => `<h3 class="sh">${esc(c)}</h3><ul class="song-list">${groups[c]
          .map(
            (s) => `<li><button type="button" data-id="${s.id}"><b>${esc(s.title)}</b><span>${esc(s.desc || '')}</span><em>${esc([s.author, s.year].filter(Boolean).join(' · '))}</em></button></li>`
          )
          .join('')}</ul>`
      )
      .join('');
    $('sgrid').querySelectorAll('button[data-id]').forEach((b) => (b.onclick = () => this.play(b.dataset.id)));
  }

  play(id) {
    const s = this.songs.find((x) => x.id === id);
    if (!s) return;
    this.cur = s;
    this.lrc = parseLrc(s.lyrics);
    const a = $('aud');
    a.src = s.audio || '';
    $('sdet').classList.add('on');
    const lines = this.lrc.length
      ? this.lrc.map((l, i) => `<p class="ly" data-i="${i}">${esc(l.s)}</p>`).join('')
      : String(s.lyrics || '')
          .split(/\r?\n/)
          .map((l) => (l.trim() ? `<p class="ly st">${esc(l)}</p>` : '<br>'))
          .join('');
    $('sbody').innerHTML = `
      <button class="link-btn" id="sback" type="button">‹ Վերադառնալ</button>
      <header class="song-head">
        <p class="eyebrow"><b>${esc(s.cat)}</b><span>${esc([s.year].filter(Boolean).join(''))}</span></p>
        <h2>${esc(s.title)}</h2>
        <p class="meta">${esc([s.author && 'Խօսք՝ ' + s.author, s.composer && 'Երաժշտութիւն՝ ' + s.composer].filter(Boolean).join(' · '))}</p>
        ${s.desc ? `<p class="dsc">${esc(s.desc)}</p>` : ''}
        ${s.audio ? `<div class="song-actions"><a class="btn" id="sdl" href="${esc(s.audio)}" download="${esc(s.title.replace(/[^\p{L}\p{N} ._-]/gu, ' ').trim() || 'song')}.mp3">↓ Բեռնել mp3</a>${auth.admin && s.server ? '<button class="btn" id="sdel" type="button">Ջնջել</button>' : ''}</div>` : ''}
      </header>
      <div class="lyr" id="lyr">${lines || '<p class="ly st dim">Բառերը դեռ աւելցուած չեն</p>'}</div>`;
    $('sback').onclick = () => $('sdet').classList.remove('on');
    const del = $('sdel');
    if (del) del.onclick = async () => {
      if (!confirm('Ջնջե՞լ այս երգը։')) return;
      const r = await api('api/music/' + s.id, { method: 'DELETE' });
      if (r.ok) { a.pause(); $('pbar').classList.remove('on'); $('sdet').classList.remove('on'); await this.load(); }
    };
    $('sbody').querySelectorAll('.ly[data-i]').forEach((p) => {
      p.onclick = () => {
        a.currentTime = this.lrc[+p.dataset.i].t;
        a.play();
      };
    });
    $('pt').textContent = s.title;
    $('pa').textContent = s.author || s.cat;
    $('pbar').classList.add('on');
    a.play().catch(() => {});
  }

  tick() {
    const a = $('aud');
    if (!this.cur) return;
    $('pc').textContent = fmt(a.currentTime);
    $('pd').textContent = fmt(a.duration || 0);
    const pct = a.duration ? (a.currentTime / a.duration) * 100 : 0;
    $('prog').value = a.duration ? (a.currentTime / a.duration) * 1000 : 0;
    $('prog').style.setProperty('--p', pct + '%');
    if (this.lrc.length) {
      let k = -1;
      this.lrc.forEach((l, i) => {
        if (a.currentTime >= l.t) k = i;
      });
      const els = $('sbody').querySelectorAll('.ly[data-i]');
      els.forEach((el, i) => {
        el.classList.toggle('on', i === k);
        el.classList.toggle('past', i < k);
      });
      const el = els[k];
      if (el && el !== this._last) {
        this._last = el;
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
  }

  step(d) {
    const list = this.filtered();
    const i = list.findIndex((s) => s === this.cur);
    if (i < 0 || !list.length) return;
    this.play(list[(i + d + list.length) % list.length].id);
  }

  openForm() {
    $('sform').classList.add('on');
    $('fcat').innerHTML = SONG_CATEGORIES.map((c) => `<option>${esc(c)}</option>`).join('') + '<option value="__n">+ Նոր կարգ…</option>';
  }

  async save() {
    if (!auth.admin) return;
    const title = $('ftitle').value.trim();
    const file = $('ffile').files[0];
    const err = $('ferr');
    err.textContent = '';
    if (!title) return $('ftitle').focus();
    if (!file) return (err.textContent = 'Ընտրեցէք mp3 ֆայլ։');
    if (file.size > 40 * 1024 * 1024) return (err.textContent = 'Ֆայլը շատ մեծ է (մինչեւ 40 ՄԲ)։');
    let cat = $('fcat').value;
    if (cat === '__n') cat = $('fcat2').value.trim() || 'Այլ';
    const meta = { title, cat, author: $('fauthor').value, composer: $('fcomp').value, year: $('fyear').value, desc: $('fdesc').value, lyrics: $('flyr').value };
    const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(meta))));
    const btn = $('fsave');
    btn.disabled = true;
    const r = await api('api/music', { method: 'POST', headers: { 'X-Meta': b64, 'Content-Type': 'audio/mpeg' }, body: file });
    btn.disabled = false;
    if (!r.ok) {
      err.textContent = r.status === 401 ? 'Նորէն մուտք գործեցէք։' : r.status === 415 ? 'Ֆայլը mp3 չէ։' : 'Չյաջողեցաւ պահպանել։';
      return;
    }
    ['ftitle', 'fauthor', 'fcomp', 'fyear', 'fdesc', 'flyr', 'ffile'].forEach((id) => ($(id).value = ''));
    $('sform').classList.remove('on');
    this.cat = 'ALL';
    await this.load();
  }

  exportJson() {
    const data = this.songs.map(({ el, user, audioUrl, ...o }) => ({ ...o, audio: o.audioUrl || (o.audio && !o.audio.startsWith('blob:') ? o.audio : '') }));
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'songs.json';
    a.click();
  }
}
