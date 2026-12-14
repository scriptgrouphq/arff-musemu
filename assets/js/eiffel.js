import { COL } from './theme.js?v=20261214b';
// eiffel.js — reads the original eiffel.txt (a base64 glTF-binary model) and renders it once
// into a small blueprint-style sprite used as the Paris landmark on the atlas.

function b64ToBuffer(txt) {
  const bin = atob(txt.trim());
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8.buffer;
}

function parseGlb(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
  let off = 12;
  let json = null;
  let bin = null;
  while (off < buf.byteLength) {
    const len = dv.getUint32(off, true);
    const type = dv.getUint32(off + 4, true);
    const data = buf.slice(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(data));
    else if (type === 0x004e4942) bin = data;
    off += 8 + len;
  }
  return { json, bin };
}

function readAccessor(json, bin, idx) {
  const acc = json.accessors[idx];
  const bv = json.bufferViews[acc.bufferView];
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type];
  const Ctor = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[acc.componentType];
  const start = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = bv.byteStride && bv.byteStride !== comps * Ctor.BYTES_PER_ELEMENT ? bv.byteStride : 0;
  if (!stride) return new Ctor(bin, start, acc.count * comps);
  const out = new Ctor(acc.count * comps);
  const dv = new DataView(bin);
  for (let i = 0; i < acc.count; i++)
    for (let c = 0; c < comps; c++) out[i * comps + c] = dv[acc.componentType === 5126 ? 'getFloat32' : 'getUint32'](start + i * stride + c * Ctor.BYTES_PER_ELEMENT, true);
  return out;
}

export async function buildEiffelSprite(url = 'eiffel.txt') {
  const txt = await fetch(url).then((r) => r.text());
  const { json, bin } = parseGlb(b64ToBuffer(txt));
  const tris = []; // flat [x,y,z] * 3 per triangle
  for (const node of json.nodes) {
    if (node.mesh == null) continue;
    const t = node.translation || [0, 0, 0];
    const sc = node.scale || [1, 1, 1];
    for (const prim of json.meshes[node.mesh].primitives) {
      if (prim.mode != null && prim.mode !== 4) continue;
      const pos = readAccessor(json, bin, prim.attributes.POSITION);
      const idx = prim.indices != null ? readAccessor(json, bin, prim.indices) : null;
      const n = idx ? idx.length : pos.length / 3;
      for (let i = 0; i < n; i++) {
        const v = idx ? idx[i] : i;
        tris.push(pos[v * 3] * sc[0] + t[0], pos[v * 3 + 1] * sc[1] + t[1], pos[v * 3 + 2] * sc[2] + t[2]);
      }
    }
  }
  const P = new Float32Array(tris);
  let mn = [Infinity, Infinity, Infinity];
  let mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) {
    mn[k] = Math.min(mn[k], P[i + k]);
    mx[k] = Math.max(mx[k], P[i + k]);
  }
  const ext = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
  // stand the tower upright (same orientation rule as the original viewer)
  if (ext[2] >= ext[0] && ext[2] >= ext[1]) {
    for (let i = 0; i < P.length; i += 3) {
      const y = P[i + 1], z = P[i + 2];
      P[i + 1] = z;
      P[i + 2] = -y;
    }
  } else if (ext[0] >= ext[1] && ext[0] >= ext[2]) {
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1];
      P[i] = -y;
      P[i + 1] = x;
    }
  }
  mn = [Infinity, Infinity, Infinity];
  mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) {
    mn[k] = Math.min(mn[k], P[i + k]);
    mx[k] = Math.max(mx[k], P[i + k]);
  }
  const H = mx[1] - mn[1];
  const cx = (mn[0] + mx[0]) / 2;
  const cz = (mn[2] + mx[2]) / 2;

  const ang = (28 * Math.PI) / 180;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const proj = (i) => {
    const x = (P[i] - cx) / H;
    const y = (P[i + 1] - mn[1]) / H;
    const z = (P[i + 2] - cz) / H;
    return [x * ca + z * sa, y];
  };
  // bounds in projected space
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < P.length; i += 3) {
    const [px] = proj(i);
    minX = Math.min(minX, px);
    maxX = Math.max(maxX, px);
  }
  const hPx = 280;
  const dpr = 2;
  const wPx = Math.ceil((maxX - minX) * hPx) + 8;
  const c = document.createElement('canvas');
  c.width = wPx * dpr;
  c.height = (hPx + 8) * dpr;
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  g.lineJoin = 'round';
  g.fillStyle = `rgba(${COL.ac2},0.2)`;
  g.strokeStyle = `rgba(${COL.ac2},0.18)`;
  g.lineWidth = 0.4;
  for (let i = 0; i < P.length; i += 9) {
    const a = proj(i), b = proj(i + 3), d = proj(i + 6);
    g.beginPath();
    g.moveTo(4 + (a[0] - minX) * hPx, 4 + (1 - a[1]) * hPx);
    g.lineTo(4 + (b[0] - minX) * hPx, 4 + (1 - b[1]) * hPx);
    g.lineTo(4 + (d[0] - minX) * hPx, 4 + (1 - d[1]) * hPx);
    g.closePath();
    g.fill();
    g.stroke();
  }
  return c;
}
