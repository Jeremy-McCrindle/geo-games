import {load, km, pick} from '../shared/kit.js';
import {Round, dot} from './rules.js';
import {Chart, balloon, capRegion, edgeY, mercY, latOf, TAU, RAD, TOP, BOT, INK, WARM, COLD, PAPER, DPR} from './chart.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const wrap = x => ((x + Math.PI) % TAU + TAU) % TAU - Math.PI;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const HALVER = 9.4;       // average turns of a player who halves every time, from a scripted run of every answer
const FRAME = 11;         // width of the graduated border

const data = await load();
const chart = new Chart(data);
const capitals = data.countries.map(c => ({id: c.id, name: c.cap[0], country: c.name, at: [c.cap[1], c.cap[2]], X: c.cap[1] * RAD, Y: mercY(c.cap[2])}));
const pool = data.countries.filter(c => !c.tiny && c.pop > 3e6 && c.id !== 'ISR' && c.id !== 'PSE');

const map = $('map'), ctx = map.getContext('2d', {alpha: false}), inset = $('inset'), ictx = inset.getContext('2d');
let W = 0, H = 0, kMin = 100, kMax = 1500;
const view = {x: 0, y: .4, k: 0};
let round, seed, aim = null, anim = null, flight = null, cam = null, glide = null, ending = 0, reveal = null, asking = false, dirty = true;
const frames = []; let last = 0;

/* ---------- view ---------- */
const sx = X => wrap(X - view.x) * view.k + W / 2, sy = Y => (view.y - Y) * view.k + H / 2;
const toWorld = (px, py) => [wrap(view.x + (px - W / 2) / view.k), view.y - (py - H / 2) / view.k];
const lonlat = ([X, Y]) => [X / RAD, latOf(clamp(Y, BOT, TOP))];
/** Every place on screen where a world point shows, since a wide chart repeats. */
const spots = (X, Y) => {
  const w = TAU * view.k, y = sy(Y), out = [];
  for (let x = sx(X) - Math.ceil(W / w) * w; x < W + 40; x += w) if (x > -40) out.push([x, y]);
  return out;
};
function hold() {
  view.k = clamp(view.k, kMin, kMax);
  const f = (H / 2 - FRAME) / view.k;
  view.y = TOP - BOT <= 2 * f ? (TOP + BOT) / 2 : clamp(view.y, BOT + f, TOP - f);
  view.x = wrap(view.x);
  dirty = true;
}
function zoomAt(px, py, k) {
  const [X, Y] = toWorld(px, py);
  view.k = clamp(k, kMin, kMax);
  view.x = X - (px - W / 2) / view.k; view.y = Y + (py - H / 2) / view.k;
  hold();
}
function moveTo(x, y, k, ms = 750) {
  glide = null;
  const to = {x: view.x + wrap(x - view.x), y, k: clamp(k, kMin, kMax)};
  if (calm.matches || !ms) { Object.assign(view, to); hold(); return; }
  cam = {from: {...view}, to, t0: performance.now(), ms}; dirty = true;
}
/** Frame a set of points, going round the world the short way. */
function fit(points, most = kMax, ms) {
  if (!points.length) return;
  const xs = points.map(p => p.X).sort((a, b) => a - b), ys = points.map(p => p.Y);
  let gap = xs[0] + TAU - xs.at(-1), start = 0;
  for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > gap) { gap = xs[i] - xs[i - 1]; start = i; }
  const span = TAU - gap, y0 = Math.min(...ys), y1 = Math.max(...ys);
  moveTo(xs[start] + span / 2, (y0 + y1) / 2, Math.min(most, (W - 110) / Math.max(span, .001), (H - 150) / Math.max(y1 - y0, .001)), ms);
}
function resize() {
  const r = map.getBoundingClientRect();
  if (!r.width || (r.width === W && r.height === H)) return;
  const first = !W, was = kMin;
  W = r.width; H = r.height;
  map.width = Math.round(W * DPR); map.height = Math.round(H * DPR);
  kMin = Math.max((H - 2 * FRAME) / (TOP - BOT), W / TAU * .8); kMax = Math.max(1700, kMin * 9);
  view.k = first ? kMin : view.k * kMin / was;
  const b = inset.getBoundingClientRect();
  if (b.width) { inset.width = Math.round(b.width * DPR); inset.height = Math.round(b.height * DPR); }
  insetKey = ''; buffers = base = null; hold();
}
new ResizeObserver(resize).observe(map);

/* ---------- cached drawings of the chart and the fog ---------- */
let buffers = null, base = null, movedAt = 0;     // base: the whole world, kept under a zoomed-in drawing
function box() {
  const k = view.k, full = {w: TAU * k, h: (TOP - BOT) * k};
  if (full.w * full.h * DPR * DPR < 9.5e6) {
    const cw = Math.round(full.w * DPR), kk = cw / DPR / TAU;       // whole pixels round the world, so the ends meet
    return {x0: -Math.PI, y0: TOP, k: kk, w: cw / DPR, h: Math.ceil((TOP - BOT) * kk), whole: true, for: k};
  }
  const w = Math.ceil(Math.min(W * 2, full.w)), h = Math.ceil(Math.min(H * 1.6, full.h));
  return {x0: view.x - w / 2 / k, y0: Math.min(TOP, view.y + h / 2 / k), k, w, h, whole: false, for: k};
}
function layer(b, draw, old) {
  const c = old || document.createElement('canvas'), w = Math.round(b.w * DPR), h = Math.round(b.h * DPR);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const g = c.getContext('2d');
  g.setTransform(DPR, 0, 0, DPR, 0, 0); draw(g);
  return c;
}
function covers(b) {
  if (b.whole) return true;
  const dx = wrap(view.x - b.x0 - b.w / 2 / b.k), hw = W / 2 / view.k, hh = H / 2 / view.k;
  return Math.abs(dx) + hw <= b.w / 2 / b.k + 1e-6 && Math.min(TOP, view.y + hh) <= b.y0 + 1e-6 && Math.max(BOT, view.y - hh) >= b.y0 - b.h / b.k - 1e-6;
}
function refresh(moving) {
  const b = buffers?.box, ratio = b ? view.k / b.for : 0;
  if (!b || (!moving && (!covers(b) || ratio !== 1)) || (!base && !b.whole && !covers(b))) {
    const nb = box();
    if (b?.whole && !nb.whole) { base = buffers; buffers = null; }
    if (nb.whole && base) { buffers = base; base = null; }
    const o = buffers || {};
    buffers = {box: nb, chart: layer(nb, g => chart.paint(g, nb), o.chart), fogs: new Map(), spare: [...(o.fogs?.values() || []), ...(o.spare || [])]};
  }
}
/** The base shows wherever a quick pan or pinch outruns the sharp drawing. */
function underlay(moving) {
  if (!base) return;
  const n = round.cuts.length, outrun = !covers(buffers.box);
  if (base.n !== n && !moving && !anim) { base.fog = layer(base.box, g => chart.paintFog(g, base.box, round.cuts), base.fog); base.n = n; }
  if (outrun) { blit(base.chart, base.box); if (n && base.n === n && !round.over) blit(base.fog, base.box); }
}
function fogLayer(n) {
  if (!buffers.fogs.has(n)) {
    for (const key of buffers.fogs.keys()) if (key < n - 1) { buffers.spare.push(buffers.fogs.get(key)); buffers.fogs.delete(key); }
    buffers.fogs.set(n, layer(buffers.box, g => chart.paintFog(g, buffers.box, round.cuts.slice(0, n)), buffers.spare.pop()));
  }
  return buffers.fogs.get(n);
}
function blit(c, b = buffers.box) {
  const s = view.k / b.k, w = b.w * s, h = b.h * s, y = Math.round(sy(b.y0) * DPR) / DPR;
  const snap = Math.abs(s - 1) < .002, full = TAU * view.k;
  let x = (b.x0 - view.x) * view.k + W / 2;
  if (b.whole) { x = x % full; if (x > 0) x -= full; for (; x < W; x += snap ? b.w : full) ctx.drawImage(c, Math.round(x * DPR) / DPR, y, snap ? b.w : w + .6, snap ? b.h : h); }
  else { x = wrap(b.x0 + b.w / 2 / b.k - view.x) * view.k + W / 2 - w / 2; ctx.drawImage(c, Math.round(x * DPR) / DPR, y, snap ? b.w : w, snap ? b.h : h); }
}

/* ---------- drawing a frame ---------- */
function clipTo(polys) {
  const w = TAU * view.k;
  ctx.beginPath();
  for (let o = (-Math.PI - view.x) * view.k + W / 2; o > -w; o -= w) var from = o;
  for (let o = from ?? 0; o < W; o += w) for (const p of polys) { p.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](o + (q[0] + Math.PI) * view.k, sy(q[1]))); ctx.closePath(); }
  ctx.clip();
}
function lamp(x, y, r, glow) {
  ctx.fillStyle = `rgba(255,190,30,${.3 * glow})`; ctx.beginPath(); ctx.arc(x, y, r * 2.3, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffc52e'; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
}
function pathArc(a, b, n = 48) {            // great circle from one [lon, lat] to another, as screen lines
  const f = d3.geoInterpolate(a, b); let px = null;
  for (let i = 0; i <= n; i++) { const p = f(i / n), x = sx(p[0] * RAD), y = sy(mercY(p[1])); ctx[px !== null && Math.abs(x - px) < TAU * view.k / 2 ? 'lineTo' : 'moveTo'](x, y); px = x; }
}
function draw(now) {
  const moving = !!(cam || glide || now - movedAt < 130);
  refresh(moving);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  underlay(moving);
  blit(buffers.chart);

  // Fog: what lay there before, then the new bank inside its advancing front.
  const n = round.cuts.length;
  let limit = -1;
  ctx.globalAlpha = 1 - ending;
  if (n && ending < 1) {
    if (anim?.fog) {
      const t = clamp((now - anim.t0 - anim.wait) / anim.ms, 0, 1), th = (1 - (1 - t) ** 2.2) * Math.PI / 2;
      limit = Math.cos(th);
      if (n > 1) blit(fogLayer(n - 1));
      const fresh = fogLayer(n);
      if (t > 0) {
        const cap = capRegion(anim.unit, limit, view.k), older = round.cuts.slice(0, -1);
        ctx.save(); clipTo(cap); blit(fresh); ctx.restore();
        if (t < .985) chart.front(ctx, cap, spots, view.k, (X, Y) => { const c = Math.cos(Math.atan(Math.sinh(Y))), p = [c * Math.cos(X), c * Math.sin(X), Math.tanh(Y)]; return !older.some(q => dot(q, p) > 0); });
      }
    } else blit(fogLayer(n));
  }
  ctx.globalAlpha = 1;

  // Capitals.
  const zoom = clamp(Math.log2(view.k / 140), 0, 3), few = round.lit.length <= 12, r = 2.7 + zoom * .8 + (few ? 1.3 : 0);
  let shining = 0;
  const lit = [];
  for (const c of round.caps) {
    const on = c.lit || (anim?.fog && anim.drowned.has(c.id) && dot(c.v, anim.unit) < limit);
    if (on) { shining++; lit.push(c); continue; }
    if (ending) continue;
    ctx.strokeStyle = INK; ctx.globalAlpha = .5; ctx.lineWidth = 1;
    for (const [x, y] of spots(c.X, c.Y)) { ctx.beginPath(); ctx.arc(x, y, Math.max(1.7, r * .55), 0, TAU); ctx.stroke(); }
  }
  ctx.globalAlpha = 1 - ending;
  if (ending < 1) for (const c of lit) for (const [x, y] of spots(c.X, c.Y)) lamp(x, y, r, few ? 1.5 : 1);
  ctx.globalAlpha = 1;
  if (!round.over) setCount(shining);

  marks(now);
  if (aim && !round.over) drawAim();
  if (flight) {
    const t = clamp((now - flight.t0) / flight.ms, 0, 1), e = t * t * (3 - 2 * t), p = flight.path(e);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.setLineDash([5, 4]); ctx.beginPath(); pathArc(flight.from, p); ctx.stroke(); ctx.setLineDash([]);
    for (const [x, y] of spots(p[0] * RAD, mercY(clamp(p[1], -56, 77)))) balloon(ctx, x, y - Math.sin(t * Math.PI) * 26, .8);
    dirty = true;
  }
  if (anim) burst(now);
  border();
  drawInset();
}
function marks() {
  const P = round.probes, n = P.length - (flight ? 1 : 0);
  if (round.over) {
    ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.setLineDash([5, 4]); ctx.beginPath();
    for (let i = 1; i < P.length; i++) pathArc(P[i - 1].at, P[i].at);
    ctx.stroke(); ctx.setLineDash([]);
  }
  for (let i = 0; i < n; i++) {
    const p = P[i], now = i === n - 1, s = now ? 11 : 8;
    ctx.globalAlpha = now || round.over ? 1 : .72;
    for (const [x, y] of spots(p.at[0] * RAD, mercY(p.at[1]))) {
      if (now && !round.over && !aim) balloon(ctx, x, y - 7, .62);
      ctx.fillStyle = p.word === 'warmer' ? WARM : p.word === 'colder' ? COLD : INK; ctx.strokeStyle = PAPER; ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (p.word === 'colder') { ctx.moveTo(x, y - s * 1.3); ctx.lineTo(x + s * 1.3, y); ctx.lineTo(x, y + s * 1.3); ctx.lineTo(x - s * 1.3, y); ctx.closePath(); } else ctx.arc(x, y, s, 0, TAU);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff8e6'; ctx.font = `600 ${now ? 13 : 10}px Baskerville, Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(i + 1, x, y + .5); ctx.textBaseline = 'alphabetic';
    }
  }
  ctx.globalAlpha = 1;
  if (reveal) {
    const a = round.answer, t = clamp((performance.now() - reveal) / 1300, 0, 1), e = 1 - (1 - t) ** 3;
    if (t < 1) dirty = true;
    for (const [x, y] of spots(a.X, a.Y)) {
      ctx.strokeStyle = round.over === 'found' ? WARM : COLD;
      for (let i = 0; i < 48; i++) {
        const q = i * TAU / 48, r0 = 17, r1 = 17 + e * (i % 2 ? 20 : i % 4 ? 32 : 50);
        ctx.lineWidth = i % 2 ? .9 : 1.7; ctx.beginPath(); ctx.moveTo(x + Math.cos(q) * r0, y + Math.sin(q) * r0); ctx.lineTo(x + Math.cos(q) * r1, y + Math.sin(q) * r1); ctx.stroke();
      }
      lamp(x, y, 8, 0);
      ctx.font = 'italic 27px "Hoefler Text", Baskerville, Georgia, serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      ctx.strokeStyle = PAPER; ctx.lineWidth = 7; ctx.fillStyle = INK; ctx.strokeText(a.name, x, y + 92); ctx.fillText(a.name, x, y + 92);
    }
  }
}
function drawAim() {
  const at = lonlat([aim.X, aim.Y]), n = round.cut(at);
  if (n) {                                          // where the chart would be cut
    ctx.strokeStyle = PAPER; ctx.lineWidth = 5; ctx.globalAlpha = .75;
    const line = () => { ctx.beginPath(); let pen = false; for (let px = -4; px <= W + 4; px += 2) { const y = clamp(sy(edgeY(n, view.x + (px - W / 2) / view.k)), -30, H + 30); ctx[pen ? 'lineTo' : 'moveTo'](px, y); pen = true; } ctx.stroke(); };
    line(); ctx.globalAlpha = 1; ctx.strokeStyle = WARM; ctx.lineWidth = 2; ctx.setLineDash([9, 5]); line(); ctx.setLineDash([]);
  }
  for (const [x, y] of spots(aim.X, aim.Y)) {
    ctx.lineWidth = 4.5; ctx.strokeStyle = PAPER;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath(); ctx.arc(x, y, 11, 0, TAU);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1]]) { ctx.moveTo(x + a * 6, y + b * 6); ctx.lineTo(x + a * 19, y + b * 19); }
      ctx.stroke(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK;
    }
    if (aim.cap) lamp(x, y, 5, 0); else { ctx.fillStyle = WARM; ctx.beginPath(); ctx.arc(x, y, 2, 0, TAU); ctx.fill(); }
    balloon(ctx, x, y - 8, aim.held ? 1.08 : .9);
    if (aim.cap) {
      ctx.font = 'italic 21px "Hoefler Text", Baskerville, Georgia, serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      const tx = clamp(x, FRAME + 8 + ctx.measureText(aim.cap.name).width / 2, W - FRAME - 8 - ctx.measureText(aim.cap.name).width / 2);
      ctx.strokeStyle = PAPER; ctx.lineWidth = 6; ctx.strokeText(aim.cap.name, tx, y + 38); ctx.fillStyle = INK; ctx.fillText(aim.cap.name, tx, y + 38);
    }
  }
}
/** The verdict on the chart: a sun of engraved rays, or a star of frost. */
function burst(now) {
  const t = (now - anim.t0) / 1500, p = round.last;
  if (t < 0 || t > 1 || p.word === 'first') return;
  const e = 1 - (1 - t) ** 3, R = Math.max(W, H) * .42;
  ctx.globalAlpha = Math.min(1, (1 - t) * 2);
  for (const [x, y] of spots(p.at[0] * RAD, mercY(p.at[1]))) {
    if (p.word === 'warmer') {
      ctx.strokeStyle = WARM;
      for (let i = 0; i < 72; i++) {
        const a = i * TAU / 72, r0 = 18 + e * R * .32, r1 = r0 + Math.sin(Math.min(1, t * 1.3) * Math.PI) * R * (i % 2 ? .22 : i % 4 ? .42 : .66);
        ctx.lineWidth = i % 2 ? 1 : 2.3; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); ctx.stroke();
      }
    } else {
      ctx.strokeStyle = COLD; ctx.lineCap = 'round';
      const len = 20 + e * R * .62;
      for (let i = 0; i < 6; i++) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(i * TAU / 6 + .26); ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, -len); ctx.stroke(); ctx.lineWidth = 1.4; ctx.beginPath();
        for (let q = 34; q < len; q += 19) { const b = Math.min(38, (len - q) * .62); ctx.moveTo(-b * .85, -q - b * .55); ctx.lineTo(0, -q); ctx.lineTo(b * .85, -q - b * .55); }
        ctx.stroke(); ctx.restore();
      }
      ctx.lineCap = 'butt';
    }
  }
  ctx.globalAlpha = 1;
}
/** The graduated frame of a sea chart. Its marks move with the view. */
function border() {
  const F = FRAME, step = view.k > 900 ? 1 : view.k > 330 ? 5 : 10, flash = anim && round.last.word !== 'first' ? (round.last.word === 'warmer' ? WARM : COLD) : INK;
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, F); ctx.fillRect(0, H - F, W, F); ctx.fillRect(0, 0, F, H); ctx.fillRect(W - F, 0, F, H);
  ctx.fillStyle = flash;
  const X0 = (view.x - W / 2 / view.k) / RAD;
  for (let l = Math.floor(X0 / step / 2) * step * 2; ; l += step * 2) {
    const x = (l * RAD - view.x) * view.k + W / 2; if (x > W - F) break;
    const a = Math.max(F, x), b = Math.min(W - F, x + step * RAD * view.k);
    if (b > a) { ctx.fillRect(a, 3, b - a, F - 6); ctx.fillRect(a, H - F + 3, b - a, F - 6); }
  }
  for (let l = -80; l < 80; l += step * 2) {
    const a = Math.min(H - F, sy(mercY(l))), b = Math.max(F, sy(mercY(l + step)));
    if (a > b) { ctx.fillRect(3, b, F - 6, a - b); ctx.fillRect(W - F + 3, b, F - 6, a - b); }
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.strokeRect(2.5, 2.5, W - 5, H - 5); ctx.lineWidth = 1.6; ctx.strokeRect(F - .5, F - .5, W - 2 * F + 1, H - 2 * F + 1);
}

/* ---------- the inset: whole world, fog, and where you are looking ---------- */
let insetKey = '', insetBase = null;
const insetBox = () => { const w = inset.width / DPR, k = w / TAU; return {x0: -Math.PI, y0: (TOP + BOT) / 2 + inset.height / DPR / 2 / k, k, w, h: inset.height / DPR}; };
function drawInset() {
  if (!inset.width || !inset.offsetWidth) return;
  const b = insetBox(), key = [round.cuts.length, round.lit.length, !!anim, inset.width, round.over, seed].join();
  if (key !== insetKey) {
    insetKey = key;
    insetBase = layer(b, g => {
      g.fillStyle = '#e4e8dc'; g.fillRect(0, 0, b.w, b.h);
      for (const r of chart.levels[0].rings) for (const {pts} of r) { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo']((p[0] - b.x0) * b.k, (b.y0 - p[1]) * b.k)); g.fillStyle = '#cdbf9b'; g.fill(); }
      if (round.cuts.length && !round.over) { const f = layer(b, q => chart.paintFog(q, b, round.cuts, 'rgba(52,60,78,.72)')); g.drawImage(f, 0, 0, b.w, b.h); }
      if (!round.over) for (const c of round.lit) { g.fillStyle = '#ffc52e'; g.strokeStyle = INK; g.lineWidth = .5; g.beginPath(); g.arc((c.X - b.x0) * b.k, (b.y0 - c.Y) * b.k, b.w > 200 ? 2.3 : 1.6, 0, TAU); g.fill(); g.stroke(); }
    }, insetBase);
  }
  ictx.setTransform(DPR, 0, 0, DPR, 0, 0); ictx.drawImage(insetBase, 0, 0, b.w, b.h);
  const w = Math.min(W / view.k, TAU) * b.k, h = H / view.k * b.k, x = (view.x - b.x0) * b.k - w / 2, y = (b.y0 - view.y) * b.k - h / 2;
  ictx.strokeStyle = WARM; ictx.lineWidth = 1.6;
  for (const o of [-b.w, 0, b.w]) ictx.strokeRect(x + o, Math.max(1, y), w, Math.min(b.h - 2, h));
}

/* ---------- the loop: one drawing a frame, and none when nothing changes ---------- */
let settleTimer = 0;
function tick(now) {
  if (cam) {
    const t = clamp((now - cam.t0) / cam.ms, 0, 1), e = t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    view.k = Math.exp(lerp(Math.log(cam.from.k), Math.log(cam.to.k), e));
    view.x = lerp(cam.from.x, cam.to.x, e); view.y = lerp(cam.from.y, cam.to.y, e);
    if (t === 1) cam = null;
    hold(); movedAt = now;
  }
  if (glide) {
    view.x -= glide.vx * 16 / view.k; view.y += glide.vy * 16 / view.k; glide.vx *= .94; glide.vy *= .94;
    if (Math.hypot(glide.vx, glide.vy) < .02) glide = null;
    hold(); movedAt = now;
  }
  if (flight && now - flight.t0 >= flight.ms) { flight = null; land(); }
  if (anim) { dirty = true; if (now - anim.t0 > 1650) settle(); }
  if (round?.over && ending < 1) { ending = calm.matches ? 1 : Math.min(1, ending + .022); dirty = true; }
  if (dirty && W && round) {
    dirty = false; const a = performance.now(); draw(now);
    frames.push([now - last, performance.now() - a]); if (frames.length > 400) frames.shift();
    if (!cam && !glide && (buffers.box.for !== view.k || !covers(buffers.box) || (base && base.n !== round.cuts.length))) { clearTimeout(settleTimer); settleTimer = setTimeout(() => dirty = true, 140); }
  }
  last = now;
  requestAnimationFrame(tick);
}

/* ---------- turns ---------- */
const place = ([x, y]) => `${Math.abs(y).toFixed(0)}° ${y < 0 ? 'S' : 'N'}, ${Math.abs(x).toFixed(0)}° ${x < 0 ? 'W' : 'E'}`;
const full = c => c.id === 'VAT' || c.name === c.country ? `<b>${c.name}</b>` : `<b>${c.name}</b>, ${c.country}`;
const say = html => { if ($('say').innerHTML !== html) $('say').innerHTML = html; };
let shown = -1;
function setCount(n) { if (n === shown) return; shown = n; $('count').textContent = n; $('countword').textContent = n === 1 ? 'capital left' : 'capitals left'; }
function buttons(...list) {
  const key = list.map(b => b[0] + b[1]).join('|');
  if ($('acts').dataset.key === key) { [...$('acts').children].forEach((el, i) => el.onclick = list[i][2]); return; }
  $('acts').dataset.key = key;
  $('acts').replaceChildren(...list.map(([label, cls, fn]) => Object.assign(document.createElement('button'), {className: 'act ' + cls, textContent: label, onclick: fn, disabled: !fn})));
}
/** Another lit capital so close that a finger cannot tell the two apart. */
const near = (X, Y, r) => round.lit.map(c => [Math.hypot(wrap(c.X - X), c.Y - Y) * view.k, c]).filter(q => q[0] <= r).sort((a, b) => a[0] - b[0]).map(q => q[1]);
function update() {
  dirty = true;
  if (round.over) return;
  if (asking) {
    say('Give up and show the hidden capital?');
    return buttons(['Keep looking', '', resume], ['Give up', 'main', giveUp]);
  }
  if (aim) {
    const twin = aim.cap && near(aim.X, aim.Y, 13).find(c => c !== aim.cap);
    if (aim.cap) {
      say(full(aim.cap) + '<br>' + (twin ? `Tap it again for ${twin.name}.` : `Tap ${round.turns.length + 1}. A wrong “It’s here” costs a tap.`));
      buttons([round.last && !round.cut(aim.cap.at) ? 'Balloon is here' : 'Send balloon', '', round.last && !round.cut(aim.cap.at) ? null : send], ['It’s here', 'here', guess]);
    } else {
      say(`Tap ${round.turns.length + 1}: ${place(lonlat([aim.X, aim.Y]))}.<br>` + (round.last ? 'One side of the dashed line will fog over.' : 'Drag to adjust, then send.'));
      buttons(['Send the balloon', 'main', round.last && !round.cut(lonlat([aim.X, aim.Y])) ? null : send]);
    }
    return;
  }
  buttons(['Tap the chart to aim', '', null]);
}
function resume() { asking = false; update(); if (!aim) say(verdictText()); }
function verdictText() {
  const n = round.probes.length, p = round.last;
  if (!p) return 'Find the hidden capital. Each balloon you send lands <b>warmer</b> (nearer to it) or <b>colder</b> than your last.';
  if (p.word === 'first') return '<b>Your first balloon has nothing to compare with.</b> Send a second to hear warmer or colder.';
  const left = round.lit.length === 1 ? ' Only one light is left. Tap it.' : '';
  return p.word === 'warmer' ? `<span class="w">Warmer.</span> The capital is nearer to ${n} than to ${n - 1}.${left}` : `<span class="c">Colder.</span> The capital is nearer to ${n - 1} than to ${n}.${left}`;
}
function log() {
  $('log').replaceChildren(...round.entries.slice().reverse().map(([n, mark, cls, where, a]) => {
    const li = document.createElement('li');
    for (const [t, c] of [[n, ''], [mark, cls], [where, '']]) { const s = document.createElement('span'); s.textContent = t; s.className = c; li.append(s); }
    li.children[2].textContent = `${where} · ${a} left`;
    return li;
  }));
}
function setAim(X, Y, cap = null, held = false) {
  asking = false; aim = cap ? {X: cap.X, Y: cap.Y, cap, held} : {X: wrap(X), Y: clamp(Y, BOT, TOP), cap: null, held};
  update();
}
function send() {
  if (!aim || round.over) return;
  settle();
  const from = round.last?.at, at = aim.cap ? aim.cap.at : lonlat([aim.X, aim.Y]), was = new Set(round.lit.map(c => c.id));
  const p = round.send(at);
  if (!p) return;
  round.entries.push([round.turns.length, {first: 'First', warmer: 'Warmer ▲', colder: 'Colder ▼'}[p.word], {warmer: 'w', colder: 'c'}[p.word] || '', place(at), p.after]);
  round.drowned = new Set([...was].filter(id => !round.caps.find(c => c.id === id).lit));
  aim = null; update();
  const go = from || [at[0] - 14, clamp(at[1] + 12, -50, 74)];
  if (calm.matches) land();
  else {
    // Hold the old state on the chart until the balloon arrives.
    flight = {from: go, path: d3.geoInterpolate(go, at), t0: performance.now(), ms: from ? 620 : 480};
    if (p.fog) anim = {fog: true, drowned: round.drowned, unit: unit(p.fog), t0: performance.now() + flight.ms, wait: 260, ms: 1150};
    say(from ? 'The balloon is on its way…' : 'Up it goes…');
  }
}
const unit = n => { const l = Math.hypot(...n); return n.map(x => x / l); };
function land() {
  const p = round.last;
  if (p.word !== 'first') {
    const v = $('verdict');
    v.className = p.word;
    v.replaceChildren(...[...(p.word === 'warmer' ? 'Warmer' : 'Colder')].map((ch, i) => { const s = document.createElement('span'); s.textContent = ch; s.style.setProperty('--i', i); return s; }));
  }
  say(verdictText()); log(); dirty = true;
  if (!anim) after();
}
/** Finish whatever is still moving, so a quick player never waits. */
function settle() {
  if (flight) { flight = null; land(); }
  if (anim) { anim = null; after(); }
}
function after() {
  dirty = true;
  if (aim || pointers.size || cam || round.over) return;
  const seen = round.lit.some(c => { const x = sx(c.X), y = sy(c.Y); return x > 24 && x < W - 24 && y > 24 && y < H - 24; });
  if (!seen) fit(round.lit, kMin * 4);
}
function guess() {
  const c = aim?.cap;
  if (!c || !c.lit || round.over) return;
  settle(); aim = null;
  if (round.guess(c)) return finish();
  round.entries.push([round.turns.length, 'Not here', '', c.name, round.lit.length]); log();
  update(); say(`<b>Not ${c.name}.</b> That light is out.`); after();
}
function giveUp() { settle(); asking = false; aim = null; round.giveUp(); finish(); }
function finish() {
  const a = round.answer, won = round.over === 'found', n = round.turns.length, taps = `${n} tap${n === 1 ? '' : 's'}`;
  $('verdict').replaceChildren();
  if (won) { round.entries.push([n, 'Found', 'w', a.name, 1]); log(); }
  document.body.classList.add('over');
  $('count').textContent = won ? taps.split(' ')[0] : '?'; $('countword').textContent = won ? taps.split(' ')[1] : 'given up'; shown = -1;
  const falls = round.counts.filter((c, i, l) => c !== l[i - 1]);
  if (won && falls.at(-1) > 1) falls.push(1);
  say(`<strong>${won ? 'Found' : 'It was'}: ${a.name}</strong>${a.name === a.country ? '' : a.country + '. '}${won ? `You took ${taps}.` : `You sent ${round.probes.length} balloon${round.probes.length === 1 ? '' : 's'}.`}`
    + (falls.length < 2 ? '' : `<span id="fall" aria-label="Capitals left after each tap">${falls.join('<i>›</i>')}</span>`) + `<em>Halving the lights every time takes about ${HALVER.toFixed(0)} taps.</em>`);
  buttons(['Share', '', share], ['Play another', 'main', () => start(Math.random().toString(36).slice(2, 8))]);
  reveal = performance.now(); ending = 0; dirty = true;
  requestAnimationFrame(() => { resize(); moveTo(a.X, a.Y - 18 / (kMin * 2.6), kMin * 2.6, 1200); });
}
async function share() {
  const icon = {first: '🎈', warmer: '🔥', colder: '❄️', wrong: '✖️', found: '📍'}, n = round.turns.length;
  const url = location.origin + location.pathname + (seed === undefined ? '' : '?seed=' + encodeURIComponent(seed));
  const text = `Find the hidden capital${seed === undefined ? ', ' + new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'long'}) : ''}\n${round.over === 'found' ? `Found in ${n} tap${n === 1 ? '' : 's'}` : 'Lost in the fog'}\n${round.turns.map(t => icon[t]).join('')}\n${url}`;
  try {
    if (navigator.share) await navigator.share({text});
    else { await navigator.clipboard.writeText(text); const b = $('acts').firstChild; b.textContent = 'Copied'; setTimeout(() => { if (b.textContent === 'Copied') b.textContent = 'Share'; }, 1600); }
  } catch (e) { if (e.name !== 'AbortError') $('acts').firstChild.textContent = 'Could not share'; }
}
function start(s) {
  seed = s;
  round = new Round(capitals, (s === undefined ? pick(pool, 'fog') : pick(pool, 'fog', s)).id);
  round.entries = [];
  chart.clearings.clear(); if (buffers) { buffers.spare.push(...buffers.fogs.values()); buffers.fogs.clear(); } if (base) base.n = -1;
  aim = anim = flight = cam = glide = reveal = null; ending = 0; asking = false; shown = -1;
  document.body.classList.remove('over'); $('verdict').replaceChildren();
  say(verdictText()); log(); update();
  resize(); moveTo(8 * RAD, .5, kMin, W && view.k > kMin * 1.05 ? 800 : 0);
}

/* ---------- hands on the chart ---------- */
const pointers = new Map(); let g0 = null;
const at = e => { const r = map.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
map.addEventListener('pointerdown', e => {
  if (e.button) return;
  map.setPointerCapture(e.pointerId); cam = glide = null;
  const p = at(e); pointers.set(e.pointerId, p); dirty = true;
  if (pointers.size === 1) {
    const grab = aim && !round.over && spots(aim.X, aim.Y).some(([x, y]) => Math.hypot(p[0] - x, p[1] - y) < 34 || (Math.abs(p[0] - x) < 26 && p[1] < y && p[1] > y - 72));
    g0 = {mode: 'tap', p, prev: p, t: performance.now(), grab, touch: e.pointerType !== 'mouse', vx: 0, vy: 0, vt: performance.now()};
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    if (aim) aim.held = false;
    g0 = {mode: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: view.k, w: toWorld((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)};
  }
});
map.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId) || !g0) return;
  const p = at(e); pointers.set(e.pointerId, p); movedAt = performance.now();
  if (g0.mode === 'pinch') {
    if (pointers.size < 2) return;
    const [a, b] = [...pointers.values()], cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
    view.k = clamp(g0.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / g0.d, kMin, kMax);
    view.x = g0.w[0] - (cx - W / 2) / view.k; view.y = g0.w[1] + (cy - H / 2) / view.k; hold();
    return;
  }
  if (g0.mode === 'tap' && Math.hypot(p[0] - g0.p[0], p[1] - g0.p[1]) > 8) {
    g0.mode = g0.grab ? 'aim' : 'pan';
    if (g0.grab) { const [ax, ay] = spots(aim.X, aim.Y).sort((a, b) => Math.abs(a[0] - p[0]) - Math.abs(b[0] - p[0]))[0]; g0.off = [ax - g0.p[0], Math.min(ay - g0.p[1], g0.touch ? -46 : 99)]; }
    g0.prev = p;
  }
  if (g0.mode === 'pan') {
    const dx = p[0] - g0.prev[0], dy = p[1] - g0.prev[1], now = performance.now(), dt = Math.max(4, now - g0.vt);
    view.x -= dx / view.k; view.y += dy / view.k; hold();
    g0.vx = lerp(g0.vx, dx / dt, .4); g0.vy = lerp(g0.vy, dy / dt, .4); g0.vt = now; g0.prev = p;
  } else if (g0.mode === 'aim') {                    // the spot rides above the finger, so the finger never hides it
    const [X, Y] = toWorld(clamp(p[0] + g0.off[0], FRAME, W - FRAME), clamp(p[1] + g0.off[1], FRAME, H - FRAME));
    setAim(X, Y, near(X, Y, 8)[0], true);
  }
});
function up(e) {
  if (!pointers.delete(e.pointerId)) return;
  dirty = true; movedAt = performance.now();
  if (!g0) return;
  if (g0.mode === 'pinch') { g0 = pointers.size ? {mode: 'pan', prev: [...pointers.values()][0], vx: 0, vy: 0, vt: performance.now()} : null; return; }
  if (pointers.size) return;
  const g = g0; g0 = null;
  if (g.mode === 'pan' && !calm.matches && performance.now() - g.vt < 60 && Math.hypot(g.vx, g.vy) > .15) glide = {vx: g.vx, vy: g.vy};
  if (g.mode === 'aim' && aim) { aim.held = false; }
  if (g.mode === 'tap' && e.type === 'pointerup' && !round.over && performance.now() - g.t < 700) {
    const [X, Y] = toWorld(...g.p), close = near(X, Y, g.touch ? 14 : 9);
    // Tapping the same capital again steps through its neighbours, for Rome and Vatican City.
    if (aim?.cap && close.includes(aim.cap)) { const twins = near(aim.X, aim.Y, 13); setAim(X, Y, twins[(twins.indexOf(aim.cap) + 1) % twins.length]); }
    else setAim(X, Y, close[0]);
  }
}
map.addEventListener('pointerup', up); map.addEventListener('pointercancel', up);
map.addEventListener('wheel', e => { e.preventDefault(); cam = glide = null; movedAt = performance.now(); zoomAt(...at(e), view.k * Math.exp(-e.deltaY * (e.deltaMode ? .05 : e.ctrlKey ? .01 : .0016))); }, {passive: false});
for (const t of ['gesturestart', 'gesturechange']) map.addEventListener(t, e => e.preventDefault());
const look = e => { const r = inset.getBoundingClientRect(), b = insetBox(); cam = glide = null; view.x = b.x0 + (e.clientX - r.left) / b.k; view.y = b.y0 - (e.clientY - r.top) / b.k; movedAt = performance.now(); hold(); };
inset.addEventListener('pointerdown', e => { inset.setPointerCapture(e.pointerId); look(e); });
inset.addEventListener('pointermove', e => { if (e.buttons) look(e); });

const zoom = f => moveTo(aim ? aim.X : view.x, aim ? aim.Y : view.y, view.k * f, 300);
$('zin').onclick = () => zoom(1.8); $('zout').onclick = () => zoom(1 / 1.8);
$('fit').onclick = () => round.over ? moveTo(round.answer.X, .5, kMin) : fit(round.lit, kMin * 7);
$('giveup').onclick = () => { settle(); asking = true; aim = null; update(); };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('button, a')) return;
  const dir = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[e.key];
  if (dir && !round.over) {
    e.preventDefault(); cam = null;
    const s = (e.shiftKey ? 2 : 14) / view.k, X = (aim?.X ?? view.x) + (aim ? dir[0] * s : 0), Y = (aim?.Y ?? view.y) + (aim ? dir[1] * s : 0);
    setAim(X, Y, near(X, Y, e.shiftKey ? 1.5 : 7).find(c => c !== aim?.cap));
    if (Math.abs(sx(aim.X) - W / 2) > W / 2 - 50 || Math.abs(sy(aim.Y) - H / 2) > H / 2 - 50) moveTo(aim.X, aim.Y, view.k, 250);
  } else if (e.key === 'Enter') { if (round.over) return; e.preventDefault(); send(); }
  else if (e.key === '+' || e.key === '=') zoom(1.5);
  else if (e.key === '-') zoom(1 / 1.5);
  else if (e.key === 'Escape') { aim = null; resume(); }
});

// For the test scripts only.
window.fog = {get round() { return round; }, get aim() { return aim; }, get busy() { return !!(anim || flight || cam); }, view, frames, chart, screen: ([lon, lat]) => [sx(lon * RAD), sy(mercY(lat))], km, start};
start(new URLSearchParams(location.search).get('seed') ?? undefined);
resize();
requestAnimationFrame(tick);
