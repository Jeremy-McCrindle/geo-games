import {load, pick} from '../shared/kit.js';
import {pairs, steps, ways, shortest} from './routes.js';
import {makeMap} from './map.js';
import {strip, column, compareSvg, poster} from './diagram.js';

const $ = id => document.getElementById(id);
const kit = await load(), {byId} = kit, all = pairs(byId);
const map = makeMap(kit, $('map')), stage = $('stage');
const calm = matchMedia('(prefers-reduced-motion:reduce)'), laptop = matchMedia('(min-width:1000px)');
const name = id => byId.get(id).name;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let seed, daily, from, dest, left, line, over, busy = 0, hot = null, view = {rings: [], more: [], sign: null}, growing = null, intro = false, best = null, picture = null;

// ---------- a round
function start(s) {
  seed = s; daily = s === undefined;
  [from, dest] = pick(all, 'crossing', s);
  left = steps(byId, dest); line = [from]; over = false; best = picture = null; hot = null;
  document.body.classList.remove('over');
  $('end').hidden = true; $('strip').hidden = false;
  $('from').textContent = name(from); $('to').textContent = name(dest);
  sure(false);
  $('msg').textContent = 'Tap a neighbour to cross into it. Cross as few borders as you can.';
  board(true); diagram();
  map.resize(); clearRings();
  // Open on the whole journey, then move in on the first stop.
  const [w, h] = map.size, wide = map.span([from, dest], Math.min(w, h) * .2);
  map.cam = calm.matches ? framed() : wide;
  intro = !calm.matches; redraw();
  const run = ++busy;
  setTimeout(() => run === busy && glide(framed(), 1300, null, () => { intro = false; settle(); }), intro ? 1300 : 0);
}
const here = () => line.at(-1);
const framed = seedPoint => map.frame(here(), dest, signSize(), seedPoint);

function go(id) {
  if (busy < 0 || over || !byId.get(here()).nb.includes(id)) return;
  const pair = [here(), id], next = map.frame(id, dest, signSize(id));
  hot = null; clearRings(); sure(false);
  growing = {pair, t: 0};
  if (id === dest) return finish(true, pair);
  glide(next, 1050, t => { growing.t = Math.min(1, t / .8); }, () => {
    growing = null; line.push(id); board(); diagram(); settle(); arrivedText();
  }, true);
}
const nearest = (pts, to) => d3.least(pts, p => Math.hypot(p[0] - to[0], p[1] - to[1]));

function arrivedText() {
  const n = byId.get(here()).nb.length, shown = view.rings.length;
  $('msg').textContent = left.get(here()) === 1 ? `${name(dest)} is next door. Which one is it?`
    : n === 1 ? `${name(here())} has one land neighbour, the way you came in.`
    : `${name(here())} has ${n} land neighbours` + (shown < n ? `, ${shown} in view.` : '.') + (line.length === 2 ? ' Distances run border to border.' : '');
}

function finish(arrived, pair) {
  over = true;
  const end = () => {
    if (pair) line.push(pair[1]);
    growing = null;
    best = shortest(byId, left, from, line);
    board();
    result(arrived);
    document.body.classList.add('over');
    $('strip').hidden = true; $('end').hidden = false;
    drawEnd(arrived);
    map.resize(); redraw();
    glide(map.overview([line, best], endPad()), 1200, null, () => redraw());
  };
  if (!pair) return end();
  const p = map.cap(pair[1]), c = map.cam;
  board(false, line.length);
  glide({...c, x: p[0], y: p[1]}, 1100, t => { growing.t = Math.min(1, t / .85); }, end, true);
}
const endPad = () => Math.min(56, map.size[1] * .17);

function result(arrived) {
  const n = line.length - 1, min = left.get(from), k = ways(byId, left, from);
  const lines = k === 1 ? 'It is the only line that short.' : `${k} different lines are that short.`;
  $('headline').textContent = !arrived ? `Line ends in ${name(here())}` : n === min ? `${plural(n, 'border')}, the fewest possible` : `${plural(n, 'border')}. The shortest line has ${min}`;
  $('detail').textContent = !arrived ? `A shortest line to ${name(dest)} crosses ${plural(min, 'border')}. ${lines}`
    : n === min ? lines : `${lines} This one is the closest to yours.`;
}
let arrivedAtEnd = true;
function drawEnd(arrived = arrivedAtEnd) {
  arrivedAtEnd = arrived;
  $('diagram').innerHTML = compareSvg(line, best, name, $('diagram').clientWidth, $('diagram').clientHeight, arrived);
  $('diagram').scrollTop = 0;
  const n = line.length - 1, min = left.get(from);
  picture = null;
  const mine = line;
  poster({mine: line, best, from: name(from), to: name(dest), arrived,
    head: arrived ? `${plural(n, 'border')} crossed` : `Stopped after ${plural(n, 'border')}`, sub: `Shortest line: ${plural(min, 'border')}`})
    .then(f => { if (line === mine) picture = f; }).catch(() => {});
}

// ---------- board and strip
function flaps(el, text, size) {
  const old = [...el.children].map(s => s.textContent);
  el.innerHTML = '';
  [...text].forEach((ch, i) => {
    const s = document.createElement('span'); s.style.setProperty('--w', size + 'px'); s.textContent = ch; el.append(s);
    if (calm.matches || old[i] === ch) return;
    let n = 2 + Math.min(9, i);
    s.textContent = old[i] || ' ';
    const turn = () => { s.textContent = n ? 'ABCDEFGHIJKLMNOPRSTUVWYZ'[Math.floor(Math.random() * 24)] : ch; s.classList.remove('tick'); void s.offsetWidth; s.classList.add('tick'); if (n-- > 0) setTimeout(turn, 45); };
    if (/\d/.test(ch)) n = 0;
    turn();
  });
}
function board(first, count = line.length - 1) {
  const at = name(here()).toUpperCase(), room = $('now-flaps').clientWidth || 280;
  const n = Math.max(at.length, 12);
  flaps($('now-flaps'), at.padEnd(n), Math.min(matchMedia('(max-height:600px)').matches ? 19 : 22, Math.floor((room - n * 2) / n)));
  flaps($('count-flaps'), String(count).padStart(2, '0'), innerWidth >= 700 && !laptop.matches ? 32 : 25);
  $('count-text').textContent = `${plural(count, 'border')} crossed`;
  if (first) $('stops').scrollTo(0, 0);
}
function diagram() {
  const el = $('stops'), names = line.map(name);
  $('dest-name').textContent = name(dest);
  el.innerHTML = laptop.matches ? column(names, 340) : strip(names, $('line').clientHeight, innerWidth >= 700);
  el.scrollTo({left: 1e5, top: 1e5, behavior: calm.matches || line.length < 3 ? 'auto' : 'smooth'});
}

// ---------- the sign to the destination
function fillSign(id) {
  const km = kit.borderKm(byId.get(id), byId.get(dest));
  $('sign').querySelector('b').textContent = name(dest);
  $('sign').querySelector('i').textContent = left.get(id) === 1 ? 'next door' : km < 25 ? 'under 25 km' : `${(km < 1000 ? Math.round(km / 25) * 25 : Math.round(km / 100) * 100).toLocaleString('en')} km`;
}
function signSize(id = here()) {
  const s = $('sign'); s.hidden = false; fillSign(id);
  const size = [s.offsetWidth, s.offsetHeight];
  fillSign(here());
  return size;
}

// ---------- drawing and rings
let queued = false;
function redraw() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const cur = here();
    map.draw({cur, dest, line, been: new Set(line), near: new Set(over || intro ? [] : byId.get(cur).nb), hot, over, intro, short: over ? best : null, growing, rings: view.rings, more: view.more, sign: view.sign, signSize: view.signSize});
  });
}
function clearRings() { view = {rings: [], more: [], sign: null}; $('rings').classList.add('off'); $('sign').classList.add('off'); }
function settle(quiet) {
  if (over) return redraw();
  const size = signSize();
  view = {...map.layout(here(), dest, size), signSize: size};
  const box = $('rings'), focus = document.activeElement?.dataset?.id, cur = map.sx(map.cap(here()));
  box.innerHTML = '';
  const turn = r => (Math.atan2(r.x - cur[0], cur[1] - r.y) + Math.PI * 2) % (Math.PI * 2);
  const WAY = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  [...view.rings].sort((a, b) => turn(a) - turn(b)).forEach((r, i) => {
    const b = document.createElement('button'), been = line.includes(r.id);
    b.type = 'button'; b.className = 'ring' + (been ? ' been' : ''); b.dataset.id = r.id;
    b.setAttribute('aria-label', been ? `Back to ${name(r.id)}` : `Unnamed neighbour to the ${WAY[Math.round(turn(r) / Math.PI * 4) % 8]}`);
    b.style.transform = `translate(${r.x}px,${r.y}px)`; b.style.setProperty('--d', quiet ? '0s' : i * .025 + 's');
    if (quiet) b.style.setProperty('animation', 'none');
    box.append(b);
  });
  view.more.forEach((m, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'more'; b.dataset.more = i;
    const arrow = '→↘↓↙←↖↑↗'[(Math.round(m.ang / Math.PI * 4) + 8) % 8];
    b.textContent = `${m.ids.length} more ${arrow}`;
    b.setAttribute('aria-label', `Show ${plural(m.ids.length, 'more neighbour')}`);
    b.style.transform = `translate(${m.x}px,${m.y}px)`;
    box.append(b);
  });
  const s = $('sign');
  s.style.transform = `translate(${view.sign.x - size[0] / 2}px,${view.sign.y - size[1] / 2}px)`;
  s.querySelector('svg').style.transform = `rotate(${view.sign.ang}rad)`;
  s.classList.remove('off'); box.classList.remove('off');
  if (focus) (box.querySelector(`[data-id="${focus}"]`) || box.firstChild)?.focus({preventScroll: true});
  redraw();
}

function glide(to, ms, tick, done, lock) {
  const run = Math.abs(busy) + 1; busy = lock ? -run : run;
  const token = busy, at = map.zoom(map.cam, to), t0 = performance.now(), dur = calm.matches ? 1 : ms;
  const step = now => {
    if (token !== busy) return;
    const t = Math.min(1, Math.max(0, (now - t0) / dur));
    map.cam = at(d3.easeCubicInOut(t)); tick && tick(t); redraw();
    if (t < 1) return requestAnimationFrame(step);
    map.cam = to; busy = run; done && done();
  };
  requestAnimationFrame(step);
}
function showMore(i) {
  const m = view.more[i]; if (!m) return;
  const c = map.cam, pts = m.ids.map(id => nearest(map.border(here(), id), [c.x, c.y])), p = nearest(pts, [c.x, c.y]);
  clearRings(); glide(framed(p), 700, null, () => { settle(); arrivedText(); });
}

// ---------- fingers, mouse and keys
const touches = new Map();
let moved = false, pressed = null, press = null;
const at = e => { const b = stage.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
const ringAt = ([x, y]) => { const r = d3.least(view.rings, r => Math.hypot(r.x - x, r.y - y)); return r && Math.hypot(r.x - x, r.y - y) <= 23 ? r.id : null; };
function pointAt(p) {
  const r = ringAt(p); if (r) return r;
  return map.hit(...p);
}
stage.addEventListener('pointerdown', e => {
  if (busy < 0 || intro || e.button) return;
  busy = Math.abs(busy) + 1; // a finger on the map stops any glide
  stage.setPointerCapture(e.pointerId); touches.set(e.pointerId, at(e));
  if (touches.size === 1) { moved = false; press = at(e); pressed = e.target.closest?.('.more')?.dataset.more ?? null; hot = over ? null : ringAt(press); mark(); }
  else moved = true;
});
stage.addEventListener('pointermove', e => {
  const p = at(e);
  if (!touches.has(e.pointerId)) { if (e.pointerType === 'mouse' && !over && busy >= 0 && view.rings.length) hover(p); return; }
  const before = [...touches.values()], old = touches.get(e.pointerId);
  if (!moved && Math.hypot(p[0] - press[0], p[1] - press[1]) < 9) return;
  if (!moved) { moved = true; hot = null; stage.classList.add('drag'); clearRings(); touches.set(e.pointerId, p); return redraw(); }
  touches.set(e.pointerId, p);
  const now = [...touches.values()], c = map.cam;
  if (now.length === 1) map.cam = {...c, x: c.x - (p[0] - old[0]) / c.k, y: c.y - (p[1] - old[1]) / c.k};
  else {
    const mid = l => [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2], len = l => Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]);
    zoomAt(mid(before), mid(now), len(now) / Math.max(1, len(before)));
  }
  if (view.rings.length) clearRings();
  redraw();
});
function zoomAt(a, b, f) {
  const p = map.world(...a), k = Math.max(.12, Math.min(14, map.cam.k * f)), [w, h] = map.size;
  map.cam = {x: p[0] - (b[0] - w / 2) / k, y: p[1] - (b[1] - h / 2) / k, k};
}
function lift(e) {
  if (!touches.delete(e.pointerId) || touches.size) return;
  stage.classList.remove('drag');
  if (moved) return settle(true);
  hot = null; mark();
  if (e.type === 'pointercancel' || over) return redraw();
  if (pressed !== null) return showMore(+pressed);
  if (!view.rings.length) return settle(true);
  choose(pointAt(press));
}
stage.addEventListener('pointerup', lift);
stage.addEventListener('pointercancel', lift);
function choose(id) {
  redraw();
  if (!id) return;
  if (id === here()) $('msg').textContent = `You are in ${name(id)}. Tap one of its neighbours.`;
  else if (byId.get(id).nb.includes(here())) go(id);
  else $('msg').textContent = `No shared border with ${name(here())}. Pick a country with a ring.`;
}
function hover(p) {
  const id = pointAt(p), h = id && view.rings.some(r => r.id === id) ? id : null;
  stage.style.cursor = h ? 'pointer' : '';
  if (h !== hot) { hot = h; mark(); redraw(); }
}
function mark() { for (const b of $('rings').children) b.classList.toggle('hot', !!hot && b.dataset.id === hot); }
stage.addEventListener('pointerleave', () => { if (hot) { hot = null; mark(); redraw(); } });
let wheeling;
stage.addEventListener('wheel', e => {
  e.preventDefault();
  if (busy < 0 || intro) return;
  busy = Math.abs(busy) + 1;
  if (view.rings.length) clearRings();
  zoomAt(at(e), at(e), Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * .004)); redraw();
  clearTimeout(wheeling); wheeling = setTimeout(() => busy >= 0 && settle(true), 160);
}, {passive: false});
// Ring buttons answer the keyboard here; fingers and the mouse are handled above.
$('rings').addEventListener('click', e => {
  if (e.detail) return;
  const b = e.target.closest('button'); if (!b) return;
  b.dataset.id ? go(b.dataset.id) : showMore(+b.dataset.more);
});
$('rings').addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) { hot = e.target.dataset.id || null; mark(); redraw(); } });
addEventListener('keydown', e => {
  const dir = {ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key];
  if (!dir || over || !view.rings.length || e.target.closest?.('#diagram')) return;
  e.preventDefault();
  const f = view.rings.find(r => r.id === document.activeElement?.dataset?.id), o = f ? [f.x, f.y] : map.sx(map.cap(here()));
  const to = d3.least(view.rings.filter(r => r !== f), r => {
    const dx = r.x - o[0], dy = r.y - o[1], along = dx * dir[0] + dy * dir[1];
    return along > 4 ? along + 2 * Math.abs(dx * dir[1] - dy * dir[0]) : Infinity;
  });
  if (to && (to.x - o[0]) * dir[0] + (to.y - o[1]) * dir[1] > 4) $('rings').querySelector(`[data-id="${to.id}"]`)?.focus();
});

// ---------- buttons
let asked = false;
function sure(on) { asked = on; $('giveup').textContent = on ? 'Show the route?' : 'Give up'; $('giveup').classList.toggle('sure', on); }
$('giveup').onclick = () => {
  if (over || busy < 0 || intro) return;
  if (!asked) return sure(true);
  sure(false); clearRings(); finish(false);
};
$('again').onclick = () => start(Math.random().toString(36).slice(2, 8));
$('share').onclick = async () => {
  const n = line.length - 1, min = left.get(from), arrived = here() === dest;
  const url = new URL(location.pathname, location.origin); if (!daily) url.searchParams.set('seed', seed);
  const day = daily ? new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'long'}) + ': ' : '';
  const text = `${day}${name(from)} to ${name(dest)} by land\n` +
    '◉' + line.slice(1).map((id, i) => '━' + (id === dest ? '◉' : left.get(id) < left.get(line[i]) ? '●' : '○')).join('') + (arrived ? '' : '━✕') +
    `\n${arrived ? plural(n, 'border') : `Stopped after ${plural(n, 'border')}`}, shortest ${min}\n${url}`;
  const say = t => { $('share').textContent = t; setTimeout(() => $('share').textContent = 'Share the line', 1800); };
  try {
    if (navigator.share) return await navigator.share(picture && navigator.canShare?.({files: [picture]}) ? {text, files: [picture]} : {text});
  } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); say('Copied'); } catch { say('Could not copy'); }
};
let sized = '';
new ResizeObserver(() => {
  const [w, h] = [stage.clientWidth, stage.clientHeight], key = w + 'x' + h;
  if (key === sized || !line) return;
  const first = !sized; sized = key;
  if (first) return;
  map.resize();
  if (busy < 0 || intro) return redraw();
  if (over) { drawEnd(); map.cam = map.overview([line, best], endPad()); return redraw(); }
  diagram(); board(); map.cam = framed(); settle(true);
}).observe(stage);

const wanted = new URLSearchParams(location.search).get('seed');
start(wanted ?? undefined);
// For scripted play.
window.crossing = {kit, map, go, start, settle, get state() { return {line, dest, left, over, busy, intro, view, from, best, picture}; },
  put(id, to) { line = [id]; if (to) { dest = to; left = steps(byId, to); } over = false; intro = false; busy = Math.abs(busy) + 1; map.cam = framed(); settle(true); return view; }};
