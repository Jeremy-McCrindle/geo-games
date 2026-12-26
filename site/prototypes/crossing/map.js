// The map: one flat Mercator world held as paths, a camera that glides over it, and the placing of
// one tappable ring per neighbour. World units are 1000 per radian, screen units are CSS pixels.
const RING = 46, EDGE = 26, STATION = 40, MAXPUSH = 42;
const INK = '#111317', LINE = '#e5007d';
const hyp = Math.hypot;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function makeMap(kit, canvas) {
  const ctx = canvas.getContext('2d');
  // Cut the world in the Bering Strait, so Russia stays in one piece.
  const proj = d3.geoMercator().rotate([-11, 0]).scale(1000).translate([0, 0]);
  const shapes = kit.shapes.filter(f => f.id !== 'ATA').map(f => {
    const rings = [];
    d3.geoPath(proj, {beginPath() {}, moveTo(x, y) { rings.push([[x, y]]); }, lineTo(x, y) { rings.at(-1).push([x, y]); }, closePath() {}, arc() {}})(f);
    const path = new Path2D();
    for (const r of rings) { r.forEach((p, i) => i ? path.lineTo(...p) : path.moveTo(...p)); path.closePath(); }
    const boxes = rings.map(boxOf), box = join(boxes);
    return {id: f.id, country: f.country, rings, boxes, box, path};
  });
  const shape = new Map(shapes.map(s => [s.id, s]));
  const cap = id => proj(kit.byId.get(id).cap.slice(1));
  const main = new Map();
  const mainBox = id => {
    if (!main.has(id)) main.set(id, boxOf(d3.geoPath(proj).bounds(kit.byId.get(id).main)));
    return main.get(id);
  };

  // Shared borders, from the arcs two countries have in common.
  const arcs = new Map(kit.topo.objects.c.geometries.map(g => [g.id, new Set(g.arcs.flat(3).map(a => a < 0 ? ~a : a))]));
  const arcPoints = i => topojson.feature(kit.topo, {type: 'LineString', arcs: [i]}).geometry.coordinates.map(p => proj(p));
  const shared = new Map();
  /** Points along the border between two neighbours. */
  function border(a, b) {
    const key = a < b ? a + b : b + a;
    if (!shared.has(key)) {
      let pts = [...arcs.get(a)].filter(i => arcs.get(b).has(i)).flatMap(arcPoints);
      if (!pts.length) { // they meet at a point, or across land the map gives to nobody
        let m = Infinity;
        for (const p of shape.get(a).rings.flat()) for (const q of shape.get(b).rings.flat()) {
          const d = hyp(p[0] - q[0], p[1] - q[1]);
          if (d < m) { m = d; pts = [[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]]; }
        }
      }
      shared.set(key, pts);
    }
    return shared.get(key);
  }

  /** The line between two capitals: through the border, along horizontals, verticals and diagonals. */
  const legs = new Map();
  function leg(a, b) {
    const key = a < b ? a + b : b + a;
    if (!legs.has(key)) {
      const [p, q] = [cap(key.slice(0, 3)), cap(key.slice(3))];
      const x = border(a, b).reduce((m, c) => {
        const d = hyp(c[0] - p[0], c[1] - p[1]) + hyp(c[0] - q[0], c[1] - q[1]);
        return d < m[0] ? [d, c] : m;
      }, [Infinity])[1];
      let best;
      for (const e1 of elbows(p, x)) for (const e2 of elbows(x, q)) {
        const pts = [p, e1, x, e2, q].filter((c, i, l) => !i || hyp(c[0] - l[i - 1][0], c[1] - l[i - 1][1]) > .05);
        const t = turning(pts);
        if (!best || t < best.t) best = {t, pts};
      }
      legs.set(key, {pts: rounded(best.pts), x});
    }
    const l = legs.get(key);
    return a < b ? l : {pts: [...l.pts].reverse(), x: l.x};
  }

  // Camera: world point (x, y) sits in the middle of the canvas at k pixels per unit.
  let W = 0, H = 0, dpr = 1, cam = {x: 0, y: 0, k: .1};
  const sx = p => [(p[0] - cam.x) * cam.k + W / 2, (p[1] - cam.y) * cam.k + H / 2];
  const world = (x, y) => [(x - W / 2) / cam.k + cam.x, (y - H / 2) / cam.k + cam.y];
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  function fit(box, pad = 0) {
    const w = Math.max(box[2] - box[0], 1e-6), h = Math.max(box[3] - box[1], 1e-6);
    return {x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2, k: Math.min((W - pad * 2) / w, (H - pad * 2) / h)};
  }
  /** Zoom out where needed so the view spans at least `km` kilometres both ways. */
  function atLeast(c, km) {
    const unit = 1000 / 6371 / Math.cos(proj.invert([c.x, c.y])[1] * Math.PI / 180);
    return {...c, k: Math.min(c.k, Math.min(W, H) / (km * unit))};
  }
  function withCam(c, f) { const keep = cam; cam = c; const r = f(); cam = keep; return r; }

  const inside = (s, p) => {
    let odd = false;
    for (let r = 0; r < s.rings.length; r++) {
      const b = s.boxes[r], ring = s.rings[r];
      if (p[0] < b[0] || p[0] > b[2] || p[1] < b[1] || p[1] > b[3]) continue;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const u = ring[i], v = ring[j];
        if ((u[1] > p[1]) !== (v[1] > p[1]) && p[0] < (v[0] - u[0]) * (p[1] - u[1]) / (v[1] - u[1]) + u[0]) odd = !odd;
      }
    }
    return odd;
  };

  /** Where in the current view a neighbour's ring would like to sit, or null when it is out of view. */
  function target(cur, id) {
    const s = shape.get(id), G = 11, home = sx(cap(cur));
    const near = border(cur, id).map(sx);
    const step = Math.max(1, Math.floor(near.length / 24)), nearby = near.filter((_, i) => i % step === 0);
    const toBorder = p => Math.min(...nearby.map(q => hyp(p[0] - q[0], p[1] - q[1])));
    const [a, b] = [sx(s.box.slice(0, 2)), sx(s.box.slice(2))];
    const x0 = Math.max(EDGE, a[0]), x1 = Math.min(W - EDGE, b[0]), y0 = Math.max(EDGE, a[1]), y1 = Math.min(H - EDGE, b[1]);
    if (x1 < x0 || y1 < y0) return null;
    const nx = Math.floor((x1 - x0) / G) + 1, ny = Math.floor((y1 - y0) / G) + 1;
    const depth = new Int8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) depth[j * nx + i] = inside(s, world(x0 + i * G, y0 + j * G)) ? 9 : 0;
    // Two sweeps give each point its distance from the outside of the shape, in grid steps.
    const at = (i, j) => i < 0 || j < 0 || i >= nx || j >= ny ? 0 : depth[j * nx + i];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (at(i, j)) depth[j * nx + i] = Math.min(at(i, j), at(i - 1, j) + 1, at(i, j - 1) + 1);
    let best = null, m = -Infinity;
    for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) if (at(i, j)) {
      depth[j * nx + i] = Math.min(at(i, j), at(i + 1, j) + 1, at(i, j + 1) + 1);
      const p = [x0 + i * G, y0 + j * G];
      const score = Math.min(at(i, j), 4) * 9 - toBorder(p) * .3 - Math.max(0, STATION + 8 - hyp(p[0] - home[0], p[1] - home[1])) * .6;
      if (score > m) { m = score; best = p; }
    }
    if (best) return best;
    // Too small for the grid: aim at the corner of its outline nearest the middle of it.
    const seen = s.rings.flat().map(sx).filter(p => p[0] > 6 && p[1] > 6 && p[0] < W - 6 && p[1] < H - 6);
    if (!seen.length) return null;
    const mid = [d3.mean(seen, p => p[0]), d3.mean(seen, p => p[1])];
    if (inside(s, world(...mid))) return mid;
    return seen.reduce((m, p) => hyp(p[0] - mid[0], p[1] - mid[1]) < hyp(m[0] - mid[0], m[1] - mid[1]) ? p : m);
  }

  /** Rings for the neighbours in view, "more" buttons for the rest, and the sign to the destination. */
  function layout(cur, dest, signSize) {
    const nb = kit.byId.get(cur).nb, home = sx(cap(cur)), blocks = [];
    let sign = null;
    const seen = [], out = [];
    for (const id of nb) { const t = target(cur, id); t ? seen.push({id, tx: t[0], ty: t[1], x: t[0], y: t[1]}) : out.push(id); }
    if (dest && dest !== cur) {
      const d = cap(dest), h = cap(cur), ang = Math.atan2(d[1] - h[1], d[0] - h[0]);
      const [w, hh] = signSize, from = [clamp(home[0], W * .2, W * .8), clamp(home[1], H * .2, H * .8)];
      // As near the true direction as it can be without covering the station or a neighbour's ring.
      const over = (p, x, y, r) => Math.abs(p[0] - x) < w / 2 + r && Math.abs(p[1] - y) < hh / 2 + r;
      const p = d3.least(d3.range(-8, 9).map(i => i * .09), a => {
        const q = toEdge(from, ang + a, w / 2 + 8, hh / 2 + 8);
        return Math.abs(a) * 40 + over(q, ...home, 20) * 1000 + d3.sum(seen, r => over(q, r.tx, r.ty, 20)) * 25;
      });
      const [px, py] = toEdge(from, ang + p, w / 2 + 8, hh / 2 + 8);
      sign = {x: px, y: py, ang}; blocks.push({x: px, y: py, w: w / 2, h: hh / 2});
    }
    const more = [];
    for (const id of out) {
      const s = sx(d3.least(border(cur, id), p => hyp(p[0] - cam.x, p[1] - cam.y)));
      const p = toEdge([W / 2, H / 2], Math.atan2(s[1] - H / 2, s[0] - W / 2), 50, 30);
      const m = more.find(q => hyp(q.x - p[0], q.y - p[1]) < 130);
      m ? m.ids.push(id) : more.push({x: p[0], y: p[1], ids: [id], ang: Math.atan2(s[1] - H / 2, s[0] - W / 2)});
    }
    for (const m of more) {
      for (const b of blocks) { // slide along the edge, off the sign and other buttons
        const ox = 42 + b.w + 6 - Math.abs(m.x - b.x), oy = 22 + b.h + 6 - Math.abs(m.y - b.y);
        if (ox > 0 && oy > 0) {
          if (m.y < 40 || m.y > H - 40) m.x += (m.x < b.x || b.x > W * .7) && b.x > W * .3 ? -ox : ox;
          else m.y += (m.y < b.y || b.y > H * .7) && b.y > H * .3 ? -oy : oy;
        }
      }
      blocks.push({x: m.x, y: m.y, w: 42, h: 22});
    }
    const hx = home[0] > 0 && home[0] < W && home[1] > 0 && home[1] < H;
    for (let n = 0; n < 260; n++) {
      const pull = n < 200 ? .05 : 0;
      for (const r of seen) { r.x += (r.tx - r.x) * pull; r.y += (r.ty - r.y) * pull; }
      for (let i = 0; i < seen.length; i++) {
        const r = seen[i];
        for (let j = i + 1; j < seen.length; j++) {
          const q = seen[j];
          let dx = q.x - r.x, dy = q.y - r.y, d = hyp(dx, dy);
          if (d >= RING) continue;
          if (d < .5) { dx = Math.cos(i * 2.4 + j); dy = Math.sin(i * 2.4 + j); d = 1; }
          const f = (RING + .3 - d) / 2 / d;
          r.x -= dx * f; r.y -= dy * f; q.x += dx * f; q.y += dy * f;
        }
        if (hx) {
          let dx = r.x - home[0], dy = r.y - home[1], d = hyp(dx, dy);
          if (d < STATION) { if (d < .5) { dx = Math.cos(i); dy = Math.sin(i); d = 1; } r.x += dx * (STATION - d) / d; r.y += dy * (STATION - d) / d; }
        }
        for (const b of blocks) {
          const ox = b.w + 23 - Math.abs(r.x - b.x), oy = b.h + 23 - Math.abs(r.y - b.y);
          if (ox > 0 && oy > 0) {
            // Leave by the short way, but never off the screen.
            const right = r.x >= b.x ? b.x + b.w + 23 < W - EDGE + 4 : b.x - b.w - 23 < EDGE - 4;
            const down = r.y >= b.y ? b.y + b.h + 23 < H - EDGE + 4 : b.y - b.h - 23 < EDGE - 4;
            if (ox < oy) r.x += right ? ox : -ox; else r.y += down ? oy : -oy;
          }
        }
        r.x = clamp(r.x, EDGE, W - EDGE); r.y = clamp(r.y, EDGE, H - EDGE);
      }
    }
    let push = 0, gap = Infinity;
    seen.forEach((r, i) => {
      push = Math.max(push, hyp(r.x - r.tx, r.y - r.ty));
      for (let j = 0; j < i; j++) gap = Math.min(gap, hyp(r.x - seen[j].x, r.y - seen[j].y));
      r.leader = hyp(r.x - r.tx, r.y - r.ty) > 13 && !inside(shape.get(r.id), world(r.x, r.y));
    });
    return {rings: seen, more, sign, push, gap};
  }
  function toEdge([x, y], ang, mx, my) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const tx = c > 0 ? (W - mx - x) / c : c < 0 ? (mx - x) / c : Infinity, ty = s > 0 ? (H - my - y) / s : s < 0 ? (my - y) / s : Infinity;
    const t = Math.max(0, Math.min(tx, ty));
    return [clamp(x + c * t, mx, W - mx), clamp(y + s * t, my, H - my)];
  }

  /** A view of a country with all its neighbours, or, where they would crowd, the ones around `seed`. */
  function frame(cur, dest, signSize, seed) {
    const nb = kit.byId.get(cur).nb, b = join([mainBox(cur), boxOf([cap(cur)]), ...nb.map(n => boxOf(border(cur, n)))]);
    const grow = .24 * Math.min(b[2] - b[0], b[3] - b[1]);
    const good = c => withCam(c, () => { const l = layout(cur, dest, signSize); return l.push <= MAXPUSH && l.gap > 43.5 ? l : null; });
    if (!seed) {
      const whole = atLeast(fit([b[0] - grow, b[1] - grow, b[2] + grow, b[3] + grow], 26), 760);
      const l = good(whole);
      if (l && !l.more.length) return whole;
      const wide = {...whole, k: whole.k * .8}, m = good(wide);
      if (m && !m.more.length) return wide;
    }
    const s = seed || cap(cur);
    const pts = nb.map(n => d3.least(border(cur, n), p => hyp(p[0] - s[0], p[1] - s[1]))).sort((p, q) => hyp(p[0] - s[0], p[1] - s[1]) - hyp(q[0] - s[0], q[1] - s[1]));
    let view = null, most = 0;
    for (let n = 1; n <= pts.length; n++) {
      const c = atLeast(fit(boxOf([...(seed ? [] : [s]), ...pts.slice(0, n)]), 62), 760), l = good(c);
      if (l && l.rings.length > most) { view = c; most = l.rings.length; }
      if (!view && n === 1) view = c;
    }
    return view;
  }

  /** Which country is under a point on the screen. */
  function hit(x, y) { const p = world(x, y); return shapes.find(s => s.country && inside(s, p))?.id || null; }

  function draw(st) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const [x0, y0] = world(0, 0), [x1, y1] = world(W, H), k = cam.k;
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (W / 2 - cam.x * k), dpr * (H / 2 - cam.y * k));
    ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.min(2, .8 + k * 2) / k;
    for (const s of shapes) {
      if (s.box[0] > x1 || s.box[2] < x0 || s.box[1] > y1 || s.box[3] < y0) continue;
      ctx.fillStyle = s.id === st.cur ? '#ffb3d9' : s.id === st.hot ? '#8f99a8' : st.near.has(s.id) ? (st.been.has(s.id) ? '#f7cfe3' : '#c3cad3') : st.been.has(s.id) ? '#ffe3f1' : '#eceef1';
      ctx.fill(s.path); ctx.stroke(s.path);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    const big = W > 700 ? 1.25 : 1, thick = (st.over ? 8 : 11) * big;
    for (const r of st.rings) if (r.leader) {
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5; line([[r.x, r.y], [r.tx, r.ty]]); ctx.stroke();
      ctx.fillStyle = INK; dot(r.tx, r.ty, 4); ctx.fill();
    }
    if (st.short) {
      const pts = path(st.short).pts.map(sx);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 9 * big; line(pts); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 4.5 * big; line(pts); ctx.stroke();
    }
    const done = path(st.line);
    let pts = done.pts;
    if (st.growing) pts = [...pts, ...upTo(leg(...st.growing.pair).pts, st.growing.t)];
    pts = pts.map(sx);
    if (pts.length > 1) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = thick + 6; line(pts); ctx.stroke();
      ctx.strokeStyle = LINE; ctx.lineWidth = thick; line(pts); ctx.stroke();
      ctx.fillStyle = '#fff';
      for (const c of done.crossings) { dot(...sx(c), 2.6 * big); ctx.fill(); }
      if (st.growing) { dot(...pts.at(-1), 4 * big); ctx.fill(); }
    }
    const station = (id, r, colour, fill = '#fff') => {
      const p = sx(cap(id));
      ctx.fillStyle = '#fff'; dot(...p, r + 2.5); ctx.fill();
      ctx.fillStyle = fill; ctx.strokeStyle = colour; ctx.lineWidth = r * .48; dot(...p, r * .76); ctx.fill(); ctx.stroke();
    };
    if (st.short) for (const id of st.short) if (!st.been.has(id)) station(id, 6.5 * big, INK);
    for (const id of new Set(st.line)) if (id !== st.cur || st.over) station(id, 8 * big, INK);
    if (st.over || st.intro) station(st.dest, 10 * big, INK, '#ffd21e');
    if (st.cur && !st.over) station(st.cur, 13 * big, INK);
    names(st, big);
  }
  function names(st, big) {
    const taken = st.rings.map(r => [r.x - 21, r.y - 21, r.x + 21, r.y + 21]);
    for (const m of st.more) taken.push([m.x - 44, m.y - 24, m.x + 44, m.y + 24]);
    if (st.sign) { const [w, h] = st.signSize; taken.push([st.sign.x - w / 2 - 3, st.sign.y - h / 2 - 3, st.sign.x + w / 2 + 3, st.sign.y + h / 2 + 3]); }
    const line = path(st.line).pts.map(sx);
    if (st.short) line.push(...path(st.short).pts.map(sx));
    const ids = [...new Set([st.cur, st.line[0], st.over || st.intro ? st.dest : null, ...st.line, ...(st.short || [])])].filter(Boolean);
    for (const id of ids) taken.push(around(sx(cap(id)), 9));
    const named = [], ends = [st.cur, st.line[0], st.dest];
    for (const id of ids) {
      const p = sx(cap(id));
      if (!ends.includes(id) && named.some(q => hyp(p[0] - q[0], p[1] - q[1]) < 17 * big)) continue; // the diagram names it
      if (p[0] < 0 || p[1] < 0 || p[0] > W || p[1] > H) continue;
      const here = id === st.cur && !st.over, size = here ? 17 * big : 13 * big;
      ctx.font = `700 ${size}px "Avenir Next","Avenir","Helvetica Neue",Arial,sans-serif`;
      const name = kit.byId.get(id).name, w = ctx.measureText(name).width + (here ? 16 : 6), h = size + (here ? 11 : 4), g = here ? 18 * big : 11 * big;
      let best, cost = Infinity;
      for (const far of [0, 14, 30]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 1], [-1, -1], [-1, 1]]) {
        const q = dx && dy ? .7 : 1, cx = p[0] + dx * (g * q + far + w / 2), cy = p[1] + dy * (g * q + far + h / 2);
        const x = clamp(cx, w / 2 + 4, Math.max(w / 2 + 4, W - w / 2 - 4)), y = clamp(cy, h / 2 + 4, H - h / 2 - 4), b = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
        let c = far * 6 + (dx && dy ? 20 : 0) + hyp(x - cx, y - cy) * 30;
        for (const t of taken) c += 4 * Math.max(0, Math.min(b[2], t[2]) - Math.max(b[0], t[0])) * Math.max(0, Math.min(b[3], t[3]) - Math.max(b[1], t[1]));
        for (const u of line) if (u[0] > b[0] && u[0] < b[2] && u[1] > b[1] && u[1] < b[3]) c += 25;
        if (c < cost) { cost = c; best = b; }
      }
      if (!here && cost > 330) continue;
      taken.push(best); named.push(p);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const mx = (best[0] + best[2]) / 2, my = (best[1] + best[3]) / 2 + size * .06;
      if (here) {
        ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(best[0], best[1], w, h, 3); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(name, mx, my);
      } else {
        ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.strokeText(name, mx, my);
        ctx.fillStyle = INK; ctx.fillText(name, mx, my);
      }
    }
  }
  const dot = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); };
  const line = pts => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); };
  function path(ids) {
    const pts = [cap(ids[0])], crossings = [];
    for (let i = 1; i < ids.length; i++) { const l = leg(ids[i - 1], ids[i]); pts.push(...l.pts); crossings.push(l.x); }
    return {pts, crossings};
  }

  return {
    resize, draw, layout, frame, hit, cap, world, border, sx,
    get cam() { return cam; }, set cam(c) { cam = c; },
    get size() { return [W, H]; },
    /** A view that holds whole lines, for the start and the end. */
    overview(lists, pad) { return atLeast(fit(boxOf(lists.flatMap(l => path(l).pts)), pad), 900); },
    span(ids, pad) { return atLeast(fit(boxOf(ids.map(cap)), pad), 900); },
    zoom(from, to) {
      const f = d3.interpolateZoom([from.x, from.y, W / from.k], [to.x, to.y, W / to.k]);
      return t => { const [x, y, w] = f(t); return {x, y, k: W / w}; };
    },
  };
}

function boxOf(pts) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of pts) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; }
  return [a, b, c, d];
}
const join = l => boxOf(l.flatMap(b => [[b[0], b[1]], [b[2], b[3]]]));
const around = ([x, y], r) => [x - r, y - r, x + r, y + r];
function elbows([x1, y1], [x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1, m = Math.min(Math.abs(dx), Math.abs(dy)), d = [Math.sign(dx) * m, Math.sign(dy) * m];
  return [[x1 + d[0], y1 + d[1]], [x2 - d[0], y2 - d[1]]];
}
function turning(p) {
  let t = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const a = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]), b = Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]);
    const d = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
    t += d * d;
  }
  return t;
}
function rounded(p) {
  const out = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]], l1 = hyp(a[0] - b[0], a[1] - b[1]), l2 = hyp(c[0] - b[0], c[1] - b[1]), r = Math.min(l1, l2) * .45;
    const s = [b[0] + (a[0] - b[0]) * r / l1, b[1] + (a[1] - b[1]) * r / l1], e = [b[0] + (c[0] - b[0]) * r / l2, b[1] + (c[1] - b[1]) * r / l2];
    for (let t = 0; t <= 1.001; t += .1) out.push([0, 1].map(k => (1 - t) ** 2 * s[k] + 2 * t * (1 - t) * b[k] + t * t * e[k]));
  }
  out.push(p.at(-1));
  // Even spacing, so labels can tell where the line runs.
  return out.flatMap((q, i) => i ? d3.range(1, 7).map(n => [0, 1].map(k => out[i - 1][k] + (q[k] - out[i - 1][k]) * n / 6)) : [q]);
}
function upTo(pts, t) {
  const len = pts.map((p, i) => i ? hyp(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0);
  let left = d3.sum(len) * t; const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (left >= len[i]) { out.push(pts[i]); left -= len[i]; continue; }
    const f = len[i] ? left / len[i] : 0;
    out.push([0, 1].map(k => pts[i - 1][k] + (pts[i][k] - pts[i - 1][k]) * f)); break;
  }
  return out;
}
