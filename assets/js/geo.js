// geo.js — topology decoding + Web-Mercator helpers (no dependencies).
// Consumes the original world50.json / world110.json topologies unchanged.

const MAX_LAT = 85.0511;
export const clampLat = (lat) => Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));

/** lon/lat -> world pixels at zoom 0 (a 256 x 256 world). */
export function project0(lon, lat) {
  const x = ((lon + 180) / 360) * 256;
  const s = Math.sin((clampLat(lat) * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256;
  return [x, y];
}
export function unproject0(x, y) {
  const lon = (x / 256) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / 256;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return [lon, lat];
}

function decodeArcs(topo) {
  const { scale, translate } = topo.transform || { scale: [1, 1], translate: [0, 0] };
  const quantized = !!topo.transform;
  return topo.arcs.map((arc) => {
    let x = 0,
      y = 0;
    return arc.map(([dx, dy]) => {
      if (quantized) {
        x += dx;
        y += dy;
        return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
      }
      return [dx, dy];
    });
  });
}

function ringFromArcs(indices, arcs) {
  const pts = [];
  for (const idx of indices) {
    const a = arcs[idx < 0 ? ~idx : idx];
    const seq = idx < 0 ? a.slice().reverse() : a;
    for (let i = pts.length ? 1 : 0; i < seq.length; i++) pts.push(seq[i]);
  }
  return pts;
}

/** Decode a topology's country collection into features with polygons of lon/lat rings. */
export function decodeCountries(topo, objectName = 'countries') {
  const arcs = decodeArcs(topo);
  const obj = topo.objects[objectName];
  const geoms = obj.type === 'GeometryCollection' ? obj.geometries : [obj];
  const features = geoms.map((g) => {
    let polys = [];
    if (g.type === 'Polygon') polys = [g.arcs.map((r) => ringFromArcs(r, arcs))];
    else if (g.type === 'MultiPolygon') polys = g.arcs.map((p) => p.map((r) => ringFromArcs(r, arcs)));
    return { id: g.id != null ? String(g.id) : null, name: (g.properties && g.properties.name) || '', polygons: polys };
  });

  // shared arcs -> interior borders, single-use arcs -> coastline (same idea as topojson.mesh)
  const use = new Map();
  geoms.forEach((g, gi) => {
    const mark = (r) => r.forEach((i) => {
      const k = i < 0 ? ~i : i;
      if (!use.has(k)) use.set(k, new Set());
      use.get(k).add(gi);
    });
    if (g.type === 'Polygon') g.arcs.forEach(mark);
    else if (g.type === 'MultiPolygon') g.arcs.forEach((p) => p.forEach(mark));
  });
  const borders = [];
  const coast = [];
  use.forEach((set, k) => (set.size > 1 ? borders : coast).push(arcs[k]));
  return { features, borders, coast };
}

/** Pack lon/lat rings into world-0 pixel Float32Arrays with bounding boxes for fast culling. */
export function packRing(ring) {
  const n = ring.length;
  const a = new Float32Array(n * 2);
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const [x, y] = project0(ring[i][0], ring[i][1]);
    a[i * 2] = x;
    a[i * 2 + 1] = y;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { a, n, x0, y0, x1, y1 };
}

export function buildGeoSet(topo) {
  const { features, borders, coast } = decodeCountries(topo);
  const land = [];
  const byId = {};
  for (const f of features) {
    if (f.name === 'Antarctica') continue;
    const rings = [];
    for (const poly of f.polygons) for (const r of poly) if (r.length > 2) rings.push(packRing(r));
    const entry = { id: f.id, name: f.name, rings, polygons: f.polygons };
    land.push(entry);
    if (f.id) byId[f.id] = entry;
  }
  const lines = (arr) => arr.filter((l) => l.length > 1).map(packRing);
  return { land, byId, borders: lines(borders), coast: lines(coast) };
}

/** Bounding box (lon/lat) of a list of [lon,lat] points. */
export function boundsOf(points) {
  let w = Infinity,
    s = Infinity,
    e = -Infinity,
    n = -Infinity;
  for (const [lon, lat] of points) {
    w = Math.min(w, lon);
    e = Math.max(e, lon);
    s = Math.min(s, lat);
    n = Math.max(n, lat);
  }
  return { w, s, e, n };
}

export const centroid = (ring) => [
  ring.reduce((a, p) => a + p[0], 0) / ring.length,
  ring.reduce((a, p) => a + p[1], 0) / ring.length,
];

/** Event "z" field (original camera closeness 4..11) -> Web-Mercator zoom. */
export const zoomFromEventZ = (z) => Math.max(5.2, Math.min(9.4, 4.0 + Math.log2(Math.max(2, z || 6)) * 1.05));
