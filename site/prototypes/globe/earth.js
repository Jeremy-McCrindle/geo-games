// Geometry for a fast canvas globe. Every arc is kept as unit vectors at several levels of detail, so most of a
// frame is two dot products per point; d3's orthographic path takes over for big shapes that cross the horizon.
const RAD = Math.PI / 180;
const TOL = [.6, .28, .12, .045, .014, 0];                       // simplification of each level, in degrees
export const unit = ([l, p]) => { const c = Math.cos(p * RAD); return [c * Math.cos(l * RAD), c * Math.sin(l * RAD), Math.sin(p * RAD)]; };
const seam = (a, b) => (Math.abs(a[0]) > 179.99 && Math.abs(b[0]) > 179.99) || (a[1] < -89.9 && b[1] < -89.9);

function decode(topo) {
  const {scale: [kx, ky], translate: [tx, ty]} = topo.transform;
  return topo.arcs.map(arc => {
    let x = 0, y = 0;
    const pts = arc.map(([dx, dy]) => [(x += dx) * kx + tx, (y += dy) * ky + ty]), out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {                       // long straight edges follow the parallel, not a great circle
      const a = pts[i - 1], b = pts[i], n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / 1.5);
      for (let j = 1; j < n; j++) out.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]);
      out.push(b);
    }
    return out;
  });
}
function simplify(ll, v, tol) {
  const n = ll.length;
  if (!tol || n < 5) return ll.map((_, i) => i);
  const keep = new Uint8Array(n), t2 = (tol * RAD) ** 2;
  keep[0] = keep[n - 1] = 1;
  const far = (a, b) => {
    const [ax, ay, az] = v[a], dx = v[b][0] - ax, dy = v[b][1] - ay, dz = v[b][2] - az, L = dx * dx + dy * dy + dz * dz;
    let m = -1, at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = v[i][0] - ax, py = v[i][1] - ay, pz = v[i][2] - az, s = L ? Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / L)) : 0;
      const d = (px - s * dx) ** 2 + (py - s * dy) ** 2 + (pz - s * dz) ** 2;
      if (d > m) { m = d; at = i; }
    }
    return [m, at];
  };
  const stack = [[0, n - 1]];
  if (ll[0][0] === ll[n - 1][0] && ll[0][1] === ll[n - 1][1]) {  // an island: never let it collapse to a line
    const mid = far(0, n - 1)[1]; keep[mid] = 1;
    const p = far(0, mid), q = far(mid, n - 1), s = p[0] > q[0] ? p[1] : q[1]; if (s > 0) keep[s] = 1;
    stack.length = 0;
    const ks = [...keep.keys()].filter(i => keep[i]);
    for (let i = 1; i < ks.length; i++) stack.push([ks[i - 1], ks[i]]);
  }
  while (stack.length) {
    const [a, b] = stack.pop(); if (b - a < 2) continue;
    const [m, i] = far(a, b);
    if (m > t2) { keep[i] = 1; stack.push([a, i], [i, b]); }
  }
  return [...keep.keys()].filter(i => keep[i]);
}
function cap(vs) {
  let x = 0, y = 0, z = 0;
  for (const v of vs) { x += v[0]; y += v[1]; z += v[2]; }
  const m = Math.hypot(x, y, z) || 1, c = [x / m, y / m, z / m];
  let d = 1;
  for (const v of vs) d = Math.min(d, v[0] * c[0] + v[1] * c[1] + v[2] * c[2]);
  return {c, r: Math.acos(Math.max(-1, Math.min(1, d)))};
}
const pack = (ll, v, idx) => {
  const out = new Float32Array(idx.length * 4);
  idx.forEach((i, k) => out.set([...v[i], k && seam(ll[idx[k - 1]], ll[i]) ? 1 : 0], k * 4));
  return out;
};

export function build(topo) {
  const lls = decode(topo), vs = lls.map(a => a.map(unit)), uses = new Map();
  const arcs = lls.map((ll, i) => ({...cap(vs[i]), lod: [], coast: true}));
  const picks = TOL.map(t => lls.map((ll, i) => simplify(ll, vs[i], t)));
  arcs.forEach((a, i) => { a.lod = picks.map(p => pack(lls[i], vs[i], p[i])); });
  const shapes = new Map();
  for (const g of topo.objects.c.geometries) {
    const polys = (g.type === 'Polygon' ? [g.arcs] : g.arcs || []).map(rings => {
      for (const i of new Set(rings.flat().map(i => i < 0 ? ~i : i))) uses.set(i, (uses.get(i) || 0) + 1);
      const c = cap(rings[0].flatMap(i => vs[i < 0 ? ~i : i]));
      const lod = picks.map(p => rings.map(ring => {
        const ll = [], v = [];
        for (const i of ring) {
          const k = i < 0 ? ~i : i, idx = i < 0 ? [...p[k]].reverse() : p[k];
          idx.forEach((j, n) => { if (n || !ll.length) { ll.push(lls[k][j]); v.push(vs[k][j]); } });
        }
        return {ll, u: pack(ll, v, ll.map((_, n) => n))};
      }));
      return {...c, lod: lod.map(r => r.map(x => x.u)), geo: c.r > .2 ? lod.map(r => ({type: 'Polygon', coordinates: r.map(x => x.ll)})) : null};
    });
    const mine = [...new Set((g.arcs || []).flat(3).map(i => i < 0 ? ~i : i))].map(i => arcs[i]);
    shapes.set(g.id, {id: g.id, polys, arcs: mine});
  }
  for (const [i, n] of uses) arcs[i].coast = n < 2;
  const grid = [];
  const line = pts => { const v = pts.map(unit), u = pack(pts, v, pts.map((_, i) => i)); grid.push({...cap(v), lod: TOL.map(() => u)}); };
  for (let l = -180; l < 180; l += 15) line(d3.range(-75, 76, 3).map(p => [l + .001, p]));
  for (let p = -75; p <= 75; p += 15) for (let l = -180; l < 180; l += 60) line(d3.range(0, 61, 3).map(d => [Math.min(179.9, l + d), p]));
  return {arcs, shapes, grid};
}

/** A camera on the sphere. `R` is the planet's radius in pixels, `cx, cy` its centre. */
export class View {
  proj = d3.geoOrthographic().precision(.6);
  set(lon, lat, R, cx, cy, w, h) {
    Object.assign(this, {lon, lat, R, cx, cy, w, h});
    const sl = Math.sin(lon * RAD), cl = Math.cos(lon * RAD), sp = Math.sin(lat * RAD), cp = Math.cos(lat * RAD);
    this.e = [-sl, cl, 0]; this.n = [-sp * cl, -sp * sl, cp]; this.v = [cp * cl, cp * sl, sp];
    this.proj.rotate([-lon, -lat]).scale(R).translate([cx, cy]);
    const reach = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) / R;
    this.span = reach >= 1 ? Math.PI / 2 : Math.asin(reach);
  }
  level(px) { const i = TOL.findIndex(t => t * RAD * this.R <= px); return i < 0 ? TOL.length - 1 : i; }
  /** [x, y, depth]; depth above 0 faces us. */
  at(u, k = 1) {
    const {e, n, v, R, cx, cy} = this;
    return [cx + R * k * (u[0] * e[0] + u[1] * e[1]), cy - R * k * (u[0] * n[0] + u[1] * n[1] + u[2] * n[2]), u[0] * v[0] + u[1] * v[1] + u[2] * v[2]];
  }
  invert(x, y) { return Math.hypot(x - this.cx, y - this.cy) < this.R * .999 ? this.proj.invert([x, y]) : null; }
  /** 0 out of sight, 1 crosses the horizon, 2 faces us completely */
  sees({c, r}) {
    const {v} = this, a = Math.acos(Math.max(-1, Math.min(1, c[0] * v[0] + c[1] * v[1] + c[2] * v[2])));
    return a - r > this.span ? 0 : a + r > Math.PI / 2 - .002 ? 1 : 2;
  }
  lines(ctx, arcs, lod, k = 1, dy = 0, edge = 0) {
    const {R, cx} = this, cy = this.cy + dy, [e0, e1] = this.e, [n0, n1, n2] = this.n, [v0, v1, v2] = this.v, S = R * k;
    for (const arc of arcs) {
      if (!this.sees(arc)) continue;
      const u = arc.lod[lod]; let pen = false;
      for (let i = 0; i < u.length; i += 4) {
        const x = u[i], y = u[i + 1], z = u[i + 2];
        if (x * v0 + y * v1 + z * v2 < edge) { pen = false; continue; }
        const X = cx + S * (x * e0 + y * e1), Y = cy - S * (x * n0 + y * n1 + z * n2);
        if (pen && !u[i + 3]) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
        pen = true;
      }
    }
  }
  /** Adds a shape to the path, for filling only: a fill closes itself, and closePath() on a long path is very slow in Chromium. */
  area(ctx, shape, lod, k = 1, dy = 0) {
    const {R, cx} = this, cy = this.cy + dy, [e0, e1] = this.e, [n0, n1, n2] = this.n, [v0, v1, v2] = this.v, S = R * k;
    for (const p of shape.polys) {
      const s = this.sees(p);
      if (!s) continue;
      if (s === 1 && p.geo) {
        this.proj.scale(S).translate([cx, cy]);
        d3.geoPath(this.proj, {moveTo: (x, y) => ctx.moveTo(x, y), lineTo: (x, y) => ctx.lineTo(x, y), closePath() {}})(p.geo[lod]);
        this.proj.scale(R).translate([cx, this.cy]);
        continue;
      }
      for (const u of p.lod[lod]) {
        for (let i = 0; i < u.length; i += 4) {
          const x = u[i], y = u[i + 1], z = u[i + 2];
          let a = x * e0 + y * e1, b = x * n0 + y * n1 + z * n2;
          if (s === 1 && x * v0 + y * v1 + z * v2 < 0) { const m = Math.hypot(a, b) || 1; a /= m; b /= m; } // behind: slide to the horizon
          if (i) ctx.lineTo(cx + S * a, cy - S * b); else ctx.moveTo(cx + S * a, cy - S * b);
        }
      }
    }
  }
}
