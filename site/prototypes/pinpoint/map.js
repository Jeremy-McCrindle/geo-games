// A flat Mercator world that wraps, drawn as thick cut-out board pieces.
// World units: x = longitude in radians x 1000, y = down. cam.s = pixels per unit.
const U = 1000, W = 2 * Math.PI * U, R = Math.PI / 180;
const INK = '#1d1a3d', SEA = '#55cbe0', LAND = '#ffd037', SIDE = '#d3890f';
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const toWorld = ([lon, lat]) => {
  const l = Math.max(-89, Math.min(89, lat)) * R;
  return [lon * R * U, -Math.log(Math.tan(Math.PI / 4 + l / 2)) * U];
};
const toLL = (x, y) => [((x / U / R + 180) % 360 + 360) % 360 - 180, (2 * Math.atan(Math.exp(-y / U)) - Math.PI / 2) / R];
const ease = t => t < .5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2;
const NORTH = toWorld([0, 78])[1], SOUTH = toWorld([0, -60])[1];

// Douglas-Peucker on a flat [x0,y0,x1,y1,...] ring
function thin(p, tol) {
  const n = p.length / 2, keep = new Uint8Array(n), t2 = tol * tol, stack = [[0, n - 1]];
  keep[0] = keep[n - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), ax = p[2 * a], ay = p[2 * a + 1], dx = p[2 * b] - ax, dy = p[2 * b + 1] - ay, L = dx * dx + dy * dy;
    let m = t2, k = -1;
    for (let i = a + 1; i < b; i++) {
      const ex = p[2 * i] - ax, ey = p[2 * i + 1] - ay, u = L ? Math.max(0, Math.min(1, (ex * dx + ey * dy) / L)) : 0;
      const d = (ex - u * dx) ** 2 + (ey - u * dy) ** 2;
      if (d > m) { m = d; k = i; }
    }
    if (k > 0) { keep[k] = 1; stack.push([a, k], [k, b]); }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[2 * i], p[2 * i + 1]);
  return out;
}
function pieces(multi, tols) {
  return multi.map(poly => {
    const rings = poly.map(r => r.flatMap(([lon, lat]) => toWorld([Math.abs(lon) > 179.99 ? Math.sign(lon) * 180.06 : lon, lat])));
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < rings[0].length; i += 2) {
      x0 = Math.min(x0, rings[0][i]); x1 = Math.max(x1, rings[0][i]); y0 = Math.min(y0, rings[0][i + 1]); y1 = Math.max(y1, rings[0][i + 1]);
    }
    const lod = tols.map(t => {
      const path = new Path2D();
      for (const r of rings) {
        const q = t ? thin(r, t) : r;
        if (q.length < 8) continue;
        path.moveTo(q[0], q[1]);
        for (let i = 2; i < q.length; i += 2) path.lineTo(q[i], q[i + 1]);
        path.closePath();
      }
      return path;
    });
    return {x0, x1, y0, y1, size: Math.max(x1 - x0, y1 - y0), lod};
  });
}
// Gaps between borders that do not quite meet look like tiny lakes; keep only real inland water.
const wide = r => { const x = d3.extent(r, p => p[0]), y = d3.extent(r, p => p[1]); return Math.max(x[1] - x[0], y[1] - y[0]) > 1.5; };
const polys = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;

export function createMap(canvas, world) {
  const ctx = canvas.getContext('2d', {alpha: false}), TOL = [5, 2, .7, 0];
  const land = pieces(topojson.merge(world.topo, world.topo.objects.c.geometries).coordinates.map(p => p.filter((r, i) => !i || wide(r))), TOL);
  const cam = {x: 0, y: 0, s: 1}, anchor = [0, 0];
  let w = 0, h = 0, dpr = 1, queued = false, tween = null, glide = null, lastMove = 0, settle = 0;
  const M = {
    cam, anchor, W, input: false, lines: [], tile: null, onframe: null, ongrab: null, onmoved: null, drift: false,
    minS: () => Math.max((h || 1) / 3.75 / U, w / W), maxS: 3,
    size() {
      w = canvas.clientWidth; h = canvas.clientHeight; dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); M.touch();
    },
    /** The pin tip: every camera position means "this point of the world is at the anchor". */
    setAnchor(x, y) { anchor[0] = x; anchor[1] = y; M.touch(); },
    set(x, y, s) { tween = glide = null; Object.assign(cam, {x, y, s}); M.touch(); },
    ll: () => toLL(cam.x, cam.y),
    screen(x, y) { return [anchor[0] + (x - cam.x) * cam.s, anchor[1] + (y - cam.y) * cam.s]; },
    zoomBy(f, at = anchor) {
      const s = Math.max(M.minS(), Math.min(M.maxS, cam.s * f)), k = 1 / cam.s - 1 / s;
      cam.x += (at[0] - anchor[0]) * k; cam.y += (at[1] - anchor[1]) * k; cam.s = s; M.touch();
    },
    pan(dx, dy) { cam.x -= dx / cam.s; cam.y -= dy / cam.s; M.touch(); },
    fly(x, y, s, ms) {
      glide = null;
      if (calm || !ms) { M.set(x, y, s); return Promise.resolve(); }
      x += Math.round((cam.x - x) / W) * W;
      const f = d3.interpolateZoom([cam.x, cam.y, w / cam.s], [x, y, w / s]);
      return new Promise(done => { tween = {f, ms, t0: performance.now(), done}; M.touch(); });
    },
    stop() { glide = null; tween = null; fingers.clear(); },
    countryTile(f) { return pieces(polys(f.geometry), TOL); },
    touch() { lastMove = performance.now(); if (!queued) { queued = true; requestAnimationFrame(frame); } },
  };

  let prev = 0;
  function frame(now) {
    queued = false;
    const dt = Math.min(50, now - prev); prev = now;
    if (tween) {
      const t = Math.min(1, Math.max(0, (now - tween.t0) / tween.ms)), [x, y, v] = tween.f(ease(t));
      Object.assign(cam, {x, y, s: w / v});
      if (t === 1) { const d = tween.done; tween = null; d(); } else M.touch();
    }
    if (glide) {
      const k = Math.exp(-dt / 190);
      M.pan(glide[0] * dt, glide[1] * dt); glide[0] *= k; glide[1] *= k;
      if (Math.hypot(...glide) < .015) { glide = null; M.ongrab?.(false); }
    }
    if (M.drift && !calm) { cam.x += dt * .02 / cam.s; M.touch(); }
    if (M.input) cam.y = Math.max(NORTH, Math.min(SOUTH, cam.y));
    const moving = now - lastMove < 90 && (tween || glide || fingers.size || M.drift);
    draw(moving);
    M.onframe?.(now);
    clearTimeout(settle);
    if (moving) settle = setTimeout(M.touch, 120);     // redraw once in full detail when still
  }

  // Little waves printed on the sea: they move with the map, so open water still shows motion.
  const wave = document.createElement('canvas'); wave.width = wave.height = 128;
  {
    const c = wave.getContext('2d'); c.strokeStyle = '#38b3cb'; c.lineWidth = 5; c.lineCap = 'round';
    for (const [x, y] of [[14, 32], [78, 96]]) { c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 9, y - 12, x + 18, y); c.quadraticCurveTo(x + 27, y - 12, x + 36, y); c.stroke(); }
  }
  const waves = ctx.createPattern(wave, 'repeat');
  // Printed specks on the land, for the same reason: far from any coast the map would look stuck.
  const speck = document.createElement('canvas'); speck.width = speck.height = 128;
  {
    const c = speck.getContext('2d'); c.fillStyle = LAND; c.fillRect(0, 0, 128, 128); c.fillStyle = '#f3b91f';
    for (const [x, y] of [[32, 32], [96, 96]]) { c.beginPath(); c.arc(x, y, 6.5, 0, 7); c.fill(); }
  }
  const specks = ctx.createPattern(speck, 'repeat');
  function sea() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = SEA; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const P = W / 64, o = Math.log2(P * cam.s / 76), f = o - Math.floor(o);         // 64 tiles round the world, so the seam is invisible
    for (const [step, alpha] of [[0, 1 - f], [1, f]]) {                     // two sizes cross-fade while zooming
      const tile = P / 2 ** (Math.floor(o) + step) * cam.s;
      const z = tile / 128 * dpr, ox = (anchor[0] - (cam.x * cam.s) % tile) * dpr, oy = (anchor[1] - (cam.y * cam.s) % tile) * dpr;
      waves.setTransform(new DOMMatrix([z, 0, 0, z, ox, oy]));
      ctx.globalAlpha = alpha; ctx.fillStyle = waves; ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.globalAlpha = 1;
  }
  function draw(moving) {
    if (!w) return;
    sea();
    const s = cam.s, x0 = cam.x - anchor[0] / s, x1 = x0 + w / s, y0 = cam.y - anchor[1] / s - 8 / s, y1 = y0 + (h + 16) / s;
    let L = TOL.findIndex(t => t * s <= (moving ? 1.7 : .8));
    const jobs = [];
    for (let k = Math.floor((x0 + W / 2) / W - .001); k <= Math.floor((x1 + W / 2) / W + .001); k++)
      for (const p of land) if (p.size * s > 2 && p.x1 + k * W > x0 && p.x0 + k * W < x1 && p.y1 > y0 && p.y0 < y1) jobs.push([p.lod[L], k]);
    const at = (k, dy) => ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (anchor[0] + (k * W - cam.x) * s), dpr * (anchor[1] + dy - cam.y * s));
    const pass = (list, dy, fill, line) => { for (const [p, k] of list) { at(k, dy); if (line) ctx.stroke(p); if (fill) ctx.fill(p, 'evenodd'); } };
    const thick = Math.min(7, 4 + s * 3);
    ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 5 / s;
    ctx.fillStyle = SIDE; pass(jobs, thick, false, true); pass(jobs, thick, true, false);
    pass(jobs, 0, false, true); 
    const cell = W / 64 / 2 ** Math.round(Math.log2(W / 64 * s / 76)) / 128;
    specks.setTransform(new DOMMatrix([cell, 0, 0, cell, 0, 0])); ctx.fillStyle = specks; pass(jobs, 0, true, false);

    if (M.tile) {                                                           // the answer's country, lifted off the board
      const k0 = Math.round((cam.x - M.tile.x) / W), t = [];
      for (const k of [k0 - 1, k0, k0 + 1]) for (const p of M.tile.parts) if (p.size * s > 1.5) t.push([p.lod[L], k]);
      const up = -8 * M.tile.up;
      ctx.fillStyle = '#ff9f1c'; pass(t, 0, true, true); pass(t, up, false, true); ctx.fillStyle = '#fff'; pass(t, up, true, false);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = 'round';
    for (const l of M.lines) {
      const k = Math.round((cam.x - l.home) / W) * W, n = l.f * (l.pts.length - 1), pts = l.pts.slice(0, Math.floor(n) + 1);
      if (n % 1) { const a = l.pts[Math.floor(n)], b = l.pts[Math.ceil(n)]; pts.push([a[0] + (b[0] - a[0]) * (n % 1), a[1] + (b[1] - a[1]) * (n % 1)]); }
      if (!l.f) continue;
      ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...M.screen(p[0] + k, p[1])));
      ctx.setLineDash([]); ctx.strokeStyle = INK; ctx.lineWidth = 13; ctx.stroke();
      ctx.strokeStyle = ['#e0213e', '#2b3fe0'][l.who]; ctx.lineWidth = 7.5; ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = l.who ? 4.5 : 2.6; ctx.setLineDash(l.who ? [.1, 13] : [9, 11]); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  // Touch, mouse and wheel. Pinch follows the fingers.
  const fingers = new Map(); let trail = [], tapAt = 0;
  const mid = () => { const v = [...fingers.values()]; return [v.reduce((a, p) => a + p[0], 0) / v.length, v.reduce((a, p) => a + p[1], 0) / v.length, v.length > 1 ? Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) : 0]; };
  canvas.addEventListener('pointerdown', e => {
    if (!M.input || fingers.size > 1) return;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    glide = null; tween = null; fingers.set(e.pointerId, [e.clientX, e.clientY]); trail = []; M.ongrab?.(true);
    M.start = [e.clientX, e.clientY, performance.now()];
  });
  canvas.addEventListener('pointermove', e => {
    if (!M.input || !fingers.has(e.pointerId)) return;
    const a = mid(); fingers.set(e.pointerId, [e.clientX, e.clientY]); const b = mid();
    if (a[2] && b[2]) M.zoomBy(b[2] / a[2], a);
    M.pan(b[0] - a[0], b[1] - a[1]); M.onmoved?.();
    trail.push([performance.now(), b[0] - a[0], b[1] - a[1]]); if (trail.length > 12) trail.shift();
  });
  const lift = e => {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size) { trail = []; return; }
    const now = performance.now(), t = trail.filter(p => now - p[0] < 90);
    if (e.type === 'pointerup' && now - M.start[2] < 260 && Math.hypot(e.clientX - M.start[0], e.clientY - M.start[1]) < 8) {
      if (now - tapAt < 320) { M.zoomBy(2, [e.clientX, e.clientY]); M.onmoved?.(); tapAt = 0; } else tapAt = now;
    }
    if (t.length > 2 && !calm) {
      const v = [t.reduce((a, p) => a + p[1], 0) / 90, t.reduce((a, p) => a + p[2], 0) / 90];
      if (Math.hypot(...v) > .12) { glide = v; M.touch(); return; }
    }
    M.ongrab?.(false); M.touch();
  };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); if (!M.input) return;
    glide = null; M.zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? .012 : .004)), [e.clientX, e.clientY]); M.onmoved?.();
  }, {passive: false});
  for (const g of ['gesturestart', 'gesturechange', 'touchmove']) canvas.addEventListener(g, e => e.preventDefault(), {passive: false});
  return M;
}

/** Shortest way over the globe from `from` to `to`, in world units, without jumping at the date line. Ends exactly at `to`. */
export function route(from, to, n = 96) {
  const f = d3.geoInterpolate(to, from), out = []; let last = to[0];
  for (let i = 0; i <= n; i++) {
    let [lon, lat] = f(i / n); if (!i) [lon, lat] = to; if (i === n) [lon, lat] = from;
    lon += Math.round((last - lon) / 360) * 360; last = lon;
    out.push(toWorld([lon, Math.max(-86, Math.min(86, lat))]));
  }
  return out.reverse();
}
