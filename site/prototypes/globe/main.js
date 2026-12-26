import {load, pick, km} from '../shared/kit.js';
import {build, View, unit} from './earth.js';

const $ = id => document.getElementById(id), cv = $('globe'), ctx = cv.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = d3.easeCubicInOut, TAU = Math.PI * 2;
const wrap = l => ((l + 540) % 360 + 360) % 360 - 180;
const fmt = n => n.toLocaleString('en-US') + ' km';
const FONT = 'Futura, "Futura PT", Jost, "Century Gothic", "URW Gothic", "Avenir Next", sans-serif';

const W = await load(), earth = build(W.topo), view = new View();
for (const c of W.countries) {
  c.geo = earth.shapes.get(c.id);
  c.u = unit(c.center);
  const main = c.geo.polys.reduce((a, b) => a.r > b.r ? a : b);
  c.size = main.r;                                               // angular radius of the main landmass
}
const neutral = [...earth.shapes.values()];

// ---- heat ----
// Coal, then ember, then flame: lightness rises all the way, so the order survives without colour vision.
const ramp = d3.scaleLinear([0, .2, .4, .58, .76, .9, 1], ['#1c1426', '#46142a', '#931c26', '#dd3b1d', '#ff7a1a', '#ffbe35', '#fff2b0']).interpolate(d3.interpolateRgb).clamp(true);
const heat = d => d === 0 ? 1 : clamp(.93 - .93 * Math.pow(d / 13000, .5), 0, .93);
const word = d => d === 0 ? 'Touching' : d < 400 ? 'Burning' : d < 1200 ? 'Hot' : d < 2800 ? 'Warm' : d < 6000 ? 'Cool' : 'Cold';

// ---- state ----
const pool = W.countries.filter(c => !c.tiny && c.pop > 3e6 && c.id !== 'ISR' && c.id !== 'PSE');
let seed = new URLSearchParams(location.search).get('seed'), answer, guesses, chosen, over, sparks, wave;
const cam = {lon: -18, lat: 16, k: 1, cy: 0};
let w, h, dpr, cx, R0, homeY, flight = null, spin = {x: 0, y: 0}, idle = !calm, lift = 0, dirty = true, last = 0;

function start(s) {
  seed = s;
  const was = answer; answer = pick(pool, 'globe', seed ?? undefined);
  while (was && answer === was) { seed = Math.random().toString(36).slice(2, 8); answer = pick(pool, 'globe', seed); }
  guesses = []; chosen = null; over = null; sparks = []; wave = null; lift = 0;
  $('end').hidden = true; $('dock').hidden = false; $('giveup').hidden = false; $('intro').hidden = false;
  $('banner').className = ''; $('strip').replaceChildren();
  settle(); disarm(); paintUI(); layout();
}

// ---- layout ----
function layout() {
  w = cv.clientWidth; h = cv.clientHeight; dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const wide = w >= 1000 && w >= h, side = wide ? 330 : 0;
  const inset = parseFloat(getComputedStyle(document.querySelector('header')).top) || 0;
  const top = wide ? 24 : inset + 92, foot = wide ? (over ? 24 : 40) : over ? $('end').offsetHeight - 26 : 84;
  const room = h - top - foot;
  cx = wide ? side + (w - side - (over ? 300 : 0)) / 2 : w / 2;
  R0 = Math.min((w - side) * .485, (h - (wide ? 64 : 176)) * .485);
  homeY = top + room / 2;
  if (!cam.cy || calm) cam.cy = homeY;
  document.body.style.setProperty('--gx', cx + 'px');
  dirty = true;
}
new ResizeObserver(layout).observe(cv);

// ---- camera ----
const K = [.82, 15];
function pan(dx, dy) {
  const R = R0 * cam.k, deg = 180 / Math.PI / R;
  cam.lon = wrap(cam.lon - dx * deg / Math.max(.3, Math.cos(cam.lat * Math.PI / 180)));
  cam.lat = clamp(cam.lat + dy * deg, -88, 88);
  dirty = true;
}
function sync() { view.set(cam.lon, cam.lat, R0 * cam.k, cx, cam.cy, w, h); }
function zoom(f, x, y) {
  sync(); const p = view.invert(x, y);
  cam.k = clamp(cam.k * f, ...K); sync();
  if (p && cam.k > 1) { const [X, Y, z] = view.at(unit(p)); if (z > .2) pan(x - X, y - Y); }
  dirty = true;
}
function fly(to, k, then) {
  idle = false; spin.x = spin.y = 0;
  const from = {...cam}, a = [cam.lon, cam.lat], b = [to[0], clamp(to[1], -80, 80)], far = d3.geoDistance(a, b), path = d3.geoInterpolate(a, b);
  const go = t => {
    const e = ease(t), p = path(e);
    cam.lon = p[0]; cam.lat = clamp(p[1], -88, 88);
    cam.k = Math.exp(Math.log(from.k) + (Math.log(k) - Math.log(from.k)) * e) * (1 - Math.sin(Math.PI * t) * Math.min(.3, far * .22));
  };
  if (calm) { go(1); dirty = true; then?.(); return; }
  flight = {go, t0: performance.now(), ms: 450 + 420 * Math.min(2, far + Math.abs(Math.log(k / from.k)) * .5), then};
  dirty = true;
}
const fit = c => clamp(.42 / Math.max(.02, c.size), 1, 5);

// ---- picking ----
const tinyOn = () => cam.k > 2.1;
function contains(ll) {                                          // quick look for near misses along a coast
  const u = unit(ll);
  return W.countries.find(c => c.geo.polys.some(p => u[0] * p.c[0] + u[1] * p.c[1] + u[2] * p.c[2] >= Math.cos(p.r) - 1e-6) && d3.geoContains(c.shape, ll));
}
function hit(x, y) {
  const ll = view.invert(x, y);
  if (!ll) return {};
  const exact = W.at(ll, 0), perPx = 6371 / (R0 * cam.k);
  if (exact?.tiny) return {c: exact};
  // On land a small country only wins once its ring is showing; over open sea it gets a whole fingertip.
  if (exact && !tinyOn()) return {c: exact};
  const small = W.at(ll, (exact ? 13 : 26) * perPx);
  const gap = small?.tiny ? km(ll, small.center) / perPx : 99;
  if (exact || gap < 13) return {c: gap < 99 ? small : exact};
  if (earthHas(ll)) return {neutral: true};
  for (const r of [7, 14]) for (let i = 0; i < 8; i++) {
    const q = view.invert(x + r * Math.cos(i * TAU / 8), y + r * Math.sin(i * TAU / 8)), c = q && contains(q);
    if (c) return {c};
  }
  return {c: gap < 99 ? small : null};
}
const earthHas = ll => W.shapes.some(f => !f.country && d3.geoContains(f, ll));

function choose(c, how) {
  chosen = c; lift = calm ? 1 : 0; dirty = true;
  if (c) {
    idle = false; spin.x = spin.y = 0;
    if (how === 'search') fly(c.center, fit(c));
    else if (how === 'chip') fly(c.center, clamp(cam.k, Math.min(1.5, fit(c)), Math.max(2, fit(c))));
    else {                                                       // bring it clear of the edge and of the button
      sync(); const [x, y, z] = view.at(c.u), R = Math.min(view.R, w * .42);
      if (z < .45 || x < 40 || x > w - 40 || y > h - 190 || y < 110) {
        const a = [cam.lon, cam.lat], far = d3.geoDistance(a, c.center);
        fly(d3.geoInterpolate(a, c.center)(far > .5 ? .62 : .8), cam.k);
      }
    }
  }
  paintUI();
}

// ---- playing ----
function say(html, cls = '') { const b = $('banner'); b.innerHTML = html; b.className = 'on ' + cls; }
function guess(c) {
  if (over || !c || guesses.some(g => g.c === c)) return;
  const d = W.borderKm(c, answer), best = d3.min(guesses, g => g.d), g = {c, d, t: heat(d), n: guesses.length + 1, born: performance.now()};
  guesses.push(g);
  chosen = null; $('intro').hidden = true;
  if (c === answer) return finish(true);
  const near = d === 0 ? 'touching' : fmt(d);
  if (best === undefined) say(d === 0 ? `<b>Touching already!</b> They share a border` : `<b>${word(d)}</b> to start: ${near} away`);
  else if (d < best) say(d === 0 ? '<b>▲ Closer:</b> now touching!' : `<b>▲ Closer</b> by ${fmt(best - d)}`, 'closer');
  else if (d === best) say(d === 0 ? '<b>Touching too.</b> Look between them' : '<b>＝ Same distance</b> as your best');
  else say(`<b>▼ Farther</b> than your best by ${fmt(d - best)}`);
  disarm(); paintUI();
}
function finish(won) {
  over = won ? 'won' : 'lost'; chosen = null; disarm();
  $('banner').className = ''; $('giveup').hidden = true; $('dock').hidden = true;
  const n = guesses.length;
  $('verdict').textContent = won ? (n === 1 ? 'Found on the first guess' : `Found in ${n} guesses`) : n ? `Hidden after ${n} ${n === 1 ? 'guess' : 'guesses'}. It was` : 'It was';
  $('answer').textContent = answer.name;
  $('facts').textContent = `Capital ${answer.cap[0]}, ${answer.cont}`;
  $('trail').innerHTML = guesses.map(g => `<i style="background:${ramp(g.c === answer ? 1 : g.t)}"></i>`).join('');
  $('trail').setAttribute('aria-label', 'Your guesses in order, from coal to flame');
  $('end').className = over; $('end').hidden = false;
  layout(); paintUI();
  const party = () => {
    const now = performance.now(); wave = {t0: now, won};
    if (!won || calm) return;
    // sparks leave the country's own coast and borders
    const pts = answer.geo.arcs.flatMap(a => { const u = a.lod[2], o = []; for (let i = 0; i < u.length; i += 4) o.push([u[i], u[i + 1], u[i + 2]]); return o; });
    sparks = d3.range(150).map(() => {
      const u = pts[Math.random() * pts.length | 0], a = Math.random() * TAU, v = 20 + Math.random() * 90;
      return {u, x: Math.cos(a) * v * .6, y: -30 - Math.random() * 130, t0: now + Math.random() * 1300, life: 900 + Math.random() * 1500, s: 1 + Math.random() * 2.2};
    });
  };
  fly(answer.center, clamp(fit(answer) * .5, 1, 1.6), party);
}
let armed = 0;
function disarm() { clearTimeout(armed); armed = 0; $('giveup').textContent = 'Give up'; $('giveup').classList.remove('sure'); }
$('giveup').onclick = () => {
  if (armed) return finish(false);
  $('giveup').textContent = 'Show answer?'; $('giveup').classList.add('sure'); armed = setTimeout(disarm, 3500);
};
$('guess').onclick = () => { const c = chosen; if (c) guess(c); };
$('again').onclick = () => { start(Math.random().toString(36).slice(2, 8)); cam.k > 1 && fly([cam.lon + 60, 14], 1); };
$('share').onclick = async () => {
  const dots = guesses.map(g => g.c === answer ? '🌟' : g.d === 0 ? '🟡' : g.d < 1200 ? '🟠' : g.d < 2800 ? '🔴' : g.d < 6000 ? '🟤' : '⚫').join('');
  const url = new URL(location.href); url.search = seed ? '?seed=' + seed : ''; url.hash = '';
  const day = seed ? 'Extra round' : new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'});
  const text = `Hidden country, ${day}\n${over === 'won' ? `Found in ${guesses.length} ${guesses.length === 1 ? 'guess' : 'guesses'}` : 'Not found this time'}\n${dots}\n${url}`;
  try {
    if (navigator.share) await navigator.share({text});
    else { await navigator.clipboard.writeText(text); $('share').textContent = 'Copied'; setTimeout(() => $('share').textContent = 'Share', 1800); }
  } catch (e) { if (e.name !== 'AbortError') $('share').textContent = 'Could not share'; }
};

function paintUI() {
  const n = guesses.length;
  $('count').textContent = over ? '' : n ? `${n} ${n === 1 ? 'guess' : 'guesses'}` : 'Find the hidden country';
  const old = chosen && guesses.find(g => g.c === chosen), b = $('guess');
  b.hidden = !chosen || !!over;
  if (chosen) {
    b.textContent = old ? `${chosen.name}: ${old.d ? fmt(old.d) + ' away' : 'touching'}` : `Guess ${chosen.name}`;
    b.setAttribute('aria-disabled', !!old);
  }
  const order = [...guesses].sort((a, b) => a.d - b.d || a.n - b.n);
  $('strip').replaceChildren(...order.map(g => {
    const li = document.createElement('li'), k = document.createElement('button');
    k.style.background = ramp(Math.max(.1, g.t)); k.style.color = g.t > .64 ? '#1c0b02' : '#fff'; if (g.n === n) k.className = 'last';
    k.innerHTML = '<span class="n"></span><span class="k"></span>';
    k.children[0].textContent = g.c.name; k.children[1].textContent = g.d ? fmt(g.d) : 'touching';
    k.onclick = () => choose(g.c, 'chip'); li.append(k); return li;
  }));
  dirty = true;
}

// ---- search ----
function openSearch() { if (over) return; choose(null); $('banner').className = ''; $('search').hidden = false; $('q').value = ''; hits(); $('q').focus(); }
function closeSearch() { $('search').hidden = true; $('q').blur(); }
function take(c) { closeSearch(); choose(c, 'search'); }
function hits() {
  const q = $('q').value, list = W.suggest(q, 5);
  $('hits').replaceChildren(...list.map(c => {
    const li = document.createElement('li'), b = document.createElement('button'), g = guesses.find(g => g.c === c);
    b.type = 'button'; b.append(c.name);
    if (g) { const s = document.createElement('small'); s.textContent = g.d ? 'guessed, ' + fmt(g.d) : 'guessed, touching'; b.append(s); }
    b.onclick = () => take(c); li.append(b); return li;
  }));
  if (q.trim() && !list.length) $('hits').innerHTML = '<p>No country by that name. Check the spelling?</p>';
}
$('find').onclick = openSearch; $('close').onclick = closeSearch; $('q').oninput = hits;
$('search').onsubmit = e => { e.preventDefault(); const c = W.find($('q').value) || W.suggest($('q').value, 1)[0]; if (c) take(c); };

// ---- touch, mouse, keys ----
const fingers = new Map(); let press = null, trail = [];
const mid = () => { const p = [...fingers.values()]; return {x: d3.mean(p, q => q.x), y: d3.mean(p, q => q.y), s: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0}; };
cv.addEventListener('pointerdown', e => {
  if (e.button) return;
  cv.setPointerCapture(e.pointerId); cv.focus({preventScroll: true}); cv.classList.add('held');
  const moving = Math.hypot(spin.x, spin.y) > 60;
  fingers.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (!$('search').hidden) closeSearch();
  idle = false; if (flight && !over) flight = null; spin.x = spin.y = 0; trail = [];
  press = fingers.size === 1 ? {x: e.clientX, y: e.clientY, t: e.timeStamp, tap: !moving} : null;
  dirty = true;
});
cv.addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId); if (!f || flight) return;
  const a = mid(); f.x = e.clientX; f.y = e.clientY; const b = mid();
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 9) press.tap = false;
  if (press?.tap) return;
  if (a.s && b.s) zoom(b.s / a.s, b.x, b.y);
  pan(b.x - a.x, b.y - a.y);
  trail.push([e.timeStamp, b.x, b.y]); while (trail.length && e.timeStamp - trail[0][0] > 90) trail.shift();
});
const up = e => {
  if (!fingers.delete(e.pointerId)) return;
  if (fingers.size) { trail = []; press = null; return; }
  cv.classList.remove('held');
  if (e.type === 'pointerup' && press?.tap && e.timeStamp - press.t < 600) {
    sync(); const {c, neutral} = hit(e.clientX, e.clientY);
    if (neutral && !over) say('A territory, not one of the 195 countries in play');
    choose(c && c !== chosen ? c : null);
  } else if (trail.length > 1 && !press?.tap) {
    const [a, b] = [trail[0], trail.at(-1)], dt = (b[0] - a[0]) / 1000;
    if (dt > .008 && e.timeStamp - b[0] < 90) { spin.x = clamp((b[1] - a[1]) / dt, -3200, 3200); spin.y = clamp((b[2] - a[2]) / dt, -3200, 3200); if (calm) spin.x = spin.y = 0; }
  }
  press = null; dirty = true;
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
let wheelAt = 0;
cv.addEventListener('wheel', e => {
  e.preventDefault(); idle = false; if (flight) return;
  wheelAt = performance.now();
  zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 24 : 1), -160, 160) * (e.ctrlKey ? .01 : .0022)), e.clientX, e.clientY);
}, {passive: false});
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault(), {passive: false});
addEventListener('keydown', e => {
  if (e.target.id === 'q') { if (e.key === 'Escape') closeSearch(); return; }
  const step = 420, k = {ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step]}[e.key];
  if (k && !flight) { idle = false; spin.x = k[0]; spin.y = k[1]; }
  else if (e.key === '+' || e.key === '=') zoom(1.25, cx, cam.cy);
  else if (e.key === '-') zoom(.8, cx, cam.cy);
  else if (e.key === '/') openSearch();
  else if (e.key === 'Escape') choose(null);
  else if (e.key === 'Enter' && e.target === cv && chosen) guess(chosen);
  else return;
  e.preventDefault(); dirty = true;
});

// ---- the night sky ----
{
  const s = document.createElement('canvas'); s.width = s.height = 1024; const g = s.getContext('2d'), rnd = d3.randomLcg(.42);
  for (let i = 0; i < 230; i++) {
    const r = rnd() ** 4 * 1.7 + .5; g.fillStyle = `rgba(${rnd() < .2 ? '255,214,170' : '205,222,255'},${.25 + rnd() * .65})`;
    g.beginPath(); g.arc(rnd() * 1024, rnd() * 1024, r, 0, TAU); g.fill();
  }
  $('stars').style.background = `url(${s.toDataURL()}) 0 0 / 512px 512px`;
}

// ---- drawing ----
const labels = [];
function pill(text, x, y, col, big) {
  ctx.font = `700 ${big ? 18 : 14.5}px ${FONT}`;
  const tw = ctx.measureText(text).width, W2 = tw / 2 + (big ? 12 : 8), H2 = big ? 16 : 12;
  const b = [x - W2, y - H2, x + W2, y + H2];
  if (labels.some(l => l[0] < b[2] + 3 && l[2] > b[0] - 3 && l[1] < b[3] + 3 && l[3] > b[1] - 3)) return false;
  labels.push(b);
  ctx.beginPath(); ctx.roundRect(b[0], b[1], W2 * 2, H2 * 2, H2);
  ctx.fillStyle = big ? '#f4f8ff' : '#0a0f29'; ctx.fill();
  if (!big) { ctx.lineWidth = 1.5; ctx.strokeStyle = col; ctx.stroke(); }
  ctx.fillStyle = big ? '#12224d' : '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 1);
  return true;
}
function ring(x, y, r, col, lw) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.lineWidth = lw + 2.5; ctx.strokeStyle = 'rgba(6,10,28,.75)'; ctx.stroke(); ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke();
}
function radial(x, y, r0, r1, stops) { const g = ctx.createRadialGradient(x, y, r0, x, y, r1); for (const [o, c] of stops) g.addColorStop(o, c); return g; }
const alpha = (c, a) => { const q = d3.rgb(c); return `rgba(${q.r},${q.g},${q.b},${a})`; };

function ember(c, t, age, lod) {
  // age runs 0 to 1 as a new guess catches fire: a white flash that cools to its own heat
  const flash = 1 - age, col = d3.interpolateRgb(ramp(t), '#ffffff')(flash * .85), [x, y, z] = view.at(c.u), r = Math.max(9, c.size * view.R);
  if (z < -.35 || (c.geo.polys.every(p => !view.sees(p)))) return;
  const glow = t * t * .8 + flash * .5;
  if (z > 0 && glow > .06) {
    const G = r * 1.1 + 10 + 20 * glow, hot = t > .5 ? '#ff6a10' : '#c22a22';
    ctx.fillStyle = radial(x, y, r * .2, G, [[0, alpha(hot, .8 * glow)], [.6, alpha(hot, .34 * glow)], [1, alpha(hot, 0)]]);
    ctx.fillRect(x - G, y - G, G * 2, G * 2);
    ctx.beginPath(); view.lines(ctx, c.geo.arcs, lod);
    ctx.lineJoin = 'round';
    for (const [lw, a] of [[12, .16], [6, .34]]) { ctx.lineWidth = lw; ctx.strokeStyle = alpha(hot, a * glow * 1.4); ctx.stroke(); }
  }
  ctx.beginPath(); view.area(ctx, c.geo, lod);
  const q = d3.lab(col);
  ctx.fillStyle = radial(x, y, 0, r * 1.1, [[0, d3.lab(q.l + 9 * t, q.a, q.b)], [1, d3.lab(q.l - 7 * t, q.a, q.b)]]); ctx.fill();
  ctx.beginPath(); view.lines(ctx, c.geo.arcs, lod);
  ctx.lineWidth = 1.5; ctx.strokeStyle = t > .85 ? '#fffbe6' : ramp(Math.min(1, t + .3)); ctx.stroke();
}

// The light does not turn with the planet, so sea, air and shade are painted once per size and reused.
const layers = [0, 1].map(() => ({cv: document.createElement('canvas'), key: ''}));
function light(i, R, cy) {
  const L = layers[i], key = [R, cx, cy, w, h, dpr].join();
  if (L.key === key) return L.cv;
  L.key = key;
  if (L.cv.width !== cv.width || L.cv.height !== cv.height) { L.cv.width = cv.width; L.cv.height = cv.height; }
  const g = L.cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const disc = () => { g.beginPath(); g.arc(cx, cy, R, 0, TAU); };
  if (i) {                                                       // night falls away from the light, then the rim catches the air
    disc(); g.fillStyle = radial(cx - R * .3, cy - R * .34, R * .55, R * 1.42, [[0, 'rgba(4,8,30,0)'], [.6, 'rgba(4,8,30,.18)'], [1, 'rgba(4,8,30,.62)']]); g.fill();
    g.fillStyle = radial(cx, cy, R * .86, R, [[0, 'rgba(120,180,255,0)'], [.75, 'rgba(120,180,255,.16)'], [1, 'rgba(176,214,255,.6)']]); g.fill();
    return L.cv;
  }
  // atmosphere outside the limb, brightest towards the light
  const air = Math.min(70, R * .2);
  g.fillStyle = radial(cx, cy, R * .985, R + air, [[0, 'rgba(120,180,255,.85)'], [.12, 'rgba(86,146,255,.42)'], [.45, 'rgba(60,110,240,.13)'], [1, 'rgba(50,90,220,0)']]);
  g.beginPath(); g.arc(cx, cy, R + air, 0, TAU); g.fill();

  disc(); g.fillStyle = radial(cx - R * .38, cy - R * .42, 0, R * 1.45, [[0, '#235ab0'], [.45, '#123a80'], [1, '#081c4c']]); g.fill();
  return L.cv;
}

function draw(now, moving) {
  sync();
  const {R} = view, cy = cam.cy, lod = view.level(moving ? 1.5 : .4);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
  $('stars').style.transform = `translate3d(${((-cam.lon * 2.8) % 512 + 512) % 512}px,${(cam.lat * 1.6) % 512}px,0)`;

  ctx.drawImage(light(0, R, cy), 0, 0, w, h);
  ctx.beginPath(); view.lines(ctx, earth.grid, 0); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(150,190,255,.13)'; ctx.stroke();

  const seen = earth.arcs.filter(a => view.sees(a));
  ctx.lineJoin = 'round';
  const shore = new Path2D(); view.lines(shore, seen.filter(a => a.coast), lod, 1, 0, .1);
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(96,170,255,.22)'; ctx.stroke(shore);
  ctx.beginPath(); for (const s of neutral) view.area(ctx, s, lod);
  ctx.fillStyle = radial(cx - R * .38, cy - R * .42, 0, R * 1.5, [[0, '#94a9d2'], [.55, '#6c84b6'], [1, '#465e96']]); ctx.fill();
  ctx.beginPath(); view.lines(ctx, seen.filter(a => !a.coast), lod); ctx.lineWidth = 1.2; ctx.strokeStyle = '#0c2050'; ctx.stroke();
  ctx.lineWidth = clamp(.55 + .35 * cam.k, .8, 1.5); ctx.strokeStyle = '#eaf2ff'; ctx.stroke(shore);

  ctx.drawImage(light(1, R, cy), 0, 0, w, h);

  const byHeat = [...guesses].sort((a, b) => a.t - b.t);
  let busy = false;
  for (const g of byHeat) {
    if (over === 'won' && g.c === answer) continue;
    const age = calm ? 1 : clamp((now - g.born) / 900, 0, 1); if (age < 1) busy = true;
    ember(g.c, g.t, d3.easeCubicOut(age), lod);
  }

  if (over) busy = reveal(now, lod) || busy;

  // small countries
  const show = clamp((cam.k - 2.1) / .7, 0, 1);
  for (const c of W.countries) {
    const g = c.tiny && guesses.find(g => g.c === c);
    if (!c.tiny || c === chosen || over || !(show || g) || c.size * R > 15) continue;
    const [x, y, z] = view.at(c.u); if (z < .1 || x < -20 || x > w + 20 || y < -20 || y > h + 20) continue;
    if (g) { ctx.beginPath(); ctx.arc(x, y, 8, 0, TAU); ctx.fillStyle = ramp(g.t); ctx.fill(); ring(x, y, 9, g.t > .6 ? '#fff' : ramp(g.t + .35), 2); }
    else { ctx.globalAlpha = show; ring(x, y, clamp(c.size * R + 3, 6.5, 12), '#fff', 1.6); ctx.globalAlpha = 1; }
  }

  labels.length = 0;
  if (chosen) lifted(chosen, lod);
  const newest = guesses.at(-1), marks = guesses.map(g => { const [x, y, z] = view.at(g.c.u); return {c: g.c, x, y, z, r: Math.min(30, g.c.size * R * .55)}; }).filter(m => m.z > 0);
  const free = (x, y, half) => !labels.some(l => l[0] < x + half + 3 && l[2] > x - half - 3 && l[1] < y + 15 && l[3] > y - 15);
  if (!over) for (const g of [...guesses].sort((a, b) => (b === newest) - (a === newest) || a.d - b.d)) {
    if (g.c === answer || g.c === chosen) continue;
    const [x, y, z] = view.at(g.c.u); if (z < .16) continue;
    const text = g.d ? fmt(g.d) : 'touching', col = ramp(Math.max(.4, g.t)), span = g.c.size * R;
    if (span >= 46 && pill(text, x, y, col)) continue;
    // too small to write on: stand beside it, clear of the other guesses, on a short lead
    ctx.font = `700 14.5px ${FONT}`;
    const half = ctx.measureText(text).width / 2 + 8, a = Math.max(11, Math.min(span * .8, 44)) + 17;
    const spots = [[0, -a], [0, a], [a + half - 8, 0], [-a - half + 8, 0], [half, -a], [-half, -a], [half, a], [-half, a], [0, -a - 26], [0, a + 26]]
      .map(([u, v]) => [x > 0 && x < w ? clamp(x + u, half + 6, w - half - 6) - x : u, v])   // never cut off by the edge
      .map(([u, v], n) => ({x: x + u, y: y + v, cost: n + 8 * marks.filter(m => m.c !== g.c && Math.abs(m.x - x - u) < half + m.r && Math.abs(m.y - y - v) < 12 + m.r).length
        + (x + u - half < 4 || x + u + half > w - 4 || y + v > h - 90 || y + v < 100 ? 20 : 0)})).sort((p, q) => p.cost - q.cost);
    for (const p of spots) if (free(p.x, p.y, half)) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(p.x, p.y); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,12,34,.9)'; ctx.stroke(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#080c22'; ctx.stroke();
      pill(text, p.x, p.y, col);
      for (let i = 0; i < 4; i++) { const u = x + (p.x - x) * i / 4, v = y + (p.y - y) * i / 4; labels.push([u - 2, v - 2, u + 2, v + 2]); }
      break;
    }
  }
  return busy;
}

function name(c) {
  const [x, y, z] = view.at(c.u, 1 + .05 * lift); if (z < 0) return;
  const main = c.geo.polys.reduce((a, b) => a.r > b.r ? a : b);
  let top = Infinity;
  if (view.sees(main) && main.r * view.R < h * .3) { const u = main.lod[0][0]; for (let i = 0; i < u.length; i += 4) top = Math.min(top, view.at([u[i], u[i + 1], u[i + 2]], 1 + .05 * lift)[1]); }
  else top = y - 10;
  ctx.font = `700 18px ${FONT}`; const half = ctx.measureText(c.name).width / 2 + 18;
  pill(c.name, clamp(x, half, Math.max(half, w - half)), Math.max(130, top - 26 - (c.tiny ? 12 : 0) - 9 * lift), '#fff', true);
}

function lifted(c, lod) {
  const t = d3.easeBackOut.overshoot(2.2)(clamp(lift, 0, 1)), g = guesses.find(g => g.c === c), top = 1 + .045 * t, dy = -9 * t;
  const face = g ? ramp(Math.max(.1, g.t)) : '#f4f8ff', wall = g ? d3.rgb(face).darker(1.3) + '' : '#7d93c4';
  // the hole it leaves, and its shadow
  ctx.beginPath(); view.area(ctx, c.geo, lod); ctx.fillStyle = '#071233'; ctx.fill();
  ctx.save(); ctx.translate(5 * t, 8 * t); ctx.beginPath(); view.area(ctx, c.geo, lod); ctx.fillStyle = 'rgba(3,6,22,.45)'; ctx.fill(); ctx.restore();
  ctx.fillStyle = wall;
  for (let i = 1; i < 9; i++) { ctx.beginPath(); view.area(ctx, c.geo, lod, 1 + (top - 1) * i / 9, dy * i / 9); ctx.fill(); }
  ctx.beginPath(); view.area(ctx, c.geo, lod, top, dy); ctx.fillStyle = face; ctx.fill();
  ctx.beginPath(); view.lines(ctx, c.geo.arcs, lod, top, dy); ctx.lineWidth = 2; ctx.strokeStyle = g ? '#ffffff' : '#ffffff'; ctx.stroke();
  if (c.tiny) { const [x, y, z] = view.at(c.u, top); if (z > 0) ring(x, y + dy, Math.max(12, c.size * view.R + 8), '#fff', 3); }
  name(c);
}

const RINGS = d3.geoCircle().precision(4);
function reveal(now, lod) {
  const age = wave ? (now - wave.t0) / 1000 : 0, won = over === 'won';
  const dusk = wave ? clamp(calm ? 1 : age / .5, 0, 1) : 0;
  if (dusk) { ctx.beginPath(); ctx.arc(cx, cam.cy, view.R + 1, 0, TAU); ctx.fillStyle = `rgba(4,7,26,${(won ? .62 : .42) * dusk})`; ctx.fill(); }
  if (won) {
    const t = wave ? clamp(age / .9, 0, 1) : .35, [x, y] = view.at(answer.u), r = Math.max(26, answer.size * view.R);
    if (wave) {                                                   // sunrise over the country it was
      ctx.globalCompositeOperation = 'lighter';
      const G = r * (1.7 + .9 * d3.easeCubicOut(t)) + 40, a = calm ? .55 : .55 + .4 * Math.exp(-age * 1.6);
      ctx.fillStyle = radial(x, y, 0, G, [[0, `rgba(255,190,90,${a})`], [.4, `rgba(255,130,40,${a * .5})`], [1, 'rgba(255,90,20,0)']]); ctx.fillRect(x - G, y - G, G * 2, G * 2);
      ctx.globalCompositeOperation = 'source-over';
      if (!calm) for (let i = 0; i < 4; i++) {                   // shock waves that follow the curve of the planet
        const s = age - i * .38; if (s < 0 || s > 2.4) continue;
        ctx.beginPath(); d3.geoPath(view.proj, ctx)(RINGS.center(answer.center).radius(2 + 96 * d3.easeCubicOut(s / 2.4))());
        const f = 1 - s / 2.4; ctx.lineWidth = 14 * f; ctx.strokeStyle = `rgba(255,170,70,${.25 * f})`; ctx.stroke(); ctx.lineWidth = 3 * f + .5; ctx.strokeStyle = `rgba(255,232,170,${f})`; ctx.stroke();
      }
    }
    ember(answer, 1, wave ? 1 : .6, lod);
    if (wave) {
      ctx.globalCompositeOperation = 'lighter';
      for (const s of sparks) {
        const a = (now - s.t0) / s.life; if (a < 0 || a > 1) continue;
        const [X, Y, z] = view.at(s.u); if (z < 0) continue;
        const T = a * s.life / 1000, px = X + s.x * T, py = Y + s.y * T + 26 * T * T, f = 1 - a;
        ctx.fillStyle = `rgba(255,${150 + 90 * f | 0},${60 + 120 * f | 0},${f})`; ctx.beginPath(); ctx.arc(px, py, s.s * (.5 + f), 0, TAU); ctx.fill();
        ctx.fillStyle = `rgba(255,120,30,${f * .22})`; ctx.beginPath(); ctx.arc(px, py, s.s * 4 * (.5 + f), 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  } else {
    ctx.beginPath(); view.area(ctx, answer.geo, lod); ctx.fillStyle = '#f4f8ff'; ctx.fill();
    ctx.beginPath(); view.lines(ctx, answer.geo.arcs, lod); ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(200,222,255,.45)'; ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
  }
  return !!wave && won && !calm && age < 4 || !!wave && !calm && age < .6;
}

// ---- the loop: draws only when something changed ----
let wasMoving = false;
function settle() { dirty = true; }
function tick(now) {
  const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
  let moving = fingers.size > 0 && !press?.tap || now - wheelAt < 160;
  if (flight) {
    const t = clamp((now - flight.t0) / flight.ms, 0, 1); flight.go(t); moving = dirty = true;
    if (t === 1) { const f = flight; flight = null; f.then?.(); }
  }
  if (!fingers.size && (spin.x || spin.y)) {
    pan(spin.x * dt, spin.y * dt); const f = Math.exp(-dt / .62); spin.x *= f; spin.y *= f; moving = true;
    if (Math.hypot(spin.x, spin.y) < 5) spin.x = spin.y = 0;
  }
  if (idle) { cam.lon = wrap(cam.lon + dt * 5); moving = dirty = true; }
  if (Math.abs(cam.cy - homeY) > .3) { cam.cy += (homeY - cam.cy) * (1 - Math.exp(-dt / .14)); dirty = true; } else if (cam.cy !== homeY) { cam.cy = homeY; dirty = true; }
  if (chosen && lift < 1) { lift = Math.min(1, lift + dt / .34); dirty = true; }
  if (dirty || moving || wasMoving) {
    dirty = false; const t0 = performance.now(); if (draw(now, moving)) dirty = true;
    dev.cost = performance.now() - t0; dev.costs.push(dev.cost); if (dev.costs.length > 400) dev.costs.shift();
  }
  wasMoving = moving;
  requestAnimationFrame(tick);
}
// For the scripted play-through only.
const dev = window.globeDev = {costs: [], get answer() { return answer; }, get cam() { return cam; }, get state() { return {over, n: guesses.length, chosen: chosen?.id, flying: !!flight, guesses: guesses.map(g => [g.c.id, g.d])}; },
  W, hit: (x, y) => { sync(); return hit(x, y); }, xy: id => { sync(); return view.at(W.byId.get(id).u); }};

start(seed);
requestAnimationFrame(tick);
