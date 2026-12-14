// songs.js — the songbook (songs.json + user-added songs in localStorage, LRC-synced lyrics,
// audio player, JSON export). Behaviour is ported 1:1 from the original; only the interface changed.

import { SONG_CATEGORIES } from './legacy-data.js';
import { esc } from './data.js';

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
    let base = [];
    try {
      base = await fetch('songs.json').then((r) => (r.ok ? r.json() : []));
    } catch {}
    let user = [];
    try {
      user = JSON.parse(localStorage.getItem(STORE) || '[]');
    } catch {}
    this.songs = [...base.map((s, i) => ({ id: 's' + i, ...s })), ...user.map((s, i) => ({ id: 'u' + i, user: 1, ...s }))];
    this.render();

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
      $('sgrid').innerHTML = `<div class="sempty"><i aria-hidden="true">♪</i><b>Երգարանը դեռ դատարկ է</b><p>Սեղմեցէք «Նոր երգ»՝ առաջին երգը աւելցնելու համար։</p></div>`;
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
      </header>
      <div class="lyr" id="lyr">${lines || '<p class="ly st dim">Բառերը դեռ աւելցուած չեն</p>'}</div>`;
    $('sback').onclick = () => $('sdet').classList.remove('on');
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

  persist() {
    try {
      localStorage.setItem(STORE, JSON.stringify(this.songs.filter((s) => s.user).map((s) => ({ ...s, audio: s.audioUrl || '' }))));
    } catch {}
  }

  save() {
    const title = $('ftitle').value.trim();
    if (!title) return $('ftitle').focus();
    let cat = $('fcat').value;
    if (cat === '__n') cat = $('fcat2').value.trim() || 'Այլ';
    const file = $('ffile').files[0];
    const url = $('furl').value.trim();
    this.songs.push({
      id: 'u' + Date.now(),
      user: 1,
      title,
      cat,
      author: $('fauthor').value.trim(),
      composer: $('fcomp').value.trim(),
      year: $('fyear').value.trim(),
      desc: $('fdesc').value.trim(),
      lyrics: $('flyr').value,
      audio: file ? URL.createObjectURL(file) : url,
      audioUrl: url,
    });
    this.persist();
    ['ftitle', 'fauthor', 'fcomp', 'fyear', 'fdesc', 'flyr', 'furl', 'ffile'].forEach((id) => ($(id).value = ''));
    $('sform').classList.remove('on');
    this.cat = 'ALL';
    this.render();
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
