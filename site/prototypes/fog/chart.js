// Draws the engraved chart. World units are Mercator radians: X = longitude, Y = north. A view is {x, y, k}: centre and pixels per radian.
export const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const mercY = lat => Math.asinh(Math.tan(lat * RAD));
export const latOf = Y => Math.atan(Math.sinh(Y)) / RAD;
export const TOP = mercY(78), BOT = mercY(-56.5);
export const INK = '#1c2433', WARM = '#b02a17', COLD = '#1c4c78', PAPER = '#f5ecd5';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const DPR = Math.min(2, window.devicePixelRatio || 1);
const canvas = (w, h) => Object.assign(document.createElement('canvas'), {width: Math.ceil(w), height: Math.ceil(h)});
const TINTS = ['#f6ead0', '#f1dfc3', '#ecE4c4', '#f3dcc8', '#e6dfc9'];

/* ---------- geometry at several levels of detail ---------- */
function decimate(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length), stack = [[0, pts.length - 1]];
  keep[0] = keep[pts.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, len = Math.hypot(dx, dy);
    let m = 0, at = 0;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0] - ax, py = pts[i][1] - ay;
      const d = len < 1e-9 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / len;
      if (d > m) { m = d; at = i; }
    }
    if (at && m > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const boxed = pts => {
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return {pts, x0, x1, y0, y1};
};
function buildLevels(data) {
  const {topo} = data, T = topo.transform;
  const arcs = topo.arcs.map(arc => {
    let x = 0, y = 0;
    return arc.map(p => {
      x += p[0]; y += p[1];
      return [(x * T.scale[0] + T.translate[0]) * RAD, mercY(clamp(y * T.scale[1] + T.translate[1], -80, 85))];
    });
  });
  // Five hand-tint colours, so that neighbours differ.
  const tint = new Map();
  for (const c of data.countries) {
    const used = new Set(c.nb.map(id => tint.get(id)));
    tint.set(c.id, [0, 1, 2, 3, 4].map(i => (i + c.i) % 5).find(i => !used.has(i)) ?? 0);
  }
  return [0.0035, 0.0013, 0.0005, 0].map(tol => {
    const t = {type: 'Topology', arcs: tol ? arcs.map(a => decimate(a, tol)) : arcs, objects: topo.objects};
    const rings = TINTS.map(() => []);
    for (const f of topojson.feature(t, t.objects.c).features) {
      const g = f.geometry, into = rings[tint.get(f.id) ?? 0];
      for (const poly of g.type === 'Polygon' ? [g.coordinates] : g.coordinates || []) {
        const b = boxed(poly[0]);
        if (b.y1 < BOT - .1 || poly[0].length < 4) continue;
        into.push({...b, holes: poly.slice(1)});
      }
    }
    const lines = m => m.coordinates.flatMap(l => {        // the cut along the date line is not a coast
      const out = [[]];
      l.forEach((p, i) => {
        const q = l[i - 1];
        if (q && Math.abs(p[0]) > 3.1414 && Math.abs(q[0]) > 3.1414) out.push([]);
        out.at(-1).push(p);
      });
      return out.filter(x => x.length > 1).map(boxed);
    });
    return {rings, coast: lines(topojson.mesh(t, t.objects.c, (a, b) => a === b)), borders: lines(topojson.mesh(t, t.objects.c, (a, b) => a !== b))};
  });
}

/* ---------- engraved textures ---------- */
function hatch(gap, width, color) {
  const n = 8, c = canvas(16 * DPR, n * gap * DPR), g = c.getContext('2d');
  g.scale(DPR, DPR); g.fillStyle = color;
  for (let i = 0; i < n; i++) g.fillRect(0, (i + .5) * gap - width / 2, 16, width);
  return c;
}
const TILE = 384;
/** Weather as an engraver cuts it: long wavering lines that swell in the dark of a cloud and vanish in its light. */
function weather() {
  const c = canvas(TILE * DPR, TILE * DPR), g = c.getContext('2d');
  g.scale(DPR, DPR); g.fillStyle = INK;
  const w = TAU / TILE;
  const swell = (x, y) => {
    const u = x * w, v = y * w, a = u + .9 * Math.sin(v * 2 + 1) + .5 * Math.sin(u + v * 3), b = v + .55 * Math.sin(u * 2 + .4) + .3 * Math.sin(u * 3 - v * 2);
    return Math.sin(a * 2 + 1.3) * Math.sin(b * 3) * .6 + Math.sin(a * 3 - b * 4) * .34 + Math.sin(a + b * 5 + 2) * .26;
  };
  const lift = (x, y) => 5.5 * Math.sin(x * w * 2 + Math.sin(y * w * 2) * 1.6) + 2.4 * Math.sin(x * w * 5 + y * w * 3) + 1.2 * Math.sin(x * w * 9 - y * w * 2);
  const gap = 4;
  for (let j = -3; j < TILE / gap + 3; j++) {
    const up = [], dn = [], y = j * gap;
    for (let x = -4; x <= TILE + 4; x += 3) {
      const h = clamp(.62 + swell(x, y) * 1.25, .1, 2) / 2, Y = y + lift(x, y);
      up.push([x, Y - h]); dn.push([x, Y + h]);
    }
    g.beginPath();
    for (const p of up) g.lineTo(...p);
    for (const p of dn.reverse()) g.lineTo(...p);
    g.fill();
  }
  return c;
}

/* ---------- fog geometry ---------- */
const PAD = .12, HI = TOP + PAD, LO = BOT - PAD;
/** Two taps on one latitude give a cut along a meridian: tilt it a hair, so the edge and the side it fogs agree. */
const tilt = z => Math.abs(z) < 1e-9 ? 1e-9 : z;
/** Mercator height where the great circle with normal n crosses longitude X; fog lies north of it if tilt(n[2]) > 0, else south. */
export function edgeY(n, X) {
  return Math.asinh(clamp(-(n[0] * Math.cos(X) + n[1] * Math.sin(X)) / tilt(n[2]), -1e8, 1e8));
}
/** Outlines of a region given its lowest and highest Y in each column. */
function outlines(xs, lo, hi) {
  const out = [];
  let run = null;
  for (let i = 0; i <= xs.length; i++) {
    if (i < xs.length && lo[i] < hi[i]) (run ||= []).push(i);
    else if (run) {
      if (run.length > 1) out.push([...run.map(j => [xs[j], hi[j]]), ...run.slice().reverse().map(j => [xs[j], lo[j]])]);
      run = null;
    }
  }
  return out;
}
const columns = n => Float64Array.from({length: n + 1}, (_, i) => -Math.PI + i / n * TAU);
/** What the cuts leave clear, as closed outlines, plus the stretches of outline that are a fog edge. */
export function clearRegion(cuts, k) {
  const xs = columns(Math.round(clamp(k * TAU, 700, 9000)));
  const lo = new Float64Array(xs.length).fill(LO), hi = new Float64Array(xs.length).fill(HI);
  for (const n of cuts) for (let i = 0; i < xs.length; i++) {
    const y = clamp(edgeY(n, xs[i]), LO, HI);
    if (tilt(n[2]) > 0) { if (y < hi[i]) hi[i] = y; } else if (y > lo[i]) lo[i] = y;
  }
  const polys = outlines(xs, lo, hi), edges = [];
  const wall = (a, b) => (a[1] >= HI && b[1] >= HI) || (a[1] <= LO && b[1] <= LO) || (Math.abs(a[0]) > 3.1415 && a[0] === b[0]);
  for (const p of polys) {
    let e = null;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      if (wall(a, b)) { e = null; continue; }
      if (!e) edges.push(e = [a]);
      e.push(b);
    }
  }
  return {polys, edges};
}
/** The cap of points with p . n > d, for the fog front while it rolls in. */
export function capRegion(n, d, k) {
  const xs = columns(Math.round(clamp(k * TAU / 5, 240, 1600))), lo = new Float64Array(xs.length), hi = new Float64Array(xs.length);
  xs.forEach((X, i) => {
    const r = n[0] * Math.cos(X) + n[1] * Math.sin(X), M = Math.hypot(r, n[2]);
    if (M <= d) return;
    const q = Math.asin(d / M), del = Math.atan2(r, n[2]);
    for (const s of [-TAU, 0, TAU]) {
      const a = Math.max(q - del + s, -1.5707), b = Math.min(Math.PI - q - del + s, 1.5707);
      if (a < b) { lo[i] = clamp(Math.asinh(Math.tan(a)), LO, HI); hi[i] = clamp(Math.asinh(Math.tan(b)), LO, HI); return; }
    }
  });
  return outlines(xs, lo, hi);
}
/** Points spaced along a line, each with the direction pointing out of the outline (outlines run clockwise). */
function walk(line, k, step) {
  const out = [];
  let need = step(0) / 2, n = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i], len = Math.hypot(bx - ax, by - ay) * k;
    let at = need;
    while (at <= len) {
      const t = at / len;
      out.push({x: ax + (bx - ax) * t, y: ay + (by - ay) * t, ux: -(by - ay) * k / len, uy: (bx - ax) * k / len, n});
      at += step(++n);
    }
    need = at - len;
  }
  return out;
}
const rnd = i => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** One curl of cloud: pale body, inked on the side (ang) that faces clear air. */
function puff(g, x, y, r, ang, alpha = 1) {
  g.globalAlpha = 1;
  g.fillStyle = '#ece7d8';
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.strokeStyle = INK; g.lineCap = 'round';
  g.globalAlpha = .82 * alpha; g.lineWidth = 1.1;
  g.beginPath(); g.arc(x, y, r, ang - 1.75, ang + 1.75); g.stroke();
  g.globalAlpha = .5 * alpha; g.lineWidth = .75;
  for (let j = 1; j < 4 && r - j * 3 > 2; j++) { g.beginPath(); g.arc(x, y, r - j * 3, ang - 1.4 + j * .5, ang + 1.5 - j * .12); g.stroke(); }
  g.globalAlpha = 1;
}

/* ---------- the chart ---------- */
const ROSES = [[-19, -33, 1], [-122, -28, 0], [81, -31, 0]];
const SEAS = [['ATLANTIC', -40, 31, 1], ['OCEAN', -37, 24, 1], ['PACIFIC', -146, 13, 1], ['OCEAN', -143, 5, 1], ['INDIAN', 78, -9, 1], ['OCEAN', 80, -16, 1], ['PACIFIC', 168, 24, .8], ['SOUTHERN OCEAN', 25, -51, .8], ['ARCTIC OCEAN', -5, 75.5, .7], ['SOUTHERN OCEAN', -150, -51, .8]];

function rose(g, x, y, r) {
  g.save(); g.translate(x, y);
  g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = .8;
  g.beginPath(); g.arc(0, 0, r * .74, 0, TAU); g.fill(); g.stroke();
  g.beginPath(); g.arc(0, 0, r * .68, 0, TAU); g.stroke();
  for (let i = 0; i < 72; i++) { g.save(); g.rotate(i * TAU / 72); g.beginPath(); g.moveTo(0, -r * .74); g.lineTo(0, -r * (i % 6 ? .71 : .66)); g.stroke(); g.restore(); }
  const star = (n, off, len, w, dark, light) => {
    for (let i = 0; i < n; i++) {
      g.save(); g.rotate(off + i * TAU / n);
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(0, -len); g.lineTo(s * w, -w * 1.15); g.lineTo(0, 0); g.closePath();
        g.fillStyle = s < 0 ? dark : light; g.fill(); g.stroke();
      }
      g.restore();
    }
  };
  star(8, TAU / 16, r * .5, r * .07, '#8d8a7c', PAPER);
  star(4, TAU / 8, r * .66, r * .12, COLD, PAPER);
  star(4, 0, r * .92, r * .15, WARM, PAPER);
  g.fillStyle = PAPER; g.beginPath(); g.arc(0, 0, r * .08, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = INK; g.font = `italic ${Math.max(9, r * .26)}px "Hoefler Text", Baskerville, Georgia, serif`; g.textAlign = 'center';
  g.fillText('N', 0, -r * .98);
  g.restore();
}
function spaced(g, text, x, y, size, gap) {
  g.font = `italic ${size}px "Hoefler Text", Baskerville, "Palatino Linotype", Georgia, serif`; g.textAlign = 'left';
  const w = [...text].map(ch => g.measureText(ch).width + gap);
  x -= (w.reduce((a, b) => a + b, 0) - gap) / 2;
  [...text].forEach((ch, i) => { g.fillText(ch, x, y); x += w[i]; });
}

export class Chart {
  constructor(data) {
    this.levels = buildLevels(data);
    this.tex = {wide: hatch(4, .75, 'rgba(28,36,51,.42)'), tight: hatch(4, 1.1, 'rgba(28,36,51,.62)'), weather: weather()};
    this.clearings = new Map();
  }
  /** Painter for a box of the world: x0 = left X, y0 = top Y, k = pixels per radian, w x h in CSS pixels. */
  paint(g, {x0, y0, k, w, h}) {
    const L = this.levels[k < 210 ? 0 : k < 560 ? 1 : k < 1300 ? 2 : 3];
    const sx = X => (X - x0) * k, sy = Y => (y0 - Y) * k;
    const X1 = x0 + w / k, Y1 = y0 - h / k, m = 24 / k;
    const copies = [-TAU, 0, TAU].filter(o => o - Math.PI < X1 + .3 && o + Math.PI > x0 - .3);
    const seen = (b, o) => b.x1 + o > x0 - m && b.x0 + o < X1 + m && b.y1 > Y1 - m && b.y0 < y0 + m;
    const trace = (pts, o) => { pts.forEach((p, i) => i ? g.lineTo(sx(p[0] + o), sy(p[1])) : g.moveTo(sx(p[0] + o), sy(p[1]))); };
    const each = (items, fn) => { for (const o of copies) for (const b of items) if (seen(b, o)) fn(b, o); };
    g.fillStyle = '#e4e8dc'; g.fillRect(0, 0, w, h);
    // Rhumb lines from the compass roses, then the graticule.
    g.strokeStyle = INK; g.lineWidth = .6;
    for (const o of copies) for (const [lon, lat, main] of ROSES) {
      const cx = sx(lon * RAD + o), cy = sy(mercY(lat)), far = 2.4 * k;
      if (cx < -far || cx > w + far) continue;
      const fade = g.createRadialGradient(cx, cy, 0, cx, cy, far);
      fade.addColorStop(0, `rgba(28,36,51,${main ? .34 : .24})`); fade.addColorStop(1, 'rgba(28,36,51,0)');
      g.strokeStyle = fade; g.beginPath();
      for (let i = 0; i < 32; i++) { const a = i * TAU / 32; g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * far, cy - Math.cos(a) * far); }
      g.stroke();
    }
    g.strokeStyle = INK; g.globalAlpha = .17; g.beginPath();
    const step = k > 700 ? 5 : 15;
    for (let l = -540; l <= 540; l += step) { const x = sx(l * RAD); if (x > -1 && x < w + 1) { g.moveTo(x, 0); g.lineTo(x, h); } }
    for (let l = -75; l <= 75; l += step) { const y = sy(mercY(l)); g.moveTo(0, y); g.lineTo(w, y); }
    g.stroke(); g.globalAlpha = .4;
    for (const [l, dash] of [[0, []], [23.44, [7, 4]], [-23.44, [7, 4]], [66.56, [2, 4]]]) { g.setLineDash(dash); g.beginPath(); g.moveTo(0, sy(mercY(l))); g.lineTo(w, sy(mercY(l))); g.stroke(); }
    g.setLineDash([]); g.globalAlpha = 1;
    // The coast is shaded seaward with short level strokes.
    const zoom = clamp(k / 260, .8, 1.5);
    const pat = c => { const p = g.createPattern(c, 'repeat'); p.setTransform(new DOMMatrix().scale(1 / DPR)); return p; };
    g.lineJoin = g.lineCap = 'round';
    g.beginPath(); each(L.coast, (b, o) => trace(b.pts, o));
    g.strokeStyle = 'rgba(150,182,180,.33)'; g.lineWidth = 26 * zoom; g.stroke();
    g.strokeStyle = pat(this.tex.wide); g.lineWidth = 19 * zoom; g.stroke();
    g.strokeStyle = pat(this.tex.tight); g.lineWidth = 9 * zoom; g.stroke();
    // Land, tinted by hand.
    const ring = (b, o) => { trace(b.pts, o); g.closePath(); for (const q of b.holes) { trace(q, o); g.closePath(); } };
    g.fillStyle = TINTS[0]; g.beginPath(); L.rings.forEach(r => each(r, ring)); g.fill('evenodd');
    L.rings.forEach((r, i) => { g.fillStyle = TINTS[i]; g.beginPath(); each(r, ring); g.fill('evenodd'); });
    g.strokeStyle = INK; g.lineCap = 'butt';
    g.globalAlpha = .62; g.lineWidth = .8; g.setLineDash([2.4, 1.8]);
    g.beginPath(); each(L.borders, (b, o) => trace(b.pts, o)); g.stroke(); g.setLineDash([]);
    g.globalAlpha = 1; g.lineWidth = k > 500 ? 1.3 : 1;
    g.beginPath(); each(L.coast, (b, o) => trace(b.pts, o)); g.stroke();
    // Lettering and compass roses.
    g.fillStyle = COLD;
    for (const o of copies) {
      for (const [lon, lat, main] of ROSES) { const x = sx(lon * RAD + o), y = sy(mercY(lat)); if (x > -150 && x < w + 150) rose(g, x, y, clamp((main ? .33 : .25) * k, 26, 120)); }
      g.fillStyle = COLD;
      for (const [t, lon, lat, s] of SEAS) { const x = sx(lon * RAD + o), z = clamp(k * .085, 10, 34) * s; if (x > -300 && x < w + 300) spaced(g, t, x, sy(mercY(lat)), z, z * .42); }
    }
  }
  clearing(cuts, k) {
    const key = cuts.length + ':' + Math.round(k);
    if (!this.clearings.has(key)) { if (this.clearings.size > 6) this.clearings.clear(); this.clearings.set(key, clearRegion(cuts, k)); }
    return this.clearings.get(key);
  }
  /** Fog over everything the cuts rule out, on a transparent canvas. */
  paintFog(g, box, cuts, plain) {
    const {x0, y0, k, w, h} = box;
    g.clearRect(0, 0, w, h);
    if (!cuts.length) return;
    const {polys, edges} = this.clearing(cuts, k), sx = X => (X - x0) * k, sy = Y => (y0 - Y) * k;
    const copies = [-TAU, 0, TAU].filter(o => o - Math.PI < x0 + w / k + .3 && o + Math.PI > x0 - .3);
    const shape = () => {
      g.beginPath(); g.rect(-20, -20, w + 40, h + 40);
      for (const o of copies) for (const p of polys) { p.forEach((q, i) => i ? g.lineTo(sx(q[0] + o), sy(q[1])) : g.moveTo(sx(q[0] + o), sy(q[1]))); g.closePath(); }
    };
    if (plain) { shape(); g.fillStyle = plain; g.fill('evenodd'); return; }
    g.save(); shape(); g.clip('evenodd');
    g.fillStyle = 'rgba(222,220,208,.80)'; g.fillRect(0, 0, w, h);
    const worldW = TAU * k, s = worldW / Math.max(1, Math.round(worldW / TILE)) / TILE;   // whole tiles round the world, so no seam
    const p = g.createPattern(this.tex.weather, 'repeat');
    p.setTransform(new DOMMatrix().translate(sx(-Math.PI), sy(TOP)).scale(s / DPR));
    g.globalAlpha = .6; g.fillStyle = p; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
    // Cut the edge back, then build it up again from curls of cloud whose crests touch the true line.
    const path = () => { g.beginPath(); for (const o of copies) for (const e of edges) e.forEach((q, i) => i ? g.lineTo(sx(q[0] + o), sy(q[1])) : g.moveTo(sx(q[0] + o), sy(q[1]))); };
    g.globalCompositeOperation = 'destination-out'; g.lineWidth = 18; g.lineJoin = 'round'; path(); g.stroke();
    g.globalCompositeOperation = 'source-over';
    const bank = (size, depth, alpha, salt) => {
      for (const e of edges) for (const q of walk(e, k, i => size(i) * 1.45)) {
        const r = size(q.n), d = r + depth;
        for (const o of copies) {
          const x = sx(q.x + o) + q.ux * d, y = sy(q.y) - q.uy * d;
          if (x > -50 && x < w + 50 && y > -50 && y < h + 50) puff(g, x, y, r, Math.atan2(q.uy, -q.ux), alpha);
        }
      }
    };
    bank(i => 11 + 9 * rnd(i + 90), 15, .55);
    bank(i => 8 + 8 * rnd(i), 1, 1);
    g.strokeStyle = INK; g.lineWidth = 1.6; g.globalAlpha = .75; path(); g.stroke();
    g.restore();
  }
  /** The rolling front: curls along the rim of a cap, drawn live. keep(X, Y) says where the air is still clear. */
  front(g, polys, toScreen, k, keep) {
    for (const p of polys) {
      const line = p.filter(q => q[1] < HI && q[1] > LO && Math.abs(q[0]) < 3.14);
      let run = [];
      const flush = () => {
        for (const q of walk(run, k, i => 21 + 9 * rnd(i))) {
          if (!keep(q.x, q.y)) continue;
          const r = 13 + 9 * rnd(q.n);
          for (const [x, y] of toScreen(q.x, q.y)) puff(g, x, y, r, Math.atan2(-q.uy, q.ux));
        }
        run = [];
      };
      line.forEach((q, i) => { const a = line[i - 1]; if (a && Math.hypot(q[0] - a[0], q[1] - a[1]) > .5) flush(); run.push(q); });
      flush();
    }
  }
}

/** A striped balloon tethered above the exact spot (x, y). */
export function balloon(g, x, y, s = 1, color = WARM) {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineJoin = 'round';
  g.strokeStyle = INK; g.lineWidth = 1.1;
  g.beginPath(); g.moveTo(0, -5); g.lineTo(0, -13); g.stroke();
  g.fillStyle = '#c99b4e'; g.beginPath(); g.moveTo(-4.5, -20); g.lineTo(4.5, -20); g.lineTo(3.4, -13); g.lineTo(-3.4, -13); g.closePath(); g.fill(); g.stroke();
  g.lineWidth = .8; g.beginPath(); for (const a of [-1, -.35, .35, 1]) { g.moveTo(a * 4.3, -20); g.lineTo(a * 6.5, -28); } g.stroke();
  const body = q => { g.beginPath(); g.moveTo(-6.5 * q, -28); g.bezierCurveTo(-9 * q, -34, -17 * q, -38, -17 * q, -48); g.bezierCurveTo(-17 * q, -70, 17 * q, -70, 17 * q, -48); g.bezierCurveTo(17 * q, -38, 9 * q, -34, 6.5 * q, -28); g.closePath(); };
  g.lineWidth = 1.3; body(1); g.fillStyle = color; g.fill(); g.stroke();
  g.lineWidth = .8; body(.68); g.fillStyle = PAPER; g.fill(); g.stroke(); body(.3); g.fillStyle = color; g.fill(); g.stroke();
  g.fillStyle = PAPER; g.fillRect(-16.2, -50, 32.4, 4.2); g.strokeRect(-16.2, -50, 32.4, 4.2);
  g.restore();
}
