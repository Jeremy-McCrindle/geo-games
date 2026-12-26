import {load, norm, search, outline as shapeOf, daily, km, bearing, pick, hash} from './kit.js';
import {encode, decode, merge, rank, isDay, MAX_PLAYERS} from './challenge.js';
import {network} from './routes.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const icon = name => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS(s.namespaceURI, 'use'); u.setAttribute('href', '#' + name); s.append(u); s.setAttribute('aria-hidden', 'true'); return s; };
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- saved on this device ---------- */
const store = {
  get(k, or) { try { return JSON.parse(localStorage.getItem('geo.' + k)) ?? or; } catch { return or; } },
  set(k, v) { try { localStorage.setItem('geo.' + k, JSON.stringify(v)); } catch { /* private window: play on without saving */ } },
};
const prefs = {theme: 'auto', units: 'km', contrast: 'normal', ...store.get('prefs', {})};
const dark = matchMedia('(prefers-color-scheme: dark)');
function applyPrefs() {
  const r = document.documentElement;
  r.dataset.theme = prefs.theme === 'auto' ? (dark.matches ? 'dark' : 'light') : prefs.theme;
  r.dataset.contrast = prefs.contrast;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(r).getPropertyValue('--bg').trim();
}
applyPrefs();

/* ---------- words and numbers ---------- */
const num = n => new Intl.NumberFormat().format(n);
const far = d => prefs.units === 'km' ? `${num(Math.round(d))}\u00a0km` : `${num(Math.round(d * .621371))}\u00a0mi`;
const dayKey = (d = new Date()) => d.toLocaleDateString('en-CA');
const dayName = key => new Date(key + 'T12:00').toLocaleDateString(undefined, {month: 'long', day: 'numeric'});
// Six steps, most of them close to the answer, where they help.
const step = d => d < 400 ? 5 : d < 1000 ? 4 : d < 2200 ? 3 : d < 4200 ? 2 : d < 7500 ? 1 : 0;
const heat = d => `var(--h${step(d)})`;

/* ---------- the games ---------- */
const W = await load().catch(() => {
  $('loading').replaceChildren('The map did not load. ', el('button', {className: 'link', onclick: () => location.reload()}, 'Try again'));
  throw new Error('world.json did not load');
});
$('loading').remove();
const known = W.countries.filter(c => !c.tiny && c.pop > 3e6 && c.id !== 'ISR' && c.id !== 'PSE');
// Their outlines depend on whose claim is drawn, so they are never the answer in Shapes.
const disputed = ['UKR', 'MAR', 'IND', 'PAK'];
// Chad's flag is all but Romania's, and Afghanistan has two in use. A flag needs a file from tools/build-flags.mjs.
const unfair = {shapes: disputed, flags: ['TCD', 'AFG']};
const twins = {ROU: 'TCD', IDN: 'MCO'};   // answer: a look-alike, which costs no guess
const land = network(W.countries);
let routes;   // worked out the first time it is needed
const poolFor = name => name === 'routes' ? routes ??= land.puzzles(known) : known.filter(c => !unfair[name]?.includes(c.id));
const city = c => [c.cap[1], c.cap[2]];
const country = {
  label: c => c.name, note: () => '', keys: c => c.keys,
  gap: (a, b) => W.borderKm(a, b), text: d => d ? far(d) : 'Borders it', ask: 'Country',
};
const GAMES = {
  countries: {
    ...country, title: 'Countries', line: 'Find the hidden country', tile: '#f6b26b', board: 'globe', max: 0,
    first: 'Guess any country to begin.',
    how: ['Guess a country. It lights up on the globe.', 'The darker the colour, the closer it is.', 'Distance is measured between the nearest borders.'],
    sample: ['JPN', ['BRA', 'IND', 'KOR']],
  },
  capitals: {
    title: 'Capitals', line: 'Find the hidden capital', tile: '#8ab8e6', board: 'globe', max: 0,
    label: c => c.cap[0], note: c => c.name, keys: c => [...c.capKeys, ...c.keys],
    gap: (a, b) => a === b ? 0 : Math.max(1, km(city(a), city(b))), text: far, ask: 'Capital city',
    first: 'Guess any capital to begin.',
    how: ['Guess a capital city. It is marked on the globe.', 'The darker the colour, the closer it is.', 'Type a country to find its capital.'],
    sample: ['EGY', ['PER', 'IND', 'GRC']],
  },
  shapes: {
    ...country, title: 'Shapes', line: 'Guess it from the outline', tile: '#93c98f', board: 'shape', max: 6,
    first: 'Which country is this?',
    how: ['You have 6 guesses.', 'Each guess shows how far away the country is, and which way to go on a map.', 'The last number is how close you are: 100% is correct.'],
    sample: ['ITA', ['ESP']],
  },
  flags: {
    ...country, title: 'Flags', line: 'Guess it from the flag', tile: '#f3d36b', board: 'flag', max: 6,
    first: 'Whose flag is this?',
    how: ['You have 6 guesses. Each miss uncovers another piece of the flag.', 'Each guess shows how far away the country is, and which way to go on a map.', 'The last number is how close you are: 100% is correct.'],
    sample: ['ITA', ['ESP']],
  },
};
GAMES.routes = {
  ...country, title: 'Routes', line: 'Join two countries by land', tile: '#c6a8e2', board: 'globe', route: true, max: 0,
  limit: a => a.between + 4, first: () => `Join ${round.answer.name} by land.`,
  how: ['Name the countries you would cross to get from one end to the other, in any order.', 'Every guess says whether it lies on a shortest route.', 'You can go a longer way round, but you have only 4 guesses to spare.', 'Every land border counts, even one with a detached part, such as Poland and Russia’s. Overseas territories do not.'],
};
/** What a guess is worth: 'x' for right, or a heat step from 0 to 5. */
const worth = c => G.route ? {0: 'x', 1: 2}[land.extra(c, round.answer)] ?? 0 : c === round.answer ? 'x' : step(G.gap(c, round.answer));
const limit = () => G.limit?.(round.answer) ?? G.max;
const longer = n => n === 0 ? 'On a shortest route' : n === 1 ? '1 country longer' : n === Infinity ? 'No land route' : 'Off the route';
const percent = d => d === 0 ? 99 : Math.max(0, Math.min(99, Math.floor(100 - d / 200)));

let G = null, id = null, round = null;   // the game's rules, its name, and the round in play

/* ---------- a round ---------- */
function begin(name, seed) {
  id = name; G = GAMES[name];
  const day = dayKey();
  const today = store.get('day.' + name), begun = seed && today?.day === seed && !today.over;   // yesterday's round, still going
  round = {seed: seed ?? day, daily: !seed || begun, guesses: [], over: null};
  round.board = store.get('boards', {})[roundKey()] ?? [];
  round.answer = isDay(round.seed) ? daily(poolFor(name), name, round.seed) : pick(poolFor(name), name, seed);
  const kept = store.get('played', {})[roundKey()], s = kept ? {...kept, day: round.seed} : store.get(slot());
  if (s?.day === round.seed) { round.guesses = s.guesses.map(x => W.byId.get(x)).filter(Boolean); round.over = s.over; if (s.over && !kept) keep('played', {guesses: s.guesses, over: s.over}); }
  $('q').value = ''; hits = []; showHits();
  $('q').placeholder = G.ask + '…'; $('q').setAttribute('aria-label', G.ask);
  const last = round.guesses.at(-1);
  if (G.route) cam.both(round.answer); else cam.set(round.over ? round.answer : last || null, true, round.over ? close(round.answer) : 1);
  say(round.over ? '' : G.route ? G.first : last ? '' : rivals().length ? goal() : G.first);
  paint(false);
}
const close = c => c.area > 2e6 ? 1 : c.area > 3e5 ? 1.8 : 3;   // how far to zoom in on the answer
const roundKey = () => `${id}/${round.seed}`;
/** Files something under this round: 'played' holds your finished rounds, 'boards' your friends' results. */
function keep(shelf, value) {
  const others = Object.entries(store.get(shelf, {})).filter(([k]) => k !== roundKey()).slice(-99);
  store.set(shelf, Object.fromEntries([...others, [roundKey(), value]]));
}
const slot = () => (round.daily ? 'day.' : 'free.') + id;
function save() {
  if (round.daily && store.get(slot())?.day > round.seed) return;   // another tab has moved on to a newer day
  store.set(slot(), {day: round.seed, guesses: round.guesses.map(c => c.id), over: round.over});
}

function guess(c) {
  if (round.over) return;
  if (round.guesses.includes(c)) return toast('Already guessed');
  if (id === 'flags' && twins[round.answer.id] === c.id) return toast(`${c.name} has almost the same flag. Try another country`);
  if (G.route && (c === round.answer.from || c === round.answer.to)) return toast(`${c.name} is one of the two ends`);
  const best = G.route ? 0 : Math.min(...round.guesses.map(g => G.gap(g, round.answer)));
  round.guesses.push(c); $('q').value = ''; hits = []; showHits();
  const d = G.route ? 0 : G.gap(c, round.answer);
  if (G.route ? land.joined(round.guesses, round.answer) : c === round.answer) finish('won');
  else if (round.guesses.length === limit()) finish('lost');
  else if (G.route) { save(); paint(true); }
  else {
    save();
    say(round.guesses.length === 1 ? () => `${G.label(c)}: ${G.text(d)}` : d < best ? `${G.label(c)} is closer` : d > best ? `${G.label(c)} is no closer` : `${G.label(c)} is just as close`);
    cam.set(c); paint(true);
  }
  if (matchMedia('(pointer: coarse)').matches) $('q').blur();
}
function finish(how) {
  const had = store.get(slot()), counted = had && (had.day > round.seed || had.day === round.seed && had.over);   // finished in another tab
  round.over = how; say(''); save();
  if (round.daily && !counted) {
    const s = store.get('stats.' + id, {played: 0, won: 0, streak: 0, best: 0, last: null, dist: {}});
    const y = new Date(round.seed + 'T12:00'); y.setDate(y.getDate() - 1);
    s.played++;
    if (how === 'won') {
      s.won++; s.streak = s.last === dayKey(y) ? s.streak + 1 : 1; s.best = Math.max(s.best, s.streak); s.last = round.seed;
      s.dist[round.guesses.length] = (s.dist[round.guesses.length] || 0) + 1;
    } else s.streak = 0;
    store.set('stats.' + id, s);
  }
  if (!G.route) cam.set(round.answer, false, close(round.answer));
  paint(true);
  if (!store.get('played', {})[roundKey()]) keep('played', {guesses: round.guesses.map(c => c.id), over: how});
  const r = round; setTimeout(() => { if (round === r && !$('panel').open && (r.daily || rivals().length)) results(); }, calm.matches ? 300 : 1300);
}

/* ---------- drawing the page ---------- */
let said = '';
function say(t) { said = t; $('say').textContent = typeof t === 'function' ? t() : t; }   // a function is asked again when the units change
let toastTimer;
function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 1800); }

function row(c, latest) {
  const m = worth(c), d = G.route ? 0 : G.gap(c, round.answer), right = m === 'x', li = el('li', {className: (right ? 'right ' : '') + (latest ? 'latest' : '')});
  li.style.setProperty('--heat', `var(--h${m})`);
  const name = el('span', {className: 'name'}, G.label(c));
  if (G.max) {
    const way = el('span', {});
    if (right) way.append(icon('i-check'));
    else { const a = icon('i-arrow'), deg = bearing(c.center, round.answer.center); a.style.rotate = Math.round(deg / 45) * 45 + 'deg'; way.append(a); way.setAttribute('role', 'img'); way.setAttribute('aria-label', 'Go ' + ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(deg / 45) % 8]); }
    li.append(name, el('span', {className: 'km'}, right ? far(0) : G.text(d)), way, el('span', {className: 'pc'}, (right ? 100 : percent(d)) + '%'));
    if (!right) li.lastChild.style.color = step(d) > 3 ? '#fff' : '#1a1a1a';
  } else {
    const chip = el('i', {}, right ? icon('i-check') : String(round.guesses.indexOf(c) + 1));
    if (!right) chip.style.color = m > 3 ? '#fff' : '#1a1a1a';
    li.append(chip, name, el('span', {className: 'km'}, G.route ? longer(land.extra(c, round.answer)) : right ? 'Correct' : G.text(d)));
  }
  return li;
}
function paint(moved) {
  document.body.dataset.board = G.board; document.body.dataset.rows = G.max ? 'table' : 'list';
  const {guesses, over, answer} = round, last = guesses.at(-1);
  $('title').replaceChildren(G.title); if (!round.daily) $('title').append(el('small', {}, rivals().length ? 'Challenge' : isDay(round.seed) ? dayName(round.seed) : 'Unlimited'));
  cv.hidden = G.board === 'flag'; $('flag').hidden = !cv.hidden; $('flag-error').hidden = true; if (cv.hidden) flag();
  cv.setAttribute('aria-label', G.board === 'shape' ? 'Outline of the hidden country' : 'Globe showing your guesses, which are also listed below. Arrow keys turn it, plus and minus zoom.');
  cv.tabIndex = G.board === 'shape' ? -1 : 0;
  const list = limit() ? guesses : [...guesses].sort((a, b) => (b === answer) - (a === answer) || G.gap(a, answer) - G.gap(b, answer));
  $('rows').replaceChildren(...list.map(c => row(c, moved && c === last)));
  if (!over) for (let i = guesses.length; i < limit(); i++) $('rows').append(el('li', {className: 'slot', ariaHidden: 'true'}));
  $('form').hidden = $('say').hidden = !!over; $('giveup').hidden = !!over || !guesses.length; $('done').hidden = !over;
  if (over) {
    const note = G.note(answer);
    $('done').replaceChildren(el('h2', {tabIndex: -1}, G.label(answer) + (note ? ', ' + note : '')),
      el('p', {}, over === 'won' ? `Solved in ${tries(guesses.length)}` : 'Not solved this time'), G.route ? el('p', {}, reveal()) : '',
      acts());
  }
  armed = false; $('giveup').textContent = 'Give up';
  view.dirty = true;
}
function acts(inPanel) {
  const versus = rivals().length > 0, reply = versus && !full();
  return el('div', {className: 'acts'},
    el('button', {className: 'pill', onclick: reply ? challenge : share}, reply ? 'Send your result' : 'Share'),
    versus ? (inPanel ? '' : el('button', {className: 'pill plain', onclick: results}, 'Scores')) : el('button', {className: 'pill plain', onclick: challenge}, 'Challenge a friend'),
    el('button', {className: 'link', onclick: another}, round.daily ? 'Play unlimited' : 'Play another'));
}
/** The answer in words. */
const reveal = () => G.route ? `A shortest route: ${land.shortest(round.answer).map(c => c.name).join(', ')}.` : `The answer was ${G.label(round.answer)}.`;
const tries = n => n === 1 ? '1 guess' : `${num(n)} guesses`;
const newSeed = () => Math.random().toString(36).slice(2, 8);
function another() { $('panel').close(); location.hash = `${id}/${newSeed()}`; scrollTo(0, 0); }

let armed = false;
$('giveup').onclick = () => {
  if (armed) return finish('lost');
  armed = true; $('giveup').textContent = 'Show the answer?';
  setTimeout(() => { if (armed) { armed = false; $('giveup').textContent = 'Give up'; } }, 3000);
};

/* ---------- typing ---------- */
let hits = [], at = 0, chosen = false;
function showHits() {
  const list = $('hits'); list.hidden = !hits.length; at = hits.length === 1 && hits[0].score < 3 ? 0 : -1; chosen = false;
  list.replaceChildren(...hits.map(({c}, i) => {
    const used = round?.guesses.includes(c), b = el('button', {type: 'button', tabIndex: -1, onclick: () => guess(c)}, G.label(c));
    if (used || G.note(c)) b.append(el('small', {}, used ? 'Already guessed' : G.note(c)));
    const li = el('li', {id: 'hit' + i}, b); li.setAttribute('role', 'option'); return li;
  }));
  mark();
}
function mark() {
  [...$('hits').children].forEach((li, i) => li.setAttribute('aria-selected', i === at));
  $('q').setAttribute('aria-expanded', !!hits.length);
  at >= 0 ? $('q').setAttribute('aria-activedescendant', 'hit' + at) : $('q').removeAttribute('aria-activedescendant');
}
$('q').oninput = () => { hits = search(W.countries, $('q').value, G.keys, 5); showHits(); };
$('q').onkeydown = e => {
  if (e.key === 'Escape') { hits = []; showHits(); }
  if (!hits.length || !/^Arrow(Up|Down)$/.test(e.key)) return;
  e.preventDefault(); chosen = true; at = e.key === 'ArrowDown' ? (at + 1) % hits.length : (Math.max(at, 0) + hits.length - 1) % hits.length; mark();
};
$('form').onsubmit = e => {
  e.preventDefault();
  if (!norm($('q').value)) return $('q').focus();
  if (chosen && hits[at]) return guess(hits[at].c);
  hits = search(W.countries, $('q').value, G.keys, 5);
  const exact = hits.filter(h => h.score === 0), sure = exact.length === 1 ? exact[0] : hits.length === 1 && hits[0].score < 3 ? hits[0] : null;
  if (sure) return guess(sure.c);
  showHits();
  toast(!hits.length ? 'Not in the list' : hits[0].score === 3 ? `Did you mean ${G.label(hits[0].c)}?` : 'Choose one from the list');
};
$('hits').onmousedown = e => e.preventDefault();
document.addEventListener('pointerdown', e => { if (!$('form').contains(e.target) && hits.length) { hits = []; showHits(); } });

/* ---------- the globe and the outline ---------- */
const cv = $('canvas'), ctx = cv.getContext('2d');
const view = {dirty: true, w: 0, h: 0, lon: 10, lat: 20, k: 1};
const cam = {
  move: null,
  set(c, now, k = 1) {
    const to = c ? (G.board === 'globe' && id === 'capitals' ? city(c) : c.center) : [10, 20];
    const from = [view.lon, view.lat], fly = d3.geoInterpolate(from, to);
    if (now || calm.matches) { [view.lon, view.lat] = to; view.k = k; this.move = null; }
    else this.move = {t0: performance.now(), ms: 600, fly, k0: view.k, k1: k};
    view.dirty = true;
  },
  /** Both ends of a route in view. */
  both({from, to}) {
    [view.lon, view.lat] = d3.geoInterpolate(from.center, to.center)(.5); this.move = null;
    view.k = Math.max(1, Math.min(6, 1 / Math.sin(Math.min(Math.PI / 2, d3.geoDistance(from.center, to.center) / 2 + .22)))); view.dirty = true;
  },
};
new ResizeObserver(() => {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  if (!r.width) return;
  view.w = r.width; view.h = r.height; cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); view.dpr = dpr; view.dirty = true;
}).observe(cv);
const radius = () => Math.min(view.w, view.h) / 2 - 9;   // room for a marker at the edge
const projection = () => d3.geoOrthographic().rotate([-view.lon, -view.lat]).translate([view.w / 2, view.h / 2]).scale(radius() * view.k).clipAngle(90).precision(.4);

function frame(now) {
  requestAnimationFrame(frame);
  if (!round || $('game').hidden) return;
  const m = cam.move;
  if (m) {
    const t = Math.min(1, (now - m.t0) / m.ms), e = 1 - (1 - t) ** 3;
    [view.lon, view.lat] = m.fly(e); view.k = m.k0 + (m.k1 - m.k0) * e; view.dirty = true;
    if (t === 1) cam.move = null;
  }
  if (!view.dirty || !view.w || cv.hidden) return;
  view.dirty = false;
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); ctx.clearRect(0, 0, view.w, view.h);
  const css = getComputedStyle(document.documentElement), color = n => css.getPropertyValue(n).trim();
  G.board === 'globe' ? globe(color) : outline(color);
}
function globe(color) {
  const p = projection(), path = d3.geoPath(p, ctx), {guesses, over, answer} = round, r = radius();   // zooming magnifies the map inside the same circle
  ctx.save(); ctx.beginPath(); ctx.arc(view.w / 2, view.h / 2, r, 0, 7); ctx.fillStyle = color('--sea'); ctx.fill(); ctx.clip();
  ctx.beginPath(); for (const f of W.shapes) path(f); ctx.fillStyle = color('--land'); ctx.fill();
  const ends = G.route ? [answer.from, answer.to] : [];
  const missed = !over || G.route && over === 'won' ? [] : (G.route ? land.shortest(answer) : [answer]).filter(c => !guesses.includes(c));
  const shown = [...guesses, ...missed, ...ends];
  const tint = c => { if (ends.includes(c)) return color('--ink'); const m = worth(c); return color(m === 'x' ? '--right' : '--h' + m); };
  if (id !== 'capitals') for (const c of shown) { ctx.beginPath(); path(c.shape); ctx.fillStyle = tint(c); ctx.globalAlpha = G.route && missed.includes(c) ? .4 : 1; ctx.fill(); ctx.globalAlpha = 1; }   // a route's missed countries are paler
  ctx.lineJoin = 'round'; ctx.strokeStyle = color('--coast'); ctx.lineWidth = .8; ctx.beginPath(); path(W.borders); path(W.coast); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(view.w / 2, view.h / 2, r, 0, 7); ctx.strokeStyle = color('--coast'); ctx.lineWidth = 1; ctx.stroke();
  const here = [view.lon, view.lat];
  for (const c of shown) {
    const spot = id === 'capitals' ? city(c) : c.center;
    if ((id !== 'capitals' && !c.tiny) || d3.geoDistance(here, spot) > 1.5) continue;
    const [x, y] = p(spot); if (Math.hypot(x - view.w / 2, y - view.h / 2) > r) continue;
    ctx.beginPath(); ctx.arc(x, y, c === answer ? 8 : 6.5, 0, 7); ctx.fillStyle = tint(c); ctx.fill(); ctx.strokeStyle = color('--ink'); ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.font = '700 14px "Libre Franklin", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4;
  for (const c of ends) {
    if (d3.geoDistance(here, c.center) > 1.5) continue;
    const box = path.bounds(c.main), small = box[1][1] - box[0][1] < 44;   // name a small country from above, not over it
    const [x, mid] = p(c.center), y = small ? box[0][1] - 10 : mid, half = ctx.measureText(c.name).width / 2 + 4, tx = Math.max(half, Math.min(view.w - half, x));
    ctx.strokeStyle = color('--bg'); ctx.strokeText(c.name, tx, y + 5); ctx.fillStyle = color('--ink'); ctx.fillText(c.name, tx, y + 5);
  }
}
function outline(color) {
  const c = round.answer, f = c.outline ??= shapeOf(c), p = d3.geoAzimuthalEqualArea().rotate([-c.center[0], -c.center[1]]).fitExtent([[8, 4], [view.w - 8, view.h - 4]], f);
  ctx.beginPath(); d3.geoPath(p, ctx)(f); ctx.fillStyle = color(round.over ? '--right' : '--ink'); ctx.fill();
}
requestAnimationFrame(frame);

/** The flag under six covers. They come off in an order set by the puzzle, so everyone sees the same pieces. */
function flag() {
  const box = $('flag'), img = box.querySelector('img'), src = `flags/${round.answer.id}.svg`, seed = round.seed;
  const order = [0, 1, 2, 3, 4, 5].sort((a, b) => hash(seed + a) - hash(seed + b)), open = round.over ? 6 : Math.min(6, round.guesses.length + 1);
  if (img.getAttribute('src') !== src) {
    box.classList.remove('ready');
    img.onload = () => { box.style.setProperty('--ratio', img.naturalWidth / img.naturalHeight); box.classList.add('ready'); };
    img.onerror = () => { img.removeAttribute('src'); if (G?.board === 'flag') { box.hidden = true; $('flag-error').hidden = false; } };
    img.src = src;
  }
  box.querySelectorAll('i').forEach((t, i) => t.classList.toggle('off', order.indexOf(i) < open));
  box.setAttribute('aria-label', round.over ? 'The whole flag' : `Part of the hidden flag, ${open} of 6 pieces shown`);
}

$('flag-error').querySelector('button').onclick = () => paint(false);

// Spin with a finger or mouse; pinch or wheel to zoom. The page scrolls from anywhere outside the circle.
const fingers = new Map(); let pinch = 0;
cv.addEventListener('pointerdown', e => {
  if (G?.board !== 'globe') return;
  const r = cv.getBoundingClientRect(); if (Math.hypot(e.clientX - r.left - view.w / 2, e.clientY - r.top - view.h / 2) > radius()) return;
  cam.move = null; $('q').blur(); fingers.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); pinch = 0;
});
cv.addEventListener('pointermove', e => {
  const was = fingers.get(e.pointerId); if (!was) return;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size === 2) {
    const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) zoom(d / pinch); pinch = d; return;
  }
  const turn = 57.3 / (radius() * view.k);
  view.lon -= (e.clientX - was[0]) * turn; view.lat = Math.max(-85, Math.min(85, view.lat + (e.clientY - was[1]) * turn)); view.dirty = true;
});
for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => { fingers.delete(e.pointerId); pinch = 0; });
cv.addEventListener('touchstart', e => { const t = e.touches[0], r = cv.getBoundingClientRect(); if (G?.board === 'globe' && Math.hypot(t.clientX - r.left - view.w / 2, t.clientY - r.top - view.h / 2) <= radius()) e.preventDefault(); }, {passive: false});
cv.addEventListener('wheel', e => { if (G?.board !== 'globe') return; e.preventDefault(); zoom(Math.exp(-e.deltaY / 400)); }, {passive: false});
cv.addEventListener('keydown', e => {
  const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[e.key];
  if (G?.board !== 'globe' || !d && !'+=-'.includes(e.key)) return;
  e.preventDefault(); cam.move = null;
  if (!d) return zoom(e.key === '-' ? 1 / 1.3 : 1.3);
  view.lon += d[0] * 12 / view.k; view.lat = Math.max(-85, Math.min(85, view.lat + d[1] * 12 / view.k)); view.dirty = true;
});
function zoom(f) { view.k = Math.max(1, Math.min(8, view.k * f)); view.dirty = true; }

/* ---------- panels ---------- */
const panel = $('panel');
function open(title, ...body) { $('panel-title').textContent = title; $('panel-body').replaceChildren(...body); if (!panel.open) panel.showModal(); panel.focus(); panel.scrollTop = 0; }
panel.querySelector('.close').onclick = () => panel.close();
panel.addEventListener('close', () => { if (round?.over) $('done').querySelector('h2')?.focus({preventScroll: true}); });
panel.onclick = e => { if (e.target === panel) { const r = panel.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) panel.close(); } };

function help() {
  const body = [el('p', {}, G.line + (G.max ? '.' : ' in as few guesses as you can.')), el('h3', {}, 'How it works'), el('ul', {className: 'how'}, ...G.how.map(t => el('li', {}, t)))];
  if (G.route) {
    const ends = {from: W.byId.get('BGR'), to: W.byId.get('CHE')};
    body.push(el('h3', {}, 'Example: Bulgaria to Switzerland'), ...['HUN', 'ITA', 'ESP'].map(t => { const c = W.byId.get(t), n = land.extra(c, ends), s = el('div', {className: 'sample'}, el('i'), el('b', {}, c.name), el('span', {}, longer(n))); s.style.setProperty('--heat', n ? `var(--h${n === 1 ? 2 : 0})` : 'var(--right)'); return s; }), el('p', {className: 'next'}, 'A new puzzle every day at midnight.'));
    return open('How to play', ...body);
  }
  const [a, tried] = G.sample, answer = W.byId.get(a); body.push(el('h3', {}, `Example: the answer is ${G.label(answer)}`));
  for (const t of tried) {
    const c = W.byId.get(t), d = G.gap(c, answer), s = el('div', {className: 'sample'}, el('i'), el('b', {}, G.label(c)), el('span', {}, G.text(d))); s.style.setProperty('--heat', heat(d)); body.push(s);
  }
  const scale = el('div', {className: 'scale', ariaHidden: 'true'}, ...[0, 1, 2, 3, 4, 5].map(i => { const x = el('i'); x.style.background = `var(--h${i})`; return x; }));
  body.push(el('h3', {}, 'Colours'), scale, el('div', {className: 'ends'}, el('span', {}, 'Far'), el('span', {}, 'Close')), el('p', {className: 'next'}, 'A new puzzle every day at midnight.'));
  open('How to play', ...body);
}
let clock;
function stats() {
  const s = store.get('stats.' + id, {played: 0, won: 0, streak: 0, best: 0, dist: {}});
  const y = new Date(); y.setDate(y.getDate() - 1); const live = s.last === dayKey() || s.last === dayKey(y) ? s.streak : 0;
  const top = G.max || Math.max(8, ...Object.keys(s.dist).map(Number)), groups = G.max ? [1, 2, 3, 4, 5, 6].map(n => [n, n, String(n)]) : [[1, 3, '1–3'], [4, 6, '4–6'], [7, 9, '7–9'], [10, 14, '10–14'], [15, Math.max(15, top), '15+']];
  const counts = groups.map(([a, b]) => Object.entries(s.dist).reduce((t, [n, v]) => t + (n >= a && n <= b ? v : 0), 0)), most = Math.max(1, ...counts);
  const own = round.over === 'won' && round.daily ? round.guesses.length : -1;
  const bars = el('div', {className: 'bars'}, ...groups.flatMap(([a, b, label], i) => { const bar = el('i', {className: own >= a && own <= b ? 'now' : ''}, String(counts[i])); bar.style.width = 100 * counts[i] / most + '%'; return [el('span', {}, label), bar]; }));
  const body = [el('div', {className: 'nums'}, ...[[s.played, 'Played'], [s.played ? Math.round(100 * s.won / s.played) : 0, 'Solved %'], [live, 'Current streak'], [s.best, 'Best streak']].map(([n, t]) => el('div', {}, el('b', {}, num(n)), el('span', {}, t)))), el('h3', {}, 'Guesses'), bars];
  const left = el('b'), tick = () => { const n = new Date(), t = Math.max(0, new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n) / 1000 | 0; left.textContent = [t / 3600, t / 60 % 60, t % 60].map(x => String(x | 0).padStart(2, '0')).join(':'); if (stale()) nextDay(); };
  tick(); clearInterval(clock); clock = setInterval(() => panel.open ? tick() : clearInterval(clock), 1000);
  body.push(el('p', {className: 'next'}, 'Next puzzle in ', left));
  if (round.over && round.daily) body.push(acts(true));
  open(round.over && round.daily ? (round.over === 'won' ? `Solved in ${tries(round.guesses.length)}` : G.route ? 'Not solved' : `It was ${G.label(round.answer)}`) : 'Statistics', ...body);
}
function settings() {
  const set = (key, label, options) => el('div', {className: 'set'}, el('span', {id: 's-' + key}, label), (() => {
    const g = el('div', {className: 'seg'}); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-labelledby', 's-' + key);
    for (const [v, t] of options) g.append(el('label', {}, el('input', {type: 'radio', name: key, value: v, checked: prefs[key] === v, onchange: () => { prefs[key] = v; store.set('prefs', prefs); applyPrefs(); if (round) { paint(false); say(said); } view.dirty = true; } }), el('span', {}, t)));
    return g;
  })());
  open('Settings', set('theme', 'Theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]), set('units', 'Distance', [['km', 'km'], ['mi', 'Miles']]), set('contrast', 'High contrast', [['normal', 'Off'], ['high', 'On']]),
    el('label', {className: 'set'}, 'Your name', nameBox({onchange: e => setName(e.target.value)})));
}
$('open-help').onclick = help; $('open-stats').onclick = stats; $('open-settings').onclick = settings;
dark.addEventListener('change', () => { applyPrefs(); view.dirty = true; });

/* ---------- sharing ---------- */
async function share() {
  const light = ['⬜', '🟨', '🟧', '🟥', '🟫', '⬛'], blue = ['1', '2', '3', '4', '5', '6'].map(n => n + '\ufe0f\u20e3');
  const marks = round.guesses.map(c => worth(c) === 'x' ? '✅' : (prefs.contrast === 'high' ? blue : light)[worth(c)]);
  const url = new URL(location.pathname, location.origin); url.hash = round.daily ? id : `${id}/${round.seed}`;
  const text = `Geo Games: ${G.title}${round.daily ? ', ' + dayName(round.seed) : ''}\n${round.over === 'won' ? `Solved in ${tries(round.guesses.length)}` : 'Not solved'}\n${marks.slice(0, 24).join('')}${marks.length > 24 ? '…' : ''}\n${url}`;
  await send(text);
}
async function send(text) {
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({text}); else { await navigator.clipboard.writeText(text); toast('Copied'); } }
  catch (e) { if (e.name !== 'AbortError') toast('Could not share'); }
}

/* ---------- challenges ---------- */
const player = () => { let p = store.get('player'); if (!p) store.set('player', p = Math.random().toString(36).slice(2, 8)); return p; };
const mine = player();   // tells your results from your friends'; made up on this device
const rivals = () => round.board;
const full = () => rivals().length >= MAX_PLAYERS;
const called = p => p.id === mine ? 'You' : p.name || 'A friend';
/** Your row comes from the round on this device, never from a link. */
const me = () => ({id: mine, name: prefs.name ?? '', n: round.guesses.length, won: round.over === 'won', trail: round.guesses.map(worth).join('')});
const goal = () => { const best = rank(rivals())[0]; return best.won ? `${called(best)} solved it in ${best.n}. Can you beat that?` : `${called(best)} did not solve it. Can you?`; };
const nameBox = props => el('input', {className: 'name-box', type: 'text', name: 'player-name', maxLength: 16, autocomplete: 'given-name', value: prefs.name ?? '', ...props});
function setName(v) { prefs.name = v.trim(); store.set('prefs', prefs); }
function challenge() {
  if (prefs.name) return sendChallenge();
  const box = nameBox({required: true, enterKeyHint: 'send'});
  open('Your name', el('form', {onsubmit: e => { e.preventDefault(); if (!box.value.trim()) return; setName(box.value); panel.close(); sendChallenge(); }},
    el('label', {className: 'stack'}, 'Your friends see this beside your score.', box), el('div', {className: 'acts'}, el('button', {className: 'pill'}, 'Send'))));
}
function sendChallenge() {
  const reply = rivals().length, own = me(); if (panel.open) panel.close();
  const url = new URL(location.pathname, location.origin); url.hash = `${id}/c/${encode({seed: round.seed, players: [...rivals(), own]})}`;
  const did = own.won ? `I solved it in ${tries(own.n)}.` : 'I did not solve it.';
  return send(`Geo Games: ${G.title}\n${did} ${reply ? 'Here are the scores.' : 'Can you beat me?'}\n${url}`);
}
function results() {
  if (!rivals().length) return stats();
  const order = rank([...rivals(), me()]), own = order.find(p => p.id === mine), best = order.find(p => p.id !== mine);
  const title = own.place < best.place ? 'You win' : own.place === best.place ? own.won ? 'It is a tie' : 'Nobody solved it' : `${called(best)} wins`;
  open(title, el('p', {}, reveal()), el('ol', {className: 'scores'}, ...order.map(p => el('li', {className: p.id === mine ? 'me' : ''},
    el('b', {}, String(p.place)), el('span', {}, called(p), el('span', {className: 'trail', ariaHidden: 'true'}, ...[...p.trail].map(t => { const i = el('i'); i.style.background = t === 'x' ? 'var(--right)' : `var(--h${t})`; return i; }))),
    el('span', {}, p.won ? tries(p.n) : 'Not solved')))), full() ? el('p', {}, `This table is full, at ${MAX_PLAYERS} friends.`) : '', acts(true));
}
function invite() {
  const parts = rank(rivals()).map(p => el('li', {}, `${called(p)}: ${p.won ? tries(p.n) : 'not solved'}`));
  store.set('seen.' + id, true);
  open(rivals().length === 1 ? `${called(rivals()[0])} challenged you` : 'You are challenged', el('p', {}, `Same puzzle, one try. ${G.line}.`), el('h3', {}, 'To beat'), el('ul', {className: 'how'}, ...parts),
    el('h3', {}, 'How it works'), el('ul', {className: 'how'}, ...G.how.map(t => el('li', {}, t))), el('div', {className: 'acts'}, el('button', {className: 'pill', onclick: () => panel.close()}, 'Play')));
}

/* ---------- pages ---------- */
function home() {
  round = null; id = null; document.body.classList.add('at-home'); delete document.body.dataset.board; document.title = 'Geo Games'; $('title').textContent = 'Geo Games';
  $('today').textContent = new Date().toLocaleDateString(undefined, {weekday: 'long', month: 'long', day: 'numeric'});
  $('games').replaceChildren(...Object.entries(GAMES).map(([name, g]) => {
    const s = store.get('day.' + name), now = s?.day === dayKey() ? s : null, tile = el('i', {className: 'tile'}, icon('g-' + name)); tile.style.setProperty('--tile', g.tile);
    const [label, done] = now?.over ? [now.over === 'won' ? `Solved in ${now.guesses.length}` : 'Finished', true] : [now?.guesses.length ? 'Continue' : 'Play', false];
    const last = store.get('free.' + name), free = last && !last.over && last.guesses.length ? last : null;
    return el('li', {}, el('a', {className: 'day', href: '#' + name}, tile, el('div', {}, el('b', {}, g.title), el('span', {}, g.line)), el('span', {className: 'pill' + (done ? ' done' : '')}, label)),
      el('a', {className: 'more', href: '#' + name + '/' + (free ? free.day : newSeed()), ariaLabel: `${free ? 'Continue unlimited' : 'Unlimited'} ${g.title}`}, free ? 'Continue unlimited' : 'Unlimited'));
  }));
}
function go() {
  const [name, part, code] = location.hash.slice(1).split('/'), game = GAMES[name], dare = part === 'c' ? decode(code ?? '') : null;
  const seed = part === 'c' ? dare?.seed : part;
  if (panel.open) panel.close();
  $('home').hidden = !!game; $('game').hidden = !game;
  if (!game) return home();
  if (isDay(seed) && seed > dayKey()) {   // a friend whose day started sooner
    $('home').hidden = false; $('game').hidden = true; home();
    return open('Not open yet', el('p', {}, `This is the puzzle for ${dayName(seed)}. Open the link again on that day.`));
  }
  document.body.classList.remove('at-home'); document.title = `${game.title} | Geo Games`;
  begin(name, seed && seed !== dayKey() ? seed : undefined);   // a challenge on today's puzzle is today's puzzle
  if (part === 'c' && !dare) return open('That link is incomplete', el('p', {}, 'Ask your friend to send the challenge again. Until then, here is today’s puzzle.'), el('div', {className: 'acts'}, el('button', {className: 'pill', onclick: () => panel.close()}, 'Play today’s puzzle')));
  if (dare) {
    round.board = merge(round.board, dare.players.filter(p => p.id !== mine));
    if (round.board.length) keep('boards', round.board);
    paint(false);
    if (round.over) return results();
    if (round.board.length) { if (!G.route) say(goal()); if (!round.guesses.length) return invite(); }
  }
  if (!store.get('seen.' + name)) { store.set('seen.' + name, true); help(); }
}
addEventListener('hashchange', go);
// Left open past midnight: an unfinished daily round still counts for its own day; a finished one gives way to the new day.
const stale = () => round?.daily && round.over && round.seed !== dayKey();
const nextDay = () => { if (location.hash === '#' + id) go(); else location.hash = id; };
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (!$('home').hidden) home(); else if (stale()) nextDay(); });
go();
if (location.hostname === 'localhost') window.geo = {get round() { return round; }, view, W, GAMES, known, poolFor, mine};
