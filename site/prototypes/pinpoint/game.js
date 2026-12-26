import {load, km, pick} from '../shared/kit.js';
import {createMap, toWorld, route, calm} from './map.js';

const $ = id => document.getElementById(id), body = document.body;
const NAME = ['Red', 'Blue'], ROUNDS = 5, BULL = 25, FAR = 20015;     // FAR: half way round the world, the worst a guess can be
const wait = ms => new Promise(r => setTimeout(r, calm ? Math.min(ms, 350) : ms));
const fmt = n => Math.round(n).toLocaleString('en');
const use = id => `<svg><use href="#${id}"/></svg>`;
const points = d => d == null ? 0 : d <= BULL ? 100 : Math.min(99, Math.round(100 * Math.exp((BULL - d) / 1800)));

// Resolves on the next press. Presses that land straight after a screen change are ignored.
const press = (btn, guard = 0) => new Promise(r => { const t = performance.now(); btn.onclick = () => { if (performance.now() - t >= guard) { btn.onclick = null; r(btn); } }; });
// Two presses, for things that cannot be undone.
function twice(btn, ask, act) {
  const label = btn.textContent; let t;
  const calmDown = () => { btn.textContent = label; btn.classList.remove('sure'); clearTimeout(t); };
  btn.onclick = () => {
    if (btn.classList.contains('sure')) { calmDown(); act(); return; }
    btn.textContent = ask; btn.classList.add('sure'); t = setTimeout(calmDown, 2600);
  };
  return calmDown;
}
function fit(el) {
  el.style.fontSize = ''; const range = document.createRange(); range.selectNodeContents(el);
  const need = range.getBoundingClientRect().width / (el.getBoundingClientRect().width / el.offsetWidth || 1), room = el.clientWidth;
  if (need > room) el.style.fontSize = Math.floor(parseFloat(getComputedStyle(el).fontSize) * room / need) + 'px';
}

/* ---------- The five ---------- */
// Population is the rough guide to difficulty, nudged where a capital is better or less known than its size suggests.
const BETTER = 'AUS CAN EGY KEN GRC CUB ARG PER ZAF MAR IRL NLD SWE PRT KOR THA AUT NOR DNK CHL IRQ JAM NZL'.split(' ');
const FAME = {Europe: 3, 'North America': 2, 'South America': 1.5, Oceania: 2, Asia: 1, Africa: .5};
const ease = c => c.pop * FAME[c.cont] * (BETTER.includes(c.id) ? 5 : 1);
// Sri Lanka and Bolivia are left out too: which city is the capital is arguable in both.
function five(world, seed) {
  const ok = world.countries.filter(c => !c.tiny && c.pop > 3e6 && !['ISR', 'PSE', 'LKA', 'BOL'].includes(c.id));
  const P = (list, salt) => pick(list, 'pinpoint', `${seed ?? new Date().toLocaleDateString('en-CA')}|${salt}`);
  let conts = ['Africa', 'Asia', 'Europe', 'North America', 'South America'];
  if (P([0, 1, 2, 3], 'oceania') === 0) conts[P([3, 4], 'swap')] = 'Oceania';   // only three capitals there, so one day in four
  const order = []; while (conts.length) { const c = P(conts, 'c' + conts.length); order.push(c); conts = conts.filter(x => x !== c); }
  return order.map((cont, i) => {                                                // round i draws from the i-th fifth of its continent
    const list = ok.filter(c => c.cont === cont).sort((a, b) => ease(b) - ease(a)), n = list.length;
    const band = list.slice(Math.floor(i * n / 5), Math.max(Math.floor((i + 1) * n / 5), Math.floor(i * n / 5) + 1));
    return P(band, 'r' + i);
  }).sort((a, b) => ease(b) - ease(a));
}

/* ---------- Start ---------- */
const url = new URL(location.href);
let world, map, run = 0, starter = 0, seed = url.searchParams.get('seed') || undefined, mode = 2, live = null, used;
const RULES = {
  1: 'Five capital cities. Drag the map until each one is under your pin. Your score is how far off you are, in kilometres.',
  2: 'Five capital cities, one phone. Drag the map until each one is under your pin. Closest in kilometres takes the point.',
};
function chooseMode() { mode = +new FormData($('setup')).get('mode'); body.dataset.mode = mode; $('rules').textContent = RULES[mode]; }
$('setup').onchange = chooseMode; chooseMode();
$('setup').onsubmit = e => { e.preventDefault(); if (!map) return; if (seed && used === seed) seed = newSeed(); match(); };
$('change').onclick = home;

const newSeed = () => Math.random().toString(36).slice(2, 8);
function show(id) {
  for (const s of ['home', 'play', 'end']) $(s).hidden = s !== id;
  $('pass').hidden = true; body.dataset.screen = id;
}
function clearBoard() { map.stop(); map.lines = []; map.tile = null; map.onframe = null; map.drift = false; map.input = false; for (const id of ['aim', 'drop0', 'drop1', 'target']) { $(id).hidden = true; $(id).className = $(id).className.replace(/ ?(fall|won|lift|plant|in|tl|tr)\b/g, ''); } $('play').classList.remove('shown'); }
function home() {
  run++; live = null; clearBoard(); show('home');
  $('start').textContent = seed ? 'Play five more' : "Play today's five";
  const r = document.querySelector('.duo').getBoundingClientRect();
  map.setAnchor(r.left + r.width / 2, r.bottom - 24); map.set(20 * 17.45, -300, map.minS()); map.drift = true; map.touch();
}

/* ---------- A match ---------- */
async function match() {
  used = seed;
  const me = ++run, solo = mode === 1, gone = () => me !== run, list = five(world, seed), log = [];
  const first = solo ? 0 : starter, score = [0, 0]; let done = false;
  live = {list, log, score};
  show('play'); clearBoard(); $('play').classList.toggle('solo', solo);
  const undoQuit = twice($('quit'), 'Quit?', home); undoQuit();
  for (let r = 0; r < ROUNDS && !done; r++) {
    const c = list[r], goal = [c.cap[1], c.cap[2]], pins = [null, null];
    const turns = solo ? [0] : (first + r) % 2 ? [1, 0] : [0, 1];
    pegs(log, r, solo); tally(score);
    $('city').textContent = c.cap[0]; $('country').textContent = c.name;
    for (const [i, p] of turns.entries()) {
      if (i) { await passTo(p); if (gone()) return; }
      pins[p] = await place(p, solo ? `Round ${r + 1} of ${ROUNDS}` : i ? `${NAME[p]}'s turn` : `${NAME[p]} goes first`, r === 0 && i === 0, i > 0);
      if (gone()) return;
    }
    const dist = pins.map(p => p && km(p, goal)), rec = {c, dist, win: solo ? [] : winners(dist)};
    log.push(rec); rec.win.forEach(p => score[p]++);
    await reveal(c, goal, pins, rec, solo, gone); if (gone()) return;
    pegs(log, -1, solo); tally(score, rec.win);
    const left = ROUNDS - 1 - r, lead = Math.abs(score[0] - score[1]);
    // Both players can score in one round, so a lead is safe only when it is bigger than the rounds left.
    const decided = !solo && left > 0 && lead > left && !live.playOut;
    if (decided) $('verdict').insertAdjacentHTML('beforeend', `<small>${NAME[score[0] > score[1] ? 0 : 1]} can't be caught now.</small>`);
    $('next').textContent = !left || decided ? 'See the result' : 'Next city';
    $('onward').hidden = !decided; $('onward').textContent = left > 1 ? `Play the last ${left}` : 'Play the last';
    $('tray').classList.remove('wait'); if (decided) refit(350);
    const b = await Promise.race([press($('next'), 250), press($('onward'), 250)]); if (gone()) return;
    if (b === $('onward')) live.playOut = true;
    done = decided && b === $('next');
    if (!done && left) { clearBoard(); }
  }
  finish(log, score, solo);
}
function winners([a, b]) {
  if (a == null && b == null) return [];
  if (a == null) return [1]; if (b == null) return [0];
  if (Math.round(a) === Math.round(b) || (a <= BULL && b <= BULL)) return [0, 1];
  return a < b ? [0] : [1];
}
function pegs(log, now, solo) {
  $('pegs').innerHTML = Array.from({length: ROUNDS}, (_, i) => {
    const g = log[i];
    if (!g) return `<li class="${i === now ? 'now' : ''}" aria-label="Round ${i + 1}">${i + 1}</li>`;
    if (solo) return `<li class="pts" aria-label="Round ${i + 1}: ${points(g.dist[0])} points">${points(g.dist[0])}</li>`;
    return `<li class="${g.win.length > 1 ? 'both' : g.win.length ? '' : 'zero'}" aria-label="Round ${i + 1}: ${g.win.map(p => NAME[p]).join(' and ') || 'nobody'}">${g.win.map(p => use('tok' + p)).join('') || '–'}</li>`;
  }).join('');
}
function tally(score, bump = []) {
  document.querySelectorAll('.score').forEach((el, p) => {
    el.querySelector('b').textContent = score[p]; el.setAttribute('aria-label', `${NAME[p]}: ${score[p]}`);
    if (bump.includes(p) && !calm) el.animate([{transform: 'scale(1)'}, {transform: 'scale(1.55,1.2)'}, {transform: 'scale(.9,1.12)'}, {transform: 'scale(1)'}], {duration: 520, easing: 'ease-out'});
  });
}

/* ---------- Placing ---------- */
// Every turn starts from the same view of the open Atlantic, so the map says nothing about the pin before it.
function fresh(p, label) {
  map.stop(); body.dataset.player = p; $('tray').hidden = true; $('controls').hidden = $('zoom').hidden = false;
  $('who').textContent = label; $('who').classList.remove('answer');
  $('drop').disabled = true; $('drop').textContent = 'Drag the map';
  fit($('city'));
  const [x0, x1, y0, y1] = room(); map.setAnchor((x0 + x1) / 2, (y0 + y1) / 2 + 20);
  map.set(...toWorld([-30, 18]), map.minS());
  const aim = $('aim'); aim.className = 'onmap'; aim.querySelector('use').setAttribute('href', '#pin' + p);
  aim.style.transform = `translate(${map.anchor[0]}px,${map.anchor[1]}px)`; aim.hidden = false;
}
function room(tray) {        // the part of the screen no panel covers
  const side = matchMedia('(orientation:landscape) and (min-width:640px)').matches;
  if (side) return [$('play').getBoundingClientRect().right, innerWidth, 0, innerHeight];
  const t = $('tray'), small = tray && t.classList.contains('wait');
  if (small) t.classList.remove('wait');                // plan for the tray at its full height
  const out = [0, innerWidth, $('ask').offsetTop + $('ask').offsetHeight, (tray ? t : $('controls')).offsetTop];
  if (small) t.classList.add('wait');
  return out;
}
function place(p, label, hint, ready) {
  if (!ready) fresh(p, label); else $('who').textContent = label;
  $('ask').classList.remove('in'); void $('ask').offsetWidth; $('ask').classList.add('in');
  $('drop').textContent = 'Drag the map'; map.input = true;
  const aim = $('aim');
  map.ongrab = on => aim.classList.toggle('lift', on);
  map.onmoved = () => { if ($('drop').disabled) { $('drop').disabled = false; $('drop').textContent = 'Drop the pin'; } };
  return new Promise(res => {
    const undo = twice($('giveup'), 'Sure?', () => end(null));
    async function end(ll) {
      const me = run; map.input = false; map.ongrab = map.onmoved = null; $('giveup').onclick = $('drop').onclick = null; undo(); map.stop();
      if (ll) { aim.classList.remove('lift'); aim.classList.add('plant'); await wait(520); }
      if (me === run) res(ll);
    }
    $('drop').onclick = () => { const ll = map.ll(); end(ll); };
  });
}
async function passTo(p) {
  const el = $('pass'), me = run; el.dataset.player = p; el.className = 'in'; el.style.setProperty('--me', '#fff');
  $('pass-title').textContent = `Pass the phone to ${NAME[p]}`;
  $('pass-note').textContent = `${NAME[1 - p]}'s pin is in, and hidden`;
  $('ready').textContent = `I'm ${NAME[p]}, let's go`; el.querySelector('.pin use').setAttribute('href', '#pin' + p);
  el.hidden = false; const tapped = press($('ready'), 250);   // listens at once, but not to a double tap on Drop
  await wait(430); if (me !== run) return;
  fresh(p, `${NAME[p]}'s turn`);                       // reset only once the card covers the whole screen
  $('play').inert = true; $('ready').focus({preventScroll: true});
  await tapped; $('play').inert = false;
  el.className = 'out'; setTimeout(() => { el.hidden = true; }, calm ? 20 : 290);
}

/* ---------- The reveal ---------- */
const tween = (ms, f) => new Promise(done => { const t0 = performance.now(); (function step(now) { const t = calm ? 1 : Math.min(1, Math.max(0, (now - t0) / ms)); f(t); map.touch(); t < 1 ? requestAnimationFrame(step) : done(); })(t0); });
let refit = null;
async function reveal(c, goal, pins, rec, solo, gone) {
  const [gx, gy] = toWorld(goal), tray = $('tray'), here = [0, 1].filter(p => pins[p]), box = p => tray.querySelector('.p' + p);
  $('aim').hidden = $('controls').hidden = $('zoom').hidden = true;
  $('who').textContent = solo ? 'Your pin is in' : 'Both turns are in'; $('who').classList.add('answer');
  $('play').classList.add('shown'); fit($('city')); tray.hidden = false; tray.classList.add('wait'); $('verdict').className = ''; $('verdict').textContent = ''; $('onward').hidden = true; $('next').textContent = 'Next city';
  for (const p of [0, 1]) { box(p).className = 'dist p' + p; box(p).querySelector('span').textContent = solo ? (pins[p] ? 'You are off by' : 'You gave up') : NAME[p]; box(p).querySelector('b').textContent = pins[p] ? '0 km' : 'No pin'; box(p).querySelector('small').textContent = ''; }
  $('target-name').textContent = c.cap[0];
  map.lines = here.map(p => ({who: p, f: 0, home: gx, pts: route(pins[p], goal)}));

  const frameUp = ms => {                              // fit both routes into the space between the panels
    const [x0, x1, y0, y1] = room(true), pts = [[gx, gy], ...map.lines.flatMap(l => l.pts)];
    const [ax, bx] = d3.extent(pts, p => p[0]), [ay, by] = d3.extent(pts, p => p[1]);
    const pinH = document.querySelector('.drop .pin').getBoundingClientRect().height || 90, mx = 58, top = pinH + 12, tight = y1 - y0 < pinH + 150, bot = tight ? 32 : 68;
    $('target-name').hidden = tight;                     // the name is already in the header
    const s = Math.min(1.1, (x1 - x0 - 2 * mx) / (bx - ax || 1), Math.max(40, y1 - y0 - top - bot) / (by - ay || 1));
    const nx = (x0 + x1) / 2, ny = (y0 + top + y1 - bot) / 2;
    // Move the anchor without moving the picture, then fly.
    const a = map.anchor, X = map.cam.x + (nx - a[0]) / map.cam.s, Y = map.cam.y + (ny - a[1]) / map.cam.s; map.setAnchor(nx, ny); map.set(X, Y, map.cam.s);
    return map.fly((ax + bx) / 2, (ay + by) / 2, s, ms);
  };
  $('drop0').hidden = $('drop1').hidden = false; $('drop0').style.visibility = $('drop1').style.visibility = 'hidden';
  if (here.length > 1) { const d = map.lines[0].pts[0][0] - map.lines[1].pts[0][0]; $('drop0').classList.add(d < 0 ? 'tl' : 'tr'); $('drop1').classList.add(d < 0 ? 'tr' : 'tl'); }
  // Put the city's name on a side no pin covers.
  const label = () => {
    const el = $('target-name'), w = el.offsetWidth, h = el.offsetHeight; if (!w) return;
    const P = map.lines.map(l => { const [a, b] = map.screen(...l.pts[0]), [c, d] = map.screen(gx, gy); return [a - c, b - d]; });
    const ph = $('drop0').querySelector('.pin').clientHeight || 90, [tx] = map.screen(gx, gy), k = Math.round((map.cam.x - gx) / map.W) * map.W * map.cam.s;
    const spots = [[0, 24], [30 + w / 2, -h / 2], [-30 - w / 2, -h / 2], [0, -26 - h], [0, 24 + Math.max(0, ...P.map(p => p[1]))]];
    const hits = ([x, y]) => P.filter(([a, b]) => Math.abs(a - x) < w / 2 + ph * .45 && b > y - 6 && b - ph * 1.05 < y + h).length + (tx + k + x - w / 2 < 6 || tx + k + x + w / 2 > innerWidth - 6 ? 1 : 0);
    const [x, y] = spots.reduce((m, s) => hits(s) < hits(m) ? s : m); el.style.left = x + 'px'; el.style.top = y + 'px';
  };
  map.onframe = () => {
    const k = Math.round((map.cam.x - gx) / map.W) * map.W, put = (el, x, y) => { const [a, b] = map.screen(x + k, y); el.style.transform = `translate(${a}px,${b}px)`; };
    for (const l of map.lines) put($('drop' + l.who), ...l.pts[0]);
    put($('target'), gx, gy); label();
  };
  refit = ms => frameUp(ms || 0);
  await wait(calm ? 0 : 250); if (gone()) return;
  await frameUp(1250); if (gone()) return;
  for (const p of here) { const el = $('drop' + p); el.style.visibility = ''; el.classList.add('fall'); }
  if (here.length) { await wait(320); if (gone()) return; $('map').classList.add('thump'); setTimeout(() => $('map').classList.remove('thump'), 320); }
  $('who').textContent = 'And the city is…';
  await wait(1000); if (gone()) return;

  // Both lines grow at the same speed, so the closer pin gets there first and the other keeps counting.
  let found = false;
  const find = () => {
    if (found) return; found = true;
    map.tile = {parts: map.countryTile(c.shape), x: gx, up: 0};
    tween(420, t => { if (map.tile) map.tile.up = 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; });
    $('target').hidden = false; $('target').classList.add('in'); $('who').textContent = 'Here it is';
  };
  const far = Math.max(0, ...here.map(p => rec.dist[p])), near = Math.min(...here.map(p => rec.dist[p])), arrived = new Set();
  if (here.length) await tween(1300 + Math.min(1500, far / 4), t => {
    if (gone()) return;
    const d = far * (t < .15 ? .3 * t : .045 + .955 * ((t - .15) / .85) ** 1.7);
    for (const l of map.lines) {
      const D = rec.dist[l.who], now = t === 1 ? D : Math.min(D, d); l.f = D ? now / D : 1;
      const b = box(l.who).querySelector('b'); b.textContent = fmt(now) + ' km'; fitKm(b);
      if (now >= D && !arrived.has(l.who)) { arrived.add(l.who); if (!calm) box(l.who).animate([{transform: 'scale(1)'}, {transform: 'scale(1.1,.9)'}, {transform: 'scale(1)'}], {duration: 260}); }
    }
    if (d >= near || t === 1) find();
  });
  if (gone()) return;
  find(); await wait(here.length ? 420 : 700); if (gone()) return;

  const [a, b] = rec.dist, v = $('verdict'), bull = d => d != null && d <= BULL;
  if (solo) {
    box(0).querySelector('small').textContent = `${points(a)} points out of 100`;
    v.innerHTML = a == null ? `Next time!<small>Counts as the furthest miss, ${fmt(FAR)} km.</small>`
      : bull(a) ? 'Bullseye!' : a < 200 ? 'So close!' : a < 700 ? 'Very near' : a < 2000 ? 'Right part of the world' : a < 5000 ? 'A fair way off' : 'Other side of the world';
  } else {
    for (const p of [0, 1]) if (rec.win.length) box(p).classList.add(rec.win.includes(p) ? 'won' : 'lost');
    v.innerHTML = !rec.win.length ? 'No pins, no point' : rec.win.length > 1 ? (bull(a) && bull(b) ? 'Double bullseye!<small>Both within 25 km, so a point each.</small>' : 'Dead level!<small>A point each.</small>')
      : `${NAME[rec.win[0]]} takes it${bull(rec.dist[rec.win[0]]) ? '<small>Bullseye! Within 25 km.</small>' : a != null && b != null ? `<small>Closer by ${fmt(Math.abs(Math.round(a) - Math.round(b)))} km.</small>` : `<small>${NAME[1 - rec.win[0]]} gave up.</small>`}`;
  }
  v.className = 'in';
  for (const p of here) { $('drop' + p).classList.remove('fall'); if (solo ? a < 700 : rec.win.includes(p)) $('drop' + p).classList.add('won'); }
  map.input = true;                                     // look around while the result is up
}
function fitKm(b) { b.style.fontSize = b.scrollWidth > b.clientWidth ? '29px' : b.style.fontSize; }

/* ---------- The end ---------- */
let shareText = '';
function finish(log, score, solo) {
  clearBoard(); show('end'); const end = $('end'), daily = !seed; end.scrollTop = 0;
  const total = p => log.reduce((a, g) => a + (g.dist[p] ?? FAR), 0), T = [total(0), total(1)], pts = log.reduce((a, g) => a + points(g.dist[0]), 0);
  const when = daily ? new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'long'}) : 'an extra five';
  $('end-kicker').textContent = daily ? `Today's five, ${when}` : 'An extra five'; $('end-note').textContent = '';
  let win = null;
  if (solo) {
    $('end-title').textContent = `${fmt(T[0])} km`; $('end-score').textContent = `${pts} points out of 500`;
    $('end-note').textContent = 'Your total distance over five cities. Lower is better.';
  } else {
    // Level on points: the smaller total distance decides.
    win = score[0] !== score[1] ? +(score[1] > score[0]) : Math.round(T[0]) !== Math.round(T[1]) ? +(T[1] < T[0]) : null;
    $('end-title').textContent = win == null ? "It's a draw" : `${NAME[win]} wins`;
    $('end-score').textContent = win == null ? `${score[0]} – ${score[1]}` : `${score[win]} – ${score[1 - win]}`;
    if (score[0] === score[1]) $('end-note').textContent = win == null ? 'Level on points and on distance.' : `Level on points, so total distance decides: ${NAME[win]} was ${fmt(Math.abs(T[0] - T[1]))} km closer.`;
  }
  win == null ? delete end.dataset.win : end.dataset.win = win;
  end.classList.toggle('solo', solo);
  $('heropins').innerHTML = (win == null && !solo ? [0, 1] : [win ?? 0]).map(p => use('pin' + p)).join('');
  $('recap').innerHTML = log.map(g => `<li><span class="c">${g.c.cap[0]}</span>` + (solo
    ? `<span class="d">${g.dist[0] == null ? 'No pin' : fmt(g.dist[0]) + ' km'}</span><span class="pt">${points(g.dist[0])}</span>`
    : [0, 1].map(p => `<span class="d ${g.win.includes(p) ? 'w' : ''}">${use('tok' + p)}${g.dist[p] == null ? 'No pin' : fmt(g.dist[p]) + ' km'}</span>`).join('')) + '</li>').join('');
  const link = new URL(location.pathname, location.origin); if (seed) link.searchParams.set('seed', seed);
  shareText = `Pin the capital, ${when}\n` + (solo
    ? `${fmt(T[0])} km off in total, ${pts}/500\n${log.map(g => { const p = points(g.dist[0]); return p === 100 ? '🎯' : p >= 70 ? '🟩' : p >= 35 ? '🟨' : '⬜'; }).join('')}`
    : `Red ${score[0]} – ${score[1]} Blue\n${log.map(g => g.win.length > 1 ? '🟣' : g.win.length ? ['🔴', '🟦'][g.win[0]] : '⬜').join('')}`) + `\n${link}`;
  $('share').textContent = 'Share'; confetti(solo ? [0] : win == null ? [0, 1] : [win]);
}
$('share').onclick = async () => {
  try {
    if (navigator.share) { await navigator.share({text: shareText}); return; }
    await navigator.clipboard.writeText(shareText); $('share').textContent = 'Copied';
  } catch (e) { if (e.name !== 'AbortError') $('share').textContent = "Couldn't share"; }
  setTimeout(() => { $('share').textContent = 'Share'; }, 1800);
};
$('again').onclick = () => { seed = newSeed(); starter = 1 - starter; match(); };
function confetti(who) {
  $('chips').innerHTML = ''; if (calm) return;
  for (let i = 0; i < 30; i++) {
    $('chips').insertAdjacentHTML('beforeend', use('tok' + who[i % who.length])); const el = $('chips').lastChild, x = Math.random() * innerWidth;
    el.animate([{transform: `translate(${x}px,0) rotate(0)`}, {transform: `translate(${x + 80 * Math.random() - 40}px,${innerHeight + 90}px) rotate(${Math.random() * 900 - 450}deg) rotateX(700deg)`}],
      {duration: 1500 + Math.random() * 1500, delay: Math.random() * 700, easing: 'cubic-bezier(.4,.1,.8,.8)', fill: 'both'}).onfinish = () => el.remove();
  }
}

/* ---------- Keyboard, resizing, loading ---------- */
addEventListener('keydown', e => {
  if (!map?.input || $('play').hidden || !$('pass').hidden) return;
  const d = {ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[e.key], step = e.shiftKey ? 8 : 48;
  if (d) { map.stop(); map.pan(d[0] * step, d[1] * step); map.onmoved?.(); e.preventDefault(); }
  else if (e.key === '+' || e.key === '=') { map.zoomBy(1.4); map.onmoved?.(); }
  else if (e.key === '-') { map.zoomBy(1 / 1.4); map.onmoved?.(); }
  else if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') ($('tray').hidden ? $('drop') : $('next')).click();
});
$('zin').onclick = () => { map.zoomBy(1.7); map.onmoved?.(); };
$('zout').onclick = () => { map.zoomBy(1 / 1.7); map.onmoved?.(); };
function resized() {
  map.size(); if ($('play').hidden) { if (!$('home').hidden) home(); return; }
  fit($('city'));
  if (!$('tray').hidden) { refit?.(); return; }
  const [x0, x1, y0, y1] = room(); map.setAnchor((x0 + x1) / 2, (y0 + y1) / 2 + 20); map.cam.s = Math.max(map.cam.s, map.minS());
  $('aim').style.transform = `translate(${map.anchor[0]}px,${map.anchor[1]}px)`;
}
load().then(w => {
  world = w; map = createMap($('map'), w); map.size(); new ResizeObserver(resized).observe($('map'));
  $('start').disabled = false; home();
  if (url.hostname === 'localhost') window.__t = {map, five: s => five(world, s), points, winners, route, km, live: () => live};   // for scripted checks
}).catch(e => { console.error(e); $('start').textContent = 'The map did not load'; $('rules').textContent = 'Check your connection, then reload the page.'; });
