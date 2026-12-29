import {load, norm, search, daily, km, bearing, pick, hash} from './kit.js';
import {encode, decode, merge, rank, isDay, MAX_PLAYERS} from './challenge.js';
import {network} from './routes.js';
import {summary, combine, rebuild, pack, unpack} from './progress.js';
import {setOf, bySize, people, sizes, sizePoints, QUIZ, SIZES} from './sets.js';
import {PEOPLE, YEAR} from './population.js';
import {LANDMARKS} from './landmarks.js';
import {nature} from './wild.js';
import {STEPS, add, totals, milestones, mark as award, join, clean} from './atlas.js';
import {places, placesFrom, mixed, toCountry, toCity, points, PLACES, BEST} from './pinpoint.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const icon = name => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS(s.namespaceURI, 'use'); u.setAttribute('href', '#' + name); s.append(u); s.setAttribute('aria-hidden', 'true'); return s; };
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- saved on this device ---------- */
const SAVED = 'geo.';
const store = {
  get(k, or) { try { return JSON.parse(localStorage.getItem(SAVED + k)) ?? or; } catch { return or; } },
  set(k, v) { try { localStorage.setItem(SAVED + k, JSON.stringify(v)); } catch { if (!unsaved) setTimeout(() => toast('This device is not saving your progress')); unsaved = true; } },   // private window or no room: play on
};
let unsaved = false;
/** A saved round, unless it is damaged. */
const saved = k => { const s = store.get(k); return typeof s?.day === 'string' && Array.isArray(s.guesses) ? s : null; };
/** Every daily result, by game and day, without anything damaged. */
const dailyLog = () => Object.fromEntries(Object.entries(store.get('log', {})).filter(([, days]) => days && typeof days === 'object' && !Array.isArray(days)));
/** Saves one setting. The rest are read again, as another tab may have changed them. */
function prefer(key, value) { Object.assign(prefs, store.get('prefs', {}), {[key]: value}); store.set('prefs', prefs); }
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
const digits = new Intl.NumberFormat(), num = n => digits.format(n);
const far = d => prefs.units === 'km' ? `${num(Math.round(d))}\u00a0km` : `${num(Math.round(d * .621371))}\u00a0mi`;
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Today, or some days from it. */
const dayFrom = n => { const d = new Date(); d.setDate(d.getDate() + n); return dayKey(d); };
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
for (const c of W.countries) c.people = PEOPLE[c.id] ?? c.pop;   // the current estimate; `pop` stays as it is, because the order of the daily puzzles comes from it
const disputed = ['UKR', 'MAR', 'IND', 'PAK'];   // their outlines and borders depend on whose claim is drawn
const moving = ['GNQ'];   // Equatorial Guinea decreed a new capital in January 2026, and sources differ on whether it has moved
// A flag needs a file from tools/build-flags.mjs. Chad's is all but Romania's, and Afghanistan has two in use.
// Neighbours leaves out borders that depend on whose claim is drawn: Kosovo's, and those with Israel and Palestine, which are never answers.
// Population leaves out countries whose figures are far from other estimates, or changing fast.
const unfair = {flags: ['TCD', 'AFG', 'MCO'], pinpoint: [...disputed, ...moving, 'GUY'], quiz: moving, neighbours: [...disputed, 'EGY', 'JOR', 'LBN', 'SYR', 'SRB', 'ALB', 'CYP'], population: ['UKR', 'AFG', 'ERI', 'SOM', 'SYR', 'YEM', 'PRK', 'VAT', ...moving]};
const twins = {ROU: 'TCD', IDN: 'MCO', NLD: 'LUX', LUX: 'NLD'};   // answer: a look-alike, which costs no guess
const land = network(W.countries);
// These games walk one shuffle from different starting points, so they do not give each other's answer away.
// Days before the change keep the order they were played in.
const START = {countries: 0, flags: 96}, ONE_SHUFFLE = '2026-12-31';
const todays = (name, day) => name in START && day >= ONE_SHUFFLE ? daily(poolFor(name), 'one country', day, START[name]) : daily(poolFor(name), name, day);
/** Unlimited rounds can be kept to some continents, and can let small countries in. The choice is part of the seed, so a
 *  challenge has it too: 'k3j9x2-fex' is Africa, Europe and small countries. */
const CONTINENTS = {f: 'Africa', a: 'Asia', e: 'Europe', n: 'North America', s: 'South America', o: 'Oceania'};
const optionsOf = seed => /^[a-z0-9]{6}-((?:[faenso]+x?)?)([cl]?)$/.exec(seed ?? '') ?? [];
const rangeOf = seed => optionsOf(seed)[1] ?? '';
/** Pinpoint can ask for countries only ('l') or capitals only ('c'). */
const kindOf = seed => optionsOf(seed)[2] ?? '';
/** Landmarks has its own choice: how many of the best known, and natural ('n') or built ('b') only. 'k3j9x2-50n' is the 50 best-known natural ones. */
const famousOf = (seed, name = 'landmarks') => { const m = /^[a-z0-9]{6}-(\d{2,3})([a-z]?)$/.exec(seed ?? ''), g = KNOWN[name], fits = m && g.kinds.some(([k]) => k === m[2]); return {most: fits ? +m[1] : g.daily, kind: fits ? m[2] : ''}; };
const DAILY_LANDMARKS = 100, FEWEST_LANDMARKS = 20;
const famous = kind => LANDMARKS.filter(l => !kind || l.kind === kind);
/** Rivers and mountain ranges turn about, so that a shorter list keeps the best known of each. `kind` is 'r', 'm' or neither. */
const wild = kind => { const [a, b] = ['r', 'm'].map(k => nature.filter(f => f.kind === k)); return kind === 'r' ? a : kind === 'm' ? b : Array.from({length: Math.max(a.length, b.length)}, (_, i) => [a[i], b[i]]).flat().filter(Boolean); };
/** Games that ask about places in order of fame choose how many of them, and of which kind: 'k3j9x2-50n'. */
const KNOWN = {
  landmarks: {list: famous, daily: DAILY_LANDMARKS, title: 'Made by', kinds: [['', 'Both'], ['n', 'Nature'], ['b', 'People']], only: {n: ', made by nature', b: ', made by people'}},
  nature: {list: wild, daily: 75, title: 'What', kinds: [['', 'Both'], ['r', 'Rivers'], ['m', 'Mountains']], only: {r: ', rivers only', m: ', mountains only'}},
};
const within = range => W.countries.filter(c => c.id !== 'ISR' && c.id !== 'PSE' && (range.endsWith('x') || known.includes(c)) && [...range].some(k => CONTINENTS[k] === c.cont));
const pools = new Map();
const poolFor = (name, seed) => {
  if (KNOWN[name]) { const {most, kind} = famousOf(seed, name); return KNOWN[name].list(kind).slice(0, Math.max(FEWEST_LANDMARKS, most)); }
  const range = rangeOf(seed), key = name + range;
  if (!pools.has(key)) { const list = range ? within(range) : known; pools.set(key, name === 'routes' ? land.puzzles(list) : list.filter(c => !unfair[name]?.includes(c.id) && (name !== 'neighbours' || c.nb.length >= 3))); }
  return pools.get(key);
};
/** Whether a range holds enough answers for a game to be worth playing. */
const enough = (name, range) => poolFor(name, 'xxxxxx-' + range).length >= ({quiz: 10, routes: 10, population: 10}[name] ?? 5);
const headerRange = range => { const c = [...range].filter(k => k !== 'x'); return c.length === 1 ? CONTINENTS[c[0]] : c.length % 6 ? `${c.length} continents` : 'unlimited'; };
const rangeName = range => { const c = [...range].filter(k => k !== 'x'); return [c.length === 6 ? '' : c.length < 3 ? c.map(k => CONTINENTS[k]).join(' and ') : `${c.length} continents`, range.endsWith('x') ? 'small countries too' : ''].filter(Boolean).join(', '); };
const city = c => [c.cap[1], c.cap[2]];
const country = {
  label: c => c.name, note: () => '', keys: c => c.keys,
  gap: (a, b) => W.borderKm(a, b), text: d => d ? far(d) : 'Next door', ask: 'Country',
};
const GAMES = {
  countries: {
    ...country, title: 'Hot and cold', line: 'Find the hidden country', tile: '#f6b26b', board: 'globe', max: 0,
    first: 'Guess any country to begin.', again: 'Find the hidden country.',
    how: ['Guess a country. It lights up on the globe.', 'The darker the colour, the closer it is.', 'Distance is measured between the nearest borders.'],
    sample: ['JPN', ['BRA', 'IND', 'KOR']],
  },
  flags: {
    ...country, title: 'Flags', line: 'Guess it from the flag', tile: '#f3d36b', board: 'flag', max: 6,
    first: 'Whose flag is this?', again: 'Whose flag is this?',
    how: ['You have 6 guesses. Each miss uncovers another piece of the flag.', 'Each guess shows how far away the country is, and which way to go on a map.', 'The last number is how close you are: 100% is correct.'],
    sample: ['ITA', ['ESP']],
  },
};
GAMES.routes = {
  ...country, title: 'Routes', line: 'Join two countries by land', tile: '#c6a8e2', board: 'globe', route: true, max: 0,
  limit: a => a.between + 4, first: () => {
    const {name, between} = round.answer, n = round.guesses.length, left = limit() - n;
    return !n ? `Join ${name} by land. The shortest way crosses ${between} countries.` : `${name}, ${between} countries between. ${n < between ? '' : 'Not joined yet. '}${left} ${left === 1 ? 'guess' : 'guesses'} left.`;
  },
  how: ['Name the countries you would cross to get from one end to the other, in any order.', 'Every guess says whether it lies on a shortest route. There can be several, so make sure your countries join up.', 'You can go a longer way round, but you have only 4 guesses to spare.', 'Every land border counts, even one with a detached part, such as Poland and Russia’s. Overseas territories do not, nor does Spain’s with Morocco.'],
};
/** Neighbours: every country that shares a land border with the one shown. `n` is how many guesses missed. */
const MISSES = 4, misses = n => n === 0 ? 'no misses' : n === 1 ? '1 miss' : `${n} misses`;
// Borders that exist only through a distant or disputed part, or meet at a point. Neither right nor wrong.
const special = {FRA: ['BRA', 'SUR', 'NLD'], NLD: ['FRA'], ESP: ['MAR', 'GBR'], MRT: ['MAR'], AFG: ['IND'], NAM: ['ZWE'], ZWE: ['NAM'], BRA: ['FRA']};
/** A country's name inside a sentence. */
const named = c => (['USA', 'GBR', 'ARE', 'NLD', 'PHL', 'BHS', 'GMB', 'MDV', 'COM', 'SYC', 'SLB', 'MHL', 'DOM', 'COD', 'COG', 'CAF'].includes(c.id) ? 'the ' : '') + c.name;
const found = () => round.guesses.filter(c => round.answer.nb.includes(c.id)).length;
GAMES.neighbours = {
  ...country, title: 'Neighbours', line: 'Name bordering countries', tile: '#8fcfc0', board: 'globe', borders: true, max: 0,
  tally: () => round.guesses.length - found(), mark: c => round.answer.nb.includes(c.id) ? 'x' : 0,
  first: () => { const n = round.answer.nb.length, left = MISSES - tally(); return !round.guesses.length ? `Which ${n} countries border ${named(round.answer)}?` : `${round.answer.name}: ${found()} of ${n} found, ${left} ${left === 1 ? 'miss' : 'misses'} left`; },
  row: (i, latest) => { const c = round.guesses[i], ok = round.answer.nb.includes(c.id); return questionRow(ok, latest, c.name, ok ? 'Borders it' : `${far(W.borderKm(c, round.answer))} away`); },
  bands: [[0, 0, 'None'], [1, 1, '1'], [2, 2, '2'], [3, 3, '3']],
  how: ['Name every country that shares a land border with the one on the globe, in any order.', `The ${MISSES}th wrong country ends the round.`, 'Overseas parts do not count, so France does not border Brazil.'],
};
/** Games of a few questions in a row, each settled at once and scored. `count` is how many. */
const questions = {scored: true, max: 0, note: () => '', limit: () => G.count, places: c => [c]};
const asked = () => round.guesses.length - (round.shown ? 1 : 0);
GAMES.pinpoint = {
  ...questions, graded: true, title: 'Pinpoint', line: 'Place countries and capitals', tile: '#f29b94', board: 'globe', pin: true, count: PLACES, label: c => c.name, raw: x => Array.isArray(x) && x.length === 2 && x.every(Number.isFinite),
  tally: () => round.guesses.reduce((t, _, i) => t + landed(i).points, 0), outcome: n => `${num(n)} of ${BEST} points`, short: n => scored(n), mark: (g, i) => grade(landed(i).points), row: pinRow,
  bands: [0, 100, 200, 300, 400].map(a => [a, a === 400 ? BEST : a + 99, a === 400 ? '400+' : `${a}–${a + 99}`]),
  puzzle: (seed, day) => ({id: 'pinpoint', name: 'Your five places', places: rangeOf(seed) ? placesFrom(poolFor('pinpoint', seed), 'pinpoint', seed) : places(poolFor('pinpoint'), 'pinpoint', seed, day), city: mixed(seed, kindOf(seed))}),
  first: () => { const i = asked(); if (!round.shown) return `${i + 1} of ${PLACES}: ${placeName(i)}`; const r = landed(i); return `${shortName(i)}: ${r.km ? far(r.km) + ' away' : 'right on it'}, ${scored(r.points)}`; },
  how: ['Drag the map until the place is under the pin, then drop it. Tap a spot to jump there, and pinch to zoom.', 'For a country, anywhere inside scores 100. For a capital, within 30 km does. Farther out, distance costs points.', `Five places, ${BEST} points in all. Unlimited rounds can be countries or capitals only.`],
};
const shortName = i => { const c = round.answer.places[i]; return round.answer.city[i] ? c.cap[0] : c.name; };
const scored = n => `${num(n)} ${n === 1 ? 'point' : 'points'}`;
const placeName = i => { const c = round.answer.places[i]; return round.answer.city[i] ? `${c.cap[0]}, capital of ${c.name}` : c.name; };
/** Typed answers, right or wrong, then the next. */
const right = i => G.ok(round.answer.places[i], round.guesses[i]);
const skipped = i => round.guesses[i] === null;   // “I don’t know” is not a wrong answer
const typed = {
  ...questions, quiz: true, count: QUIZ, raw: x => x === null || W.byId.has(x), tally: () => round.guesses.filter((_, i) => right(i)).length, mark: (g, i) => right(i) ? 'x' : 0,
  outcome: n => `${n} of ${QUIZ} right`, short: n => `${n} of ${QUIZ}`, bands: [[0, 1, '0–1'], [2, 3, '2–3'], [4, 5, '4–5'], [6, 6, '6'], [7, 7, '7']],
};
/** Countries that the day's Pinpoint asks the player to find, and, for Capitals, those whose capital its Landmarks mentions. */
const shownToday = (day, capitals) => [...GAMES.pinpoint.puzzle(day, true).places, ...capitals ? GAMES.landmarks.puzzle(day, true).places.flatMap(l => GAMES.landmarks.places(l).filter(c => mentions(l, c))) : []];
const mentions = (l, c) => `${l.name} ${l.fact}`.includes(c.cap[0]);
GAMES.quiz = {
  ...typed, title: 'Capitals', line: `Name ${QUIZ} capitals`, tile: '#8ab8e6', board: 'globe', ok: (c, x) => x === c.id, spot: city, caption: c => c.cap[0],
  label: c => c.places ? c.name : c.cap[0], keys: c => c.capKeys, ask: 'Capital city',
  puzzle: (seed, day) => ({id: 'quiz', name: 'Your seven capitals', places: bySize(setOf(poolFor('quiz', seed), 'quiz', seed, day, QUIZ, day ? shownToday(seed, true) : []))}),
  first: () => { const i = asked(), c = round.answer.places[i]; return !round.shown ? `${i + 1} of ${QUIZ}: ${c.name}` : right(i) ? `Right, ${c.cap[0]}` : `${skipped(i) ? 'It' : 'Wrong, it'} is ${c.cap[0]}`; },
  after: c => [`${c.name} is in ${c.cont}${secret('population', c) ? '' : ` and has ${people(c.people)} people`}.`],
  row: (i, latest) => { const c = round.answer.places[i], said = round.guesses[i]; return questionRow(right(i), latest, `${c.cap[0]}, ${c.name}`, right(i) ? '' : said ? `You said ${W.byId.get(said).cap[0]}` : 'Skipped'); },
  how: ['Name the capital of the country on the globe.', 'You see at once whether you were right, and the answer if not. Then comes the next one.', `${QUIZ} countries, and one answer for each.`],
};
const owners = (l, name = c => c.name) => l.ids.map(x => name(W.byId.get(x))).join(' and ');
GAMES.landmarks = {
  ...typed, title: 'Landmarks', line: `Say where ${QUIZ} landmarks are`, tile: '#c9b79c', board: 'photo', ok: (l, x) => l.ids.includes(x), spot: l => l.at, caption: l => l.name, places: l => l.ids.map(x => W.byId.get(x)),
  label: c => c.name, keys: c => c.keys, ask: 'Country',
  puzzle: (seed, day) => ({id: 'landmarks', name: 'Your seven landmarks', places: setOf(poolFor('landmarks', day ? '' : seed), 'landmarks', seed, day, QUIZ, [], (a, b) => a.ids.some(x => b.ids.includes(x)))}),
  first: () => { const i = asked(), l = round.answer.places[i]; return !round.shown ? `${i + 1} of ${QUIZ}: ${l.name}` : right(i) ? `Right, ${owners(l)}` : `${skipped(i) ? 'It' : 'Wrong, it'} is in ${owners(l, named)}`; },
  after: l => [GAMES.landmarks.places(l).some(c => mentions(l, c) && secret('quiz', c)) ? '' : l.fact, el('small', {}, 'Photo: ', el('a', {href: l.page, target: '_blank', rel: 'noopener'}, l.by), `, ${l.licence}`)],   // not before, as some names give the country away
  row: (i, latest) => { const l = round.answer.places[i], said = round.guesses[i]; return questionRow(right(i), latest, `${l.name}, ${owners(l)}`, right(i) ? '' : said ? `You said ${W.byId.get(said).name}` : 'Skipped'); },
  how: ['Name the country where the landmark is.', 'One that stands on a border has two right answers.', `${QUIZ} landmarks, and one answer for each. Today’s come from the ${DAILY_LANDMARKS} best known.`, 'In Unlimited, choose those made by nature, by people or both, and how many of the best known can come up.'],
};
GAMES.population = {
  ...questions, graded: true, title: 'Population', line: 'Guess how many people', tile: '#b4c0ee', board: 'globe', slide: true, count: SIZES, label: c => c.name, raw: x => Number.isFinite(x) && x > 0 && x < 1e10,
  tally: () => round.guesses.reduce((t, _, i) => t + G.points(i), 0), points: i => sizePoints(round.guesses[i], round.answer.places[i].people), mark: (g, i) => grade(G.points(i)),
  outcome: n => `${num(n)} of ${SIZES * 100} points`, short: n => scored(n), bands: GAMES.pinpoint.bands,
  puzzle: (seed, day) => ({id: 'population', name: 'Your five countries', places: setOf(poolFor('population', seed), 'population', seed, day, SIZES, day ? shownToday(seed) : [])}),
  first: () => { const i = asked(), c = round.answer.places[i]; return !round.shown ? `${i + 1} of ${SIZES}: ${c.name}` : `${people(c.people)}, ${scored(G.points(i))}`; },
  row: (i, latest) => { const c = round.answer.places[i]; return pointRow(G.points(i), latest, c.name, people(c.people)); },
  how: ['Slide to the number of people you think live in the country. The buttons at each end move one step.', 'Within a tenth scores 100. Twice or half the number scores 50.', 'After each guess you see the two countries closest in size.', `Five countries, ${SIZES * 100} points in all. The figures are World Bank estimates for ${YEAR}.`],
};
/** Rivers and mountains: five questions, in turn to place a feature with the pin, or to name a country it is in. What kind of
 *  question it is changes within a round, so `pin` and `quiz` look at the one being asked. */
const placing = () => { const a = round?.answer; return !!a?.pin && asked() < a.pin.length ? a.pin[asked()] : null; };
/** Those shown after the answer: with the one the player gave, if it is one that only some sources count. */
const countriesOf = f => { const x = round.guesses[asked()]; return [...f.ids, ...f.also.includes(x) ? [x] : []].map(c => W.byId.get(c)); };
GAMES.nature = {
  ...questions, title: 'Rivers and mountains', line: 'Place them, and say where they are', tile: '#9ed0a3', board: 'globe', graded: true, count: PLACES, label: f => f.name, keys: c => c.keys, ask: 'Country',
  get pin() { return placing() === true; }, get quiz() { return placing() === false; },
  raw: x => x === null || W.byId.has(x) || Array.isArray(x) && x.length === 2 && x.every(Number.isFinite), places: () => [], paints: wildMap, spot: f => f.middle, caption: f => f.short,
  puzzle: (seed, day) => {
    const n = PLACES, turn = hash('turn' + seed) % 2, kindAt = i => 'rm'[((i >> 1) + hash('kind' + seed) % 2) % 2], pool = poolFor('nature', day ? '' : seed), {kind} = day ? {kind: ''} : famousOf(seed, 'nature');
    // An answer here shows its countries on the map, and some facts name a landmark. So leave out what the day's other games ask.
    const hidden = day ? [...GAMES.pinpoint.puzzle(seed, true).places.map(c => c.id), todays('neighbours', seed).id] : [], sights = day ? GAMES.landmarks.puzzle(seed, true).places.map(l => l.name) : [];
    const tells = f => f.ids.some(x => hidden.includes(x)) || sights.some(t => f.fact.includes(t)), vast = f => f.ids.includes('RUS'), lists = {};   // one in Russia is enough, or it would be right too often
    for (const k of kind || 'rm') { const list = pool.filter(f => f.kind === k), had = Object.values(lists).flat().some(vast), skip = list.filter(f => tells(f) || had && vast(f)); lists[k] = setOf(list, 'nature' + k, seed, day, kind ? n : 3, list.length - skip.length < n ? [] : skip, (a, b) => vast(a) && vast(b)); }
    const all = Array.from({length: n}, (_, i) => lists[kind || kindAt(i)].shift()); return {id: 'nature', name: 'Your five rivers and mountains', places: all, pin: all.map((f, i) => !!f.placed || (i + turn) % 2 === 0)};
  },
  /** Whether a saved answer is of the kind its question asks for. */
  fits: (x, i) => Array.isArray(x) === round.answer.pin[i],
  points: i => { const x = round.guesses[i]; return round.answer.pin[i] ? Array.isArray(x) ? landed(i).points : 0 : right(i) ? 100 : 0; }, ok: (f, x) => f.ids.includes(x) || f.also.includes(x),
  landed: i => { const x = round.guesses[i], f = round.answer.places[i], r = Array.isArray(x) ? f.reach(x) : {km: Infinity, at: f.middle}; return {...r, points: Number.isFinite(r.km) ? points(r.km) : 0}; },
  tally: () => round.guesses.reduce((t, _, i) => t + G.points(i), 0), outcome: n => `${num(n)} of ${BEST} points`, short: n => scored(n), mark: (g, i) => grade(G.points(i)), bands: GAMES.pinpoint.bands,
  first: () => {
    const i = asked(), f = round.answer.places[i], x = round.guesses[i];
    if (!round.shown) return `${i + 1} of ${PLACES}: ${round.answer.pin[i] ? `Place ${f.name}` : f.kind === 'r' ? `Name a country that ${f.name} runs through` : `Name a country with part of ${f.name}`}`;
    if (round.answer.pin[i]) { const d = landed(i); return `${f.short}: ${d.km ? far(d.km) + ' away' : 'right on it'}, ${scored(d.points)}`; }
    return right(i) ? `Right, ${W.byId.get(x).name}` : x ? `Wrong, not ${named(W.byId.get(x))}` : `It is in ${listed(f.ids.slice(0, 2).map(c => named(W.byId.get(c))))}`;
  },
  after: f => { const all = countriesOf(f); return [`${all.length > 1 ? 'Countries' : 'Country'}: ${listed(all.map(c => c.name))}. ${f.fact}`]; },
  row: (i, latest) => { const f = round.answer.places[i], x = round.guesses[i], d = landed(i); return pointRow(G.points(i), latest, f.short, round.answer.pin[i] ? d.km ? Number.isFinite(d.km) ? far(d.km) : '' : 'Right on it' : right(i) ? W.byId.get(x).name : x ? `Not ${W.byId.get(x).name}` : 'Skipped'); },
  how: ['Some questions ask you to place a river or a mountain range. Drag the map until it is under the pin, then drop it. Anywhere along it counts.', 'The others show it on a map without borders. Name any country it runs through.', `After each answer you see the whole of it, and the countries. Five questions, ${BEST} points in all.`, 'In Unlimited, choose rivers or mountains only, and how many of the best known can come up.'],
};
/** The home page shows one group at a time. */
const GROUPS = {Map: ['countries', 'routes', 'neighbours', 'pinpoint'], Facts: ['quiz', 'population', 'flags', 'landmarks']};
/** Games that ask other things than they did before 2027. */
const CHANGED = ['quiz', 'pinpoint'];
/** Games that were here before 2027, for old links. */
const RETIRED = {capitals: 'countries', shapes: 'countries', clues: 'quiz', higher: 'population', 'pinpoint-capitals': 'pinpoint'};
const groupOf = name => Object.keys(GROUPS).find(g => GROUPS[g].includes(name)) ?? 'Map';   // Rivers and mountains is not on the home page while it is tried: open it at #nature
/** How the pin for place i did. */
const landed = i => { if (G.landed) return G.landed(i); const r = (round.answer.city[i] ? toCity : toCountry)(round.guesses[i], round.answer.places[i]); return {...r, points: points(r.km)}; };
/** The number a round is judged by: guesses, where fewer is better, or a score in the games marked `scored`. */
const tally = () => G.tally ? G.tally() : round.guesses.length;
const outcome = (n, won, g = G) => g.scored ? g.outcome(n) : won ? g.borders ? `Found them all, ${misses(n)}` : `Solved in ${tries(n)}` : 'Not solved';
/** A friend's result in a few words. */
const made = p => G.scored ? G.short(p.n) : !p.won ? 'Not solved' : G.borders ? misses(p.n) : tries(p.n);
/** What the board shows now: a flag or a photo gives way to the globe with the answer on it. */
const board = () => G.board !== 'globe' && (round.shown || round.over) ? 'globe' : G.board;
const grade = p => p >= 95 ? 'x' : p >= 80 ? 5 : p >= 60 ? 4 : p >= 40 ? 3 : p >= 20 ? 2 : p >= 5 ? 1 : 0;
const trail = () => round.guesses.map((g, i) => G.mark ? G.mark(g, i) : worth(g));
/** What a guess is worth: 'x' for right, or a heat step from 0 to 5. */
const worth = c => G.borders ? G.mark(c) : G.route ? {0: 'x', 1: 2}[land.extra(c, round.answer)] ?? 0 : c === round.answer ? 'x' : step(G.gap(c, round.answer));
const limit = () => G.limit?.(round.answer) ?? G.max;
const longer = n => n === 0 ? 'On a shortest route' : n === 1 ? '1 country longer' : n === Infinity ? 'No land route' : 'Off the route';
const percent = d => d === 0 ? 99 : Math.max(0, Math.min(99, Math.floor(100 - d / 200)));

let G = null, id = null, round = null;   // the game's rules, its name, and the round in play

/* ---------- a round ---------- */
function begin(name, seed) {
  id = name; G = GAMES[name]; hush(); view.told = '';
  const day = dayKey();
  const today = saved('day.' + name), begun = seed && today?.day === seed && !today.over;   // yesterday's round, still going
  round = {seed: seed ?? day, daily: !seed || begun, guesses: [], over: null};
  const board = store.get('boards', {})[roundKey()]; round.board = Array.isArray(board) ? board.filter(p => !isMe(p.id)) : [];
  round.answer = G.puzzle ? G.puzzle(round.seed, isDay(round.seed)) : isDay(round.seed) ? todays(name, round.seed) : pick(poolFor(name, seed), name, seed);
  const kept = shelf => { const r = store.get(shelf, {})[roundKey()]; return Array.isArray(r?.guesses) ? {...r, day: round.seed} : null; };
  const done = kept('played'), s = done || !round.daily && kept('going') || saved(slot());
  if (s?.day === round.seed) { round.guesses = G.raw ? s.guesses.filter(G.raw) : s.guesses.map(x => W.byId.get(x)).filter(Boolean); round.over = s.over; if (s.over && !done) keep('played', {guesses: s.guesses, over: s.over}); }
  const g = done?.gain; if (Array.isArray(g?.moved) && g.moved.length === 3 && g.moved.every(ids => Array.isArray(ids) && ids.every(x => W.byId.has(x))) && Number.isInteger(g.found)) round.gain = {moved: g.moved, found: g.found, text: typeof g.text === 'string' ? g.text : ''};
  round.guesses.length = Math.min(round.guesses.length, limit() || 195);
  if (G.fits) { const odd = round.guesses.findIndex((x, i) => !G.fits(x, i)); if (odd >= 0) { round.guesses.length = odd; round.over = null; } }
  if (round.guesses.length && !round.over) { const how = ending(); if (how) record(how); }   // the page closed, or the save was damaged, before it could be settled
  $('q').value = ''; hits = []; showHits();
  if (G.ask) { $('q').placeholder = G.ask + '…'; $('q').setAttribute('aria-label', G.ask); }
  const last = round.guesses.at(-1);
  if (G.slide) slideTo(START_SIZE);
  if (G.route) cam.both(round.answer.from.center, round.answer.to.center, true); else if (G.borders) cam.set(round.answer, true, around(round.answer)); else if (G.paints) aim(true); else if (G.quiz || G.slide) aim(true); else if (G.scored) cam.set(null, true); else cam.set(round.over ? round.answer : last || null, true, round.over ? close(round.answer) : 1);
  say(round.over ? '' : G.route || G.scored || G.borders ? G.first : last ? G.again : rivals().length ? goal() : G.first);
  paint(false);
}
/** How the round has ended, judged by its guesses alone. */
function ending() {
  const {guesses, answer} = round;
  if (G.count) return guesses.length >= G.count ? 'won' : null;
  if (G.borders ? found() === answer.nb.length : G.route ? land.joined(guesses, answer) : guesses.includes(answer)) return 'won';
  return G.borders && tally() >= MISSES || limit() && guesses.length >= limit() ? 'lost' : null;
}
/** Bring what is being asked about into view, or, for a landmark, where it turned out to be. */
const aim = now => { if (G.paints) return wildAim(now); const p = round.over && !round.shown ? null : round.answer.places[asked()], c = p && G.places(p)[0]; cam.set(!p || board() !== 'globe' ? null : G.board === 'photo' ? {center: p.at} : c, now, c ? Math.min(2.2, close(c)) : 1); };
/** Zoom that shows a country with its neighbours. */
const around = c => Math.max(1, Math.min(6, 1 / Math.sin(Math.min(Math.PI / 2, .06 + Math.max(...c.nb.map(x => d3.geoDistance(c.center, W.byId.get(x).center)))))));
const close = c => c.area > 2e6 ? 1 : c.area > 3e5 ? 1.8 : 3;   // how far to zoom in on the answer
const roundKey = () => `${id}/${round.seed}`;
/** Files something under this round: 'played' holds your finished rounds, 'boards' your friends' results. */
function keep(shelf, value, key = roundKey()) {
  const others = Object.entries(store.get(shelf, {})).filter(([k]) => k !== key).slice(-99);
  store.set(shelf, Object.fromEntries([...others, [key, value]]));
}
const kept = () => round.guesses.map(g => G.raw ? g : g.id);
const slot = () => (round.daily ? 'day.' : 'free.') + id;
function save() {
  const there = round.daily && saved(slot());
  if (there && there.day > round.seed && there.day <= dayFrom(1)) return;   // another tab has moved on to a newer day; a later one is from a clock set wrong
  if (there?.day === round.seed && there.over && !round.over) return;   // finished in another tab
  if (!round.daily) keep('going', {guesses: kept(), over: round.over});   // so another challenge or round does not erase this one
  if (round.daily || !rivals().length) store.set(slot(), {day: round.seed, guesses: kept(), over: round.over, n: tally()});
}

/** One answer to a question: marked at once, and settled when it is the last. */
function reply(x) {
  if (round.over || round.shown) return;
  hold($('drop'));   // Next appears where Guess was, and a double tap must not skip the answer
  round.guesses.push(x); round.shown = true; $('q').value = ''; hits = []; showHits();
  if (round.guesses.length === G.count) record('won'); else save();   // the last answer settles the round, even if the page is closed now
  say(G.first); paint(true); if (G.board === 'photo' || G.paints) aim();
  $('q').blur(); $('drop').focus({preventScroll: true});
}
function guess(c) {
  if (G.quiz) return reply(c.id);
  if (round.over) return;
  if (round.guesses.includes(c)) return toast('Already guessed');
  if (id === 'flags' && twins[round.answer.id] === c.id) return toast(`${c.name} has almost the same flag. Try another country`);
  if (G.route && (c === round.answer.from || c === round.answer.to)) return toast(`${c.name} is one of the two ends`);
  if (G.borders) return border(c);
  const best = G.route ? 0 : Math.min(...round.guesses.map(g => G.gap(g, round.answer)));
  round.guesses.push(c); $('q').value = ''; hits = []; showHits();
  const d = G.route ? 0 : G.gap(c, round.answer);
  if (G.route ? land.joined(round.guesses, round.answer) : c === round.answer) finish('won');
  else if (round.guesses.length === limit()) finish('lost');
  else if (G.route) { save(); say(G.first); speak(`${c.name}: ${longer(land.extra(c, round.answer)).toLowerCase()}`); paint(true); }
  else {
    save();
    const verdict = round.guesses.length === 1 ? '' : d < best ? ', closer' : d > best ? ', no closer' : ', just as close';
    say(() => `${G.label(c)}: ${G.text(d).toLowerCase()}${verdict}`);
    cam.set(c, false, view.k); paint(true);
  }
  if (matchMedia('(pointer: coarse)').matches) $('q').blur();
}
function border(c) {
  if (c === round.answer) return toast(`${c.name} is the country in the middle`);
  if (special[round.answer.id]?.includes(c.id)) return toast(`${c.name} is a special case, so it costs nothing`);
  round.guesses.push(c); $('q').value = ''; hits = []; showHits();
  if (found() === round.answer.nb.length) finish('won'); else if (tally() === MISSES) finish('lost'); else { save(); say(G.first); speak(`${c.name}: ${round.answer.nb.includes(c.id) ? 'borders it' : `${far(W.borderKm(c, round.answer))} away`}`); paint(true); }
  if (matchMedia('(pointer: coarse)').matches && round.over) $('q').blur();
}
/** Makes a button wait, so that a double tap counts once. */
function hold(button) { button.setAttribute('aria-disabled', 'true'); setTimeout(() => button.setAttribute('aria-disabled', 'false'), 600); }
/** The button under a question: drops the pin where the middle of the map is, gives the number on the slider, or goes on. */
function drop() {
  const button = $('drop');
  if (round.over && !round.shown || button.getAttribute('aria-disabled') === 'true') return;
  if (G.slide && !round.shown) return reply(slid());
  hold(button);   // a double tap must not spend the next pin
  hush();
  if (round.shown) {
    round.shown = false;
    if (round.over) return present();
    if (G.slide) slideTo(START_SIZE);
    if (G.pin && !G.paints) cam.set(null); else aim();
    say(G.first); paint(false); if (G.slide) $('size').focus({preventScroll: true}); if (G.quiz) $('q').focus({preventScroll: true});
    return;
  }
  if (cam.move) { [view.lon, view.lat] = cam.move.fly(1); view.k = cam.move.k1; cam.move = null; }   // still gliding to a tapped spot
  round.guesses.push([((view.lon + 540) % 360 + 360) % 360 - 180, view.lat].map(x => +x.toFixed(3)));
  round.shown = true; if (round.guesses.length === PLACES) record('won'); else save();   // the last pin settles the round, even if the page is closed now
  say(G.first); paint(true);
  if (G.paints) return wildAim();
  const {at} = landed(round.guesses.length - 1); cam.both(round.guesses.at(-1), at);
}
$('drop').onclick = drop;
function finish(how) { record(how); present(); }
/** Settles the round: saved, and counted if it is a daily one. */
function record(how) {
  round.over = how; save();
  if (round.daily) {
    const log = dailyLog(), days = log[id] ??= {};
    if (!(round.seed in days)) { days[round.seed] = how === 'won' ? tally() : -1; store.set('log', log); }   // the first result of a day stands, whichever tab it came from
  }
  if (!store.get('played', {})[roundKey()]) { grow(); keep('played', {guesses: kept(), over: how, gain: round.gain}); }
}
/** Shows how a settled round ended. */
function present() {
  say(''); if (G.scored) cam.set(null); else if (!G.route && !G.borders) cam.set(round.answer, false, close(round.answer));
  paint(true); speak(`${$('done').querySelector('h2').textContent}. ${$('done').querySelector('h2 + p').textContent}`);
  const r = round; setTimeout(() => { if (round === r && !$('panel').open && rivals().length) results(); else if (round === r && document.activeElement === document.body) $('done').querySelector('h2')?.focus({preventScroll: true}); }, calm.matches ? 300 : 1300);
}

/* ---------- drawing the page ---------- */
let said = '';
function say(t) { said = t; $('say').textContent = typeof t === 'function' ? t() : t; }   // a function is asked again when the units change
/** Tells a screen reader what the page shows without words. Said again even when the words are the same. */
let speaking, resting;
function speak(t) { hush(); speaking = setTimeout(() => { $('spoken').textContent = t; }, 60); }
/** Drops what was said or about to be, so that nothing is left over from another round. */
function hush() { clearTimeout(speaking); clearTimeout(resting); $('spoken').textContent = ''; }
let toastTimer;
function toast(t) {
  const typing = !panel.open && !$('game').hidden && !$('form').hidden, list = !$('hits').hidden, seen = window.visualViewport, end = seen ? seen.offsetTop + seen.height : innerHeight;
  const under = typing ? $(list ? 'hits' : 'form').getBoundingClientRect().bottom + 8 : 0, fits = under > 8 && under < end - 52;   // below the box and its suggestions, covering neither
  $('toast').style.top = fits ? `${under}px` : ''; (panel.open ? panel : document.body).append($('toast')); $('toast').textContent = t; clearTimeout(toastTimer);
  $('toast').classList.toggle('on', fits || !typing || !list);   // with no room left the open suggestions already say it
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 1800);
}

function row(c, latest) {
  const m = worth(c), d = G.route ? 0 : G.gap(c, round.answer), right = m === 'x', li = el('li', {className: (right ? 'right ' : '') + (latest ? 'latest' : '')});
  li.style.setProperty('--heat', `var(--h${m})`);
  const name = el('span', {className: 'name'}, G.label(c));
  if (G.max) {
    li.append(...cells(c, round.answer));
    if (!right) li.lastChild.style.color = m > 3 ? '#fff' : '#1a1a1a';
    return li;
  }
  const chip = el('i', {}, right ? icon('i-check') : String(round.guesses.indexOf(c) + 1));
  if (!right) chip.style.color = m > 3 ? '#fff' : '#1a1a1a';
  li.append(chip, name, el('span', {className: 'km'}, G.route ? longer(land.extra(c, round.answer)) : right ? 'Correct' : G.text(d)));
  return li;
}
/** Name, distance, direction and closeness: the row of Shapes and Flags. */
function cells(c, answer) {
  const right = c === answer, d = G.gap(c, answer), way = el('span', {});
  if (right) way.append(icon('i-check'));
  else { const a = icon('i-arrow'), deg = G.byCity ? bearing(city(c), city(answer)) : bearing(c.center, answer.center); a.style.rotate = Math.round(deg / 45) * 45 + 'deg'; way.append(a); way.setAttribute('role', 'img'); way.setAttribute('aria-label', 'Go ' + ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(deg / 45) % 8]); }
  return [el('span', {className: 'name'}, G.label(c)), el('span', {className: 'km'}, right ? far(0) : G.text(d)), way, el('span', {className: 'pc'}, (right ? 100 : percent(d)) + '%')];
}
/** Points are not heat: the more, the greener. */
/** Full strength, for white text, from 95 points; below that pale enough for the page's own text. A test checks every score. */
const green = p => p >= 95 ? 'var(--good)' : `color-mix(in srgb, var(--good) ${Math.round(p * .7)}%, var(--fill))`;
/** A row for each question answered. */
function questionRow(ok, latest, name, note) {
  const li = el('li', {className: (ok ? 'right ' : 'wrong ') + (latest ? 'latest' : '')}), chip = el('i', {}, icon(ok ? 'i-check' : 'i-close'));
  chip.setAttribute('role', 'img'); chip.setAttribute('aria-label', ok ? 'Right' : 'Wrong');
  li.append(chip, el('span', {className: 'name'}, name), el('span', {className: 'km'}, note)); return li;
}
/** A row for a place or number scored in points. */
function pointRow(points, latest, name, note) {
  const g = grade(points), li = el('li', {className: (g === 'x' ? 'right ' : '') + (latest ? 'latest' : '')}), chip = el('i', {}, String(points));
  chip.style.background = green(points); chip.style.color = points >= 95 ? '#fff' : 'inherit';
  li.append(chip, el('span', {className: 'name'}, name), el('span', {className: 'km'}, note)); return li;
}
function pinRow(i, latest) { const r = landed(i); return pointRow(r.points, latest, placeName(i), r.km ? far(r.km) : 'Right on it'); }
function paint(moved) {
  document.body.dataset.board = board(); document.body.dataset.rows = G.max ? 'table' : 'list';
  const {guesses, answer} = round, over = !round.shown && round.over, last = guesses.at(-1);   // the last question shows its answer before the score
  $('title').replaceChildren(G.title); $('title').classList.toggle('long', G.title.length > 16); $('title').append(el('small', {}, groupOf(id) + (rivals().length ? ', challenge' : round.daily ? '' : isDay(round.seed) ? ', ' + dayName(round.seed) : ', ' + (KNOWN[id] ? 'unlimited' : headerRange(rangeOf(round.seed))))));
  cv.hidden = board() !== 'globe'; $('flag').hidden = board() !== 'flag'; $('flag-error').hidden = true; if (board() === 'flag') flag(moved);
  $('photo').hidden = board() !== 'photo'; if (G.board === 'photo') photo();
  cv.setAttribute('aria-label', over ? 'Globe with the answers named. They are also listed below. Arrow keys turn it, plus and minus zoom.' : G.paints && round.shown ? 'Globe with all of it and its countries. Arrow keys turn it, plus and minus zoom, and Enter goes on.' : G.paints && !G.pin ? 'Globe with it drawn, and without borders until you answer. Arrow keys turn it, plus and minus zoom.' : G.pin ? round.shown ? 'Globe with your pin and the place. Arrow keys turn it, plus and minus zoom, and Enter goes on.' : 'Map with coasts only, and a pin fixed in the middle. Arrow keys move the map under it, with Shift for small steps. Plus and minus zoom, and Enter drops the pin.' : G.quiz || G.slide || G.borders ? 'Globe with the country marked. Arrow keys turn it, plus and minus zoom.' : 'Globe showing your guesses, which are also listed below. Arrow keys turn it, plus and minus zoom.');
  cv.tabIndex = board() === 'globe' ? 0 : -1;
  document.body.toggleAttribute('data-pin', !!G.pin); document.body.toggleAttribute('data-big', !!G.quiz || !!G.slide); document.body.toggleAttribute('data-slide', !!G.slide);
  $('slide').hidden = !G.slide || !!over || !!round.shown; $('note').hidden = !!over || !(G.after || G.slide) || !round.shown;
  if (!$('note').hidden) { const p = answer.places[asked()]; $('note').replaceChildren(...G.slide ? ladder(p, last) : G.after(p)); }
  $('drop').hidden = !(G.pin || G.slide || G.quiz && round.shown) || !!over;
  $('drop').textContent = G.count && !round.shown ? G.pin ? 'Drop the pin' : 'Guess' : guesses.length === G.count ? 'See your score' : G.pin && !G.paints ? 'Next place' : 'Next';
  const list = G.scored || G.borders || limit() ? guesses : [...guesses].sort((a, b) => (b === answer) - (a === answer) || G.gap(a, answer) - G.gap(b, answer));
  $('rows').replaceChildren(...list.map((c, i) => G.row ? G.row(i, moved && i === guesses.length - 1) : row(c, moved && c === last)));
  if (!over) for (let i = guesses.length; i < limit(); i++) $('rows').append(el('li', {className: 'slot', ariaHidden: 'true'}));
  $('form').hidden = !!over || !G.ask || !!round.shown || !!G.pin; $('say').hidden = !!over; $('giveup').hidden = !!over || (G.quiz ? !!round.shown : !guesses.length || !!G.scored); $('done').hidden = !over;
  if (over) {
    const note = (G.endNote ?? G.note)(answer);
    $('done').replaceChildren(el('h2', {tabIndex: -1}, G.label(answer) + (note ? ', ' + note : '')),
      el('p', {}, [outcome(tally(), over === 'won'), G.route && `The shortest way needs ${answer.between}`, inARow()].filter(Boolean).join('. ') + (G.route ? '.' : '')), (G.route || G.borders) && reveal() ? el('p', {}, reveal()) : '',
      G.scored || G.route ? '' : el('p', {}, about(answer)), gained(), acts());
    [...$('rows').children].forEach((li, i) => { const old = li.querySelector('.name'); old.replaceWith(el('button', {type: 'button', className: 'name', title: 'Show on the globe', onclick: () => showPlace(G.count ? i : list[i])}, ...old.childNodes)); });
    if (G.board === 'flag') $('done').prepend(el('img', {src: `flags/${answer.id}.svg`, alt: `Flag of ${answer.name}`, width: 120, height: 80}));
  }
  armed = false; $('giveup').textContent = G.quiz ? 'I don’t know' : 'Give up';
  view.dirty = true;
}
/** The next of today's games not finished yet, going on from this one. */
function nextGame() {
  const all = Object.values(GROUPS).flat(), from = all.indexOf(id);
  return [...all.slice(from + 1), ...all.slice(0, from), ...round.seed === dayKey() ? [] : [id]].find(name => { const s = saved('day.' + name); return !(s?.day === dayKey() && s.over); });
}
/** What to do after a round, with the likeliest first. */
function acts(inPanel) {
  const versus = rivals().length > 0, reply = versus && !full(), next = !versus && !inPanel && round.daily && nextGame(), more = !versus && !inPanel && !round.daily, lead = next || more;
  return el('div', {className: 'acts'},
    next ? el('a', {className: 'pill wide', href: '#' + next, onclick: e => { if (next === id) { e.preventDefault(); nextDay(); } }}, `Next: ${GAMES[next].title}`) : more ? el('button', {className: 'pill wide', onclick: another}, 'Play another') : !versus && !inPanel && round.daily ? el('p', {}, 'That was the last of today’s eight games.') : '',
    el('button', {className: 'pill' + (lead ? ' plain' : ''), onclick: reply ? challenge : share}, reply ? 'Send your result' : 'Share'),
    versus ? (inPanel ? '' : el('button', {className: 'pill plain', onclick: results}, 'Scores')) : el('button', {className: 'pill plain', onclick: challenge}, 'Challenge a friend'),
    more ? el('button', {className: 'link', onclick: () => chooseRange(id)}, 'Change options') : el('button', {className: 'link', onclick: another}, round.daily ? 'Play unlimited' : 'Play another'));
}
const inARow = () => { const n = round.daily ? statsOf(id).streak : 0; return n > 1 && round.over === 'won' ? `${num(n)} days in a row` : ''; };
/** Where place i of a round of questions is, and what to call it on the globe. */
const spotOf = i => { const p = round.answer.places[i]; return G.paints ? p.middle : G.pin ? round.answer.city[i] ? city(p) : p.center : G.spot ? G.spot(p) : p.center; };
const captionOf = i => G.pin ? shortName(i) : (G.caption ?? G.label)(round.answer.places[i]);
/** Turns the globe to a country, or to place i of a round of questions, after a round. */
function showPlace(x) {
  round.at = x; cam.set(G.count ? {center: spotOf(x)} : x, false, 2.2); $('board').scrollIntoView({block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth'});
  speak(`The globe shows ${G.count ? captionOf(x) : x.name}`);
}

/* ---------- your map ---------- */
/** The countries it counts: all but the two that no game asks about. */
const mapped = W.countries.filter(c => c.id !== 'ISR' && c.id !== 'PSE'), mappedIds = new Set(mapped.map(c => c.id));
const atlas = () => clean(store.get('atlas'), mappedIds, dayKey(), dayFrom(1));
/** An excellent daily round in each game, judged by its result in the log. */
const EXCELLENT = {
  countries: ['3 guesses or fewer', n => n > 0 && n < 4], routes: ['no guess to spare', (n, day) => n === todays('routes', day).between], neighbours: ['no misses', n => n === 0], pinpoint: ['450 points', n => n >= 450],
  quiz: ['7 of 7', n => n === 7], population: ['450 points', n => n >= 450], flags: ['the first guess', n => n === 1], landmarks: ['7 of 7', n => n === 7], nature: ['450 points', n => n >= 450],
};
function goals(a) {
  const log = dailyLog();
  return milestones(a, mapped, Object.fromEntries(Object.entries(EXCELLENT).filter(([name]) => log[name] || Object.values(GROUPS).flat().includes(name)).map(([name, [text, ok]]) => [name, {title: GAMES[name].title, text, done: !!a.m['best' + name] || Object.entries(log[name] ?? {}).some(([day, n]) => isDay(day) && ok(n, day))}])));
}
/** The countries this round got right. */
function learned() {
  const {guesses, answer, over} = round;
  if (G.paints) return guesses.filter((x, i) => !answer.pin[i] && right(i));
  if (G.quiz) return guesses.filter((_, i) => right(i));
  if (G.slide || G.pin) return answer.places.filter((_, i) => (G.pin ? landed(i).points : G.points(i)) >= 50).map(c => c.id);
  if (G.borders) return guesses.filter(c => G.mark(c) === 'x').map(c => c.id);
  return over !== 'won' ? [] : G.route ? land.used(guesses, answer).map(c => c.id) : [answer.id];
}
function grow() {
  const a = atlas(), moved = add(a, learned().filter(x => mappedIds.has(x)), dayKey()), reached = award(a, goals(a), dayKey());
  if (!moved.flat().length && !reached.length) return;
  store.set('atlas', a); round.gain = {moved, text: reached.at(-1)?.text ?? '', found: totals(a)[0]};   // one milestone a round is enough; the rest are on the map's page
}
/** The countries behind past daily wins, for a device that has none yet: only these two games' answers follow from the date. */
function fromLog(log) {
  const a = {c: {}, m: {}}, wins = ['countries', 'flags'].flatMap(name => Object.entries(log[name] ?? {}).filter(([day, n]) => isDay(day) && n > 0).map(([day]) => [day, name])).sort();
  for (const [day, name] of wins) add(a, [todays(name, day).id].filter(x => mappedIds.has(x)), day);
  return a;
}
/** Makes the first map, or a new one for a damaged save, and mends days that a clock set wrong has put ahead. */
function startAtlas() {
  const old = store.get('atlas'); if (old?.c && typeof old.c === 'object') { const a = atlas(); if (JSON.stringify(a) !== JSON.stringify(old)) store.set('atlas', a); return; }
  const a = fromLog(dailyLog()); award(a, goals(a), dayKey()); store.set('atlas', a);
}
/** What the round added to the map, in the shape of a guess row. */
function gained() {
  if (!round.gain) return '';
  const {moved, text, found} = round.gain, most = text || moved.filter(ids => ids.length).length > 1 ? 2 : 3, names = ids => { const n = ids.map(x => W.byId.get(x).name); return n.length > most ? `${n.slice(0, most - 1).join(', ')} and ${n.length - most + 1} more` : listed(n); };
  const lines = moved.flatMap((ids, i) => ids.length ? [`${['New on your map', 'Known', 'By heart'][i]}: ${names(ids)}`] : []);
  return el('button', {type: 'button', className: 'gain', onclick: showAtlas}, el('i', {}, icon('i-map')), el('span', {}, text ? el('b', {}, text) : '', ...lines.map(t => el('span', {}, t))), el('small', {}, `${num(found)} of ${mapped.length}`));
}
function showAtlas() {
  const a = atlas(), [found, knownWell, heart] = totals(a), all = goals(a), when = day => new Date(day + 'T12:00').toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'});
  const world = el('canvas', {className: 'world'}); world.setAttribute('role', 'img'); world.setAttribute('aria-label', `World map with the ${found} countries you have found coloured. They are listed below.`);
  const done = all.filter(m => a.m[m.key]).sort((x, y) => a.m[x.key] < a.m[y.key] ? 1 : -1), left = all.filter(m => !a.m[m.key]);
  const next = [left.find(m => m.key.startsWith('found')), left.find(m => m.key.startsWith('heart')), ...left.filter(m => m.key.startsWith('best'))].filter(Boolean);   // the continents show theirs above
  const line = (m, note) => el('li', {}, el('span', {}, m.text), el('small', {}, note));
  open('Your map', world,
    el('ul', {className: 'key'}, ...[found, knownWell, heart].map((n, i) => el('li', {className: 'step' + (i + 1)}, el('i'), el('b', {}, num(n)), STEPS[i]))),
    el('p', {className: 'soft'}, 'Get a country right in any game and it is found. Right again a week or more later, it is known. Right once more after a month, you have it by heart.'),
    el('h3', {}, 'Continents'), ...[...new Set(mapped.map(c => c.cont))].sort().map(k => {
      const list = mapped.filter(c => c.cont === k), mine = list.filter(c => a.c[c.id]).sort((x, y) => x.name.localeCompare(y.name)), bar = el('i'); bar.style.width = 100 * mine.length / list.length + '%';
      return el('details', {className: 'cont'}, el('summary', {}, el('b', {}, k), el('small', {}, `${mine.length} of ${list.length}`), el('span', {className: 'bar'}, bar)),
        el('p', {}, mine.length ? mine.map(c => c.name + ['', ' (known)', ' (by heart)'][a.c[c.id][0] - 1]).join(', ') + '.' : 'None yet.'));
    }),
    done.length ? el('h3', {}, 'Milestones') : '', done.length ? el('ul', {className: 'marks'}, ...done.map(m => line(m, when(a.m[m.key])))) : '',
    next.length ? el('h3', {}, 'Still to come') : '', next.length ? el('ul', {className: 'marks'}, ...next.map(m => line(m, m.need > 1 ? `${num(m.have)} of ${num(m.need)}` : m.key.startsWith('best') ? 'Daily' : ''))) : '');
  redrawWorld = () => { if (world.isConnected && panel.open) drawWorld(world, a); }; redrawWorld();
}
let redrawWorld = () => {};
let wide = innerWidth;
addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; redrawWorld(); } });   // not when only Safari's bar slides away
/** The whole world, flat, with each country as strong as you know it. */
function drawWorld(canvas, a) {
  const w = canvas.clientWidth, h = Math.round(w * .47), dpr = Math.min(3, devicePixelRatio || 1), c2 = canvas.getContext('2d'), css = getComputedStyle(document.documentElement), color = n => css.getPropertyValue(n).trim();
  canvas.width = w * dpr; canvas.height = h * dpr; canvas.style.height = h + 'px'; c2.scale(dpr, dpr);
  const p = d3.geoEqualEarth().fitSize([w, h], {type: 'MultiPoint', coordinates: [[-179, 0], [179, 0], [0, 83], [0, -56]]}).precision(.5), path = d3.geoPath(p, c2);
  c2.beginPath(); path(W.moving.land); c2.fillStyle = color('--land'); c2.fill();
  const alpha = [.35, .65, 1], small = [];
  for (const [id, [step]] of Object.entries(a.c)) {
    const c = W.byId.get(id), [[x0, y0], [x1, y1]] = path.bounds(c.main); if (Math.max(x1 - x0, y1 - y0) < 5) { small.push([c, step]); continue; }
    c2.beginPath(); path(c.shape); c2.globalAlpha = alpha[step - 1]; c2.fillStyle = color('--right'); c2.fill(); c2.globalAlpha = 1;
  }
  c2.beginPath(); path(W.moving.borders); c2.strokeStyle = color('--bg'); c2.lineWidth = .6; c2.stroke();
  for (const [c, step] of small) { c2.beginPath(); c2.arc(...p(c.center), 2.6, 0, 7); c2.fillStyle = color('--bg'); c2.fill(); c2.globalAlpha = alpha[step - 1]; c2.fillStyle = color('--right'); c2.fill(); c2.globalAlpha = 1; }
}
/** What is worth remembering about a country. */
const about = c => (secret('quiz', c) ? '' : `Capital: ${c.cap[0]}. `) + (secret('population', c) ? `In ${c.cont}.` : `${people(c.people)} people, in ${c.cont}.`) + (G.borders || secret('neighbours', c) ? '' : c.nb.length ? ` Borders ${listed(c.nb.map(x => W.byId.get(x).name).sort())}.` : ' No land borders.');
/** Whether a daily game not yet finished today asks for this, so that no other game gives it away. */
function secret(name, c) {
  const today = saved('day.' + name); if (name === id || today?.day === dayKey() && today.over) return false;
  return name === 'neighbours' ? todays(name, dayKey()) === c : GAMES[name].puzzle(dayKey(), true).places.includes(c);
}
const listed = a => a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0];
/** The answer in words. */
const reveal = () => G.borders ? round.over === 'won' ? '' : `Missing: ${listed(round.answer.nb.filter(x => !round.guesses.some(c => c.id === x)).map(x => W.byId.get(x).name))}.` : G.route ? example() : G.scored ? '' : `The answer was ${G.label(round.answer)}.`;
/** A shortest route in words, or nothing when it is the very one the player found. */
function example() {
  const way = land.shortest(round.answer), best = round.over === 'won' && round.guesses.length === round.answer.between;
  return best && way.every(c => round.guesses.includes(c)) ? '' : `${best ? 'Another' : 'A'} shortest route: ${way.map(c => c.name).join(', ')}.`;
}
const tries = n => n === 1 ? '1 guess' : `${num(n)} guesses`;
/** Where Unlimited leads: back to an unfinished round, or to a new one. */
function unlimited(name) {
  const last = saved('free.' + name), going = !!last && !last.over && last.guesses.length > 0;
  return {going, href: `#${name}/${going ? last.day : freshSeed(name)}`};
}
/** A seed whose answer you have not had lately. */
function freshSeed(name) {
  const end = endOf(name); let seed = newSeed() + end; if (name === 'routes') return seed; if (GAMES[name].count) return freshSet(name, end);
  const lately = new Set(Object.keys(store.get('played', {})).filter(k => k.startsWith(name + '/')).slice(-Math.min(40, poolFor(name, 'xxxxxx' + end).length >> 1)).map(k => { const s = k.slice(name.length + 1); return isDay(s) ? todays(name, s) : pick(poolFor(name, s), name, s); }));
  for (let i = 0; i < 30 && lately.has(pick(poolFor(name, seed), name, seed)); i++) seed = newSeed() + end;
  return seed;
}
/** A seed for a few questions, with as few as possible of those asked lately. */
function freshSet(name, end) {
  const g = GAMES[name], of = seed => g.puzzle(seed, isDay(seed)).places, rounds = Math.max(1, Math.floor(poolFor(name, 'xxxxxx' + end).length / g.count / 2));
  const lately = new Set(Object.keys(store.get('played', {})).filter(k => k.startsWith(name + '/')).slice(-Math.min(12, rounds)).flatMap(k => { try { return of(k.slice(name.length + 1)); } catch { return []; } }));
  if (name === 'pinpoint') for (const c of GAMES.quiz.puzzle(dayKey(), true).places) if (secret('quiz', c)) lately.add(c);   // it would name the capital
  let best = null, least = Infinity;
  for (let i = 0; i < (lately.size ? 20 : 1) && least; i++) { const seed = newSeed() + end, again = of(seed).filter(p => lately.has(p)).length; if (again < least) { best = seed; least = again; } }
  return best;
}
/** The continents last chosen, unless the save is damaged. */
const wishedRange = () => typeof prefs.range === 'string' ? prefs.range : '';
/** The chosen options as the end of a seed. */
function endOf(name) {
  if (KNOWN[name]) { const {most, kind} = knownChoice(name); return `-${most}${kind}`; }
  const range = wishedRange() && enough(name, wishedRange()) ? wishedRange() : '', kind = name === 'pinpoint' && ['c', 'l'].includes(prefs.pins) ? prefs.pins : '';
  return range || kind ? `-${range}${kind}` : '';
}
/** What unlimited rounds draw from in these games, as last chosen. */
function knownChoice(name) {
  const g = KNOWN[name], s = prefs[name] ?? {}, kind = g.kinds.some(([k]) => k === s.kind) ? s.kind : '', all = g.list(kind).length;
  return {kind, most: stepFor(Number.isInteger(s.most) ? s.most : g.daily, all)};
}
/** How many of the best known can be chosen from a list of this length: steps of 50, or of 25 in a short one, and then all.
 *  A step that would leave out only a few is skipped. */
const stepsOf = all => { const by = all < 100 ? 25 : 50; return [...Array.from({length: Math.floor((all - 10) / by)}, (_, i) => (i + 1) * by), all]; };
/** The step nearest to a number, for a choice made with another list or before there were steps. */
const stepFor = (n, all) => n >= all ? all : stepsOf(all).reduce((best, x) => Math.abs(x - n) < Math.abs(best - n) ? x : best);
/** A bar of choices, of which one is on. `options` are [value, label]. */
function bar(name, title, options, value, onchange, kind = 'three') {
  const g = el('div', {className: `seg ${kind}`}, ...options.map(([v, t]) => el('label', {}, el('input', {type: 'radio', name, value: v, checked: v === value, onchange}), el('span', {}, t)))), head = el('h3', {id: 'for-' + name}, title);
  g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-labelledby', head.id); if (!g.querySelector(':checked')) g.querySelector('input').checked = true;
  return {head, g, get value() { return g.querySelector(':checked').value; }};
}
function chooseKnown(name) {
  const {list: famous, title, kinds} = KNOWN[name]; let {kind, most} = knownChoice(name), size, wish = most === famous(kind).length ? Infinity : most; const note = el('p', {className: 'count'}), place = el('div');
  const maker = bar('maker', title, kinds, kind, () => { kind = maker.value; most = stepFor(wish, famous(kind).length); draw(); });   // from the step last tapped, so that a look at another kind changes nothing
  note.setAttribute('role', 'status');
  function draw() {
    const all = famous(kind).length;
    size = bar('most', 'How well known', stepsOf(all).map(n => [String(n), n === all ? `All ${n}` : `Top ${n}`]), String(most), () => { most = +size.value; wish = most === all ? Infinity : most; tell(); }, 'steps'); place.replaceChildren(size.head, size.g); tell();
  }
  function tell() { const list = famous(kind); note.replaceChildren(el('span', {}, `Best known: ${list[0].name}`), el('span', {}, `Least known: ${list[most - 1].name}`)); }
  draw();
  open(`Unlimited ${GAMES[name].title}`, maker.head, maker.g, place, note, el('div', {className: 'acts'}, el('button', {className: 'pill', onclick: () => { prefer(name, {kind, most}); panel.close(); location.hash = `${name}/${freshSeed(name)}`; }}, 'Play')));
}
const newSeed = () => Array.from({length: 6}, () => Math.floor(Math.random() * 36).toString(36)).join('');
/** Which countries unlimited rounds draw from, asked before the first one and remembered. */
function chooseRange(name) {
  if (KNOWN[name]) return chooseKnown(name);
  const all = Object.keys(CONTINENTS), saved = wishedRange() || all.join('');
  const boxes = all.map(k => el('input', {type: 'checkbox', value: k, checked: saved.includes(k), onchange: count})), small = el('input', {type: 'checkbox', value: 'x', checked: saved.endsWith('x'), onchange: count});
  const note = el('p', {className: 'count'}), play = el('button', {className: 'pill', onclick: () => {
    const r = range(); prefer('range', r === all.join('') ? '' : r); if (pins) prefer('pins', pins.value);
    panel.close(); location.hash = `${name}/${freshSeed(name)}`;
  }}, 'Play');
  const pins = name === 'pinpoint' ? bar('pins', 'What to place', [['', 'Both'], ['l', 'Countries'], ['c', 'Capitals']], prefs.pins ?? '') : null;
  const every = el('button', {type: 'button', className: 'link', onclick: () => { const on = !boxes.every(b => b.checked); boxes.forEach(b => { b.checked = on; }); count(); }});
  note.setAttribute('role', 'status');
  function range() { return [...boxes, small].filter(b => b.checked).map(b => b.value).join(''); }
  function count() {
    every.textContent = boxes.every(b => b.checked) ? 'Clear all' : 'Select all';
    const r = range(), none = r.replace('x', '') === '', ok = !none && enough(name, r), n = ok ? poolFor(name, 'xxxxxx-' + r).length : 0; play.disabled = !ok;
    note.textContent = ok ? `${num(n)} ${GAMES[name].route ? 'routes' : name === 'pinpoint' ? 'places' : 'countries'} that can come up` : none ? 'Choose at least one continent.' : `Too few for this game. Add a continent${small.checked || !r || !enough(name, r + 'x') ? '' : ', or small countries'}.`;
  }
  open(`Unlimited ${GAMES[name].title}`, ...pins ? [pins.head, pins.g] : [], el('div', {className: 'over'}, el('h3', {}, 'Where'), every), el('div', {className: 'range'}, ...boxes.map((b, i) => el('label', {}, b, el('span', {}, CONTINENTS[all[i]])))),
    el('label', {className: 'small'}, small, el('span', {}, el('span', {}, 'Small countries too', el('small', {}, `Such as ${{routes: 'Brunei, Lebanon and Montenegro', neighbours: 'Botswana, Latvia and Luxembourg'}[name] ?? 'Malta, Fiji and Barbados'}`)))), note, el('div', {className: 'acts'}, play));
  count();
}
function another() { if (round.daily || !KNOWN[id] && wishedRange() && !enough(id, wishedRange())) return chooseRange(id); $('panel').close(); location.hash = `${id}/${freshSeed(id)}`; scrollTo(0, 0); }

let armed = false;
$('giveup').onclick = () => {
  if (G.quiz) return reply(null);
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
  if (chosen) $('hits').children[at]?.scrollIntoView({block: 'nearest'});
  at >= 0 ? $('q').setAttribute('aria-activedescendant', 'hit' + at) : $('q').removeAttribute('aria-activedescendant');
}
/** Suggestions. Where the capital is the answer, typing its country must not bring it up as a near spelling. */
function find(text) {
  const found = search(W.countries, text, G.keys, 5), k = norm(text);
  return id === 'quiz' && W.countries.some(c => c.keys.includes(k)) ? found.filter(h => h.score < 3) : found;
}
$('q').oninput = () => { $('toast').classList.remove('on'); hits = find($('q').value); showHits(); };
$('q').onkeydown = e => {
  if (e.key === 'Escape') { hits = []; showHits(); }
  if (!/^Arrow(Up|Down)$/.test(e.key)) return;
  if (!hits.length) { hits = find($('q').value); showHits(); if (!hits.length) return; }
  e.preventDefault(); chosen = true; at = e.key === 'ArrowDown' ? (at + 1) % hits.length : (Math.max(at, 0) + hits.length - 1) % hits.length; mark();
};
$('form').onsubmit = e => {
  e.preventDefault();
  if (!norm($('q').value)) return $('q').focus();
  if (chosen && hits[at]) return guess(hits[at].c);
  hits = find($('q').value);
  const exact = hits.filter(h => h.score === 0), sure = exact.length === 1 ? exact[0] : hits.length === 1 && hits[0].score < 3 ? hits[0] : null;
  if (sure) return guess(sure.c);
  showHits();
  toast(!hits.length ? `Not one of the 195 ${G.ask === 'Capital city' ? 'capitals' : 'countries'}` : hits[0].score === 3 ? `Did you mean ${G.label(hits[0].c)}?` : 'Choose one from the list');
};
$('hits').onmousedown = e => e.preventDefault();
$('form').addEventListener('focusout', e => { if (e.relatedTarget && !$('form').contains(e.relatedTarget) && hits.length) { hits = []; showHits(); } });   // not when an iPhone puts its keyboard away, which moves to nothing
document.addEventListener('pointerdown', e => { if (!$('form').contains(e.target) && hits.length) { hits = []; showHits(); } });

/* ---------- the globe and the outline ---------- */
const cv = $('canvas'), ctx = cv.getContext('2d');
const view = {moved: -1e3, dirty: true, w: 0, h: 0, lon: 10, lat: 20, k: 1};
const cam = {
  move: null,
  set(c, now, k = 1) {
    const to = c ? c.center : G.pin ? [-35, 12] : [10, 20];   // Pinpoint starts over open sea, so the pin gives nothing away
    const from = [view.lon, view.lat], fly = d3.geoInterpolate(from, to);
    if (now || calm.matches) { [view.lon, view.lat] = to; view.k = k; this.move = null; }
    else this.move = {t0: performance.now(), ms: 600, fly, k0: view.k, k1: k};
    view.dirty = true;
  },
  /** Two points in view. */
  both(a, b, now) {
    const to = d3.geoInterpolate(a, b)(.5), k = Math.max(1, Math.min(6, 1 / Math.sin(Math.min(Math.PI / 2, d3.geoDistance(a, b) / 2 + .22))));
    if (now || calm.matches) { [view.lon, view.lat] = to; view.k = k; this.move = null; }
    else this.move = {t0: performance.now(), ms: 600, fly: d3.geoInterpolate([view.lon, view.lat], to), k0: view.k, k1: k};
    view.dirty = true;
  },
};
new ResizeObserver(() => {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  if (!r.width) return;
  const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr); if (w === cv.width && h === cv.height && view.w) return;
  view.w = r.width; view.h = r.height; cv.width = w; cv.height = h; view.dpr = dpr; view.dirty = true;
  draw(performance.now());   // a new size wipes the canvas, and waiting for the next frame would show it empty
}).observe(cv);
const radius = () => Math.min(view.w, view.h) / 2 - 9;   // room for a marker at the edge
// Zoomed in, only the part inside the circle is worth working out.
const projection = (nudge = 0) => d3.geoOrthographic().rotate([-view.lon - nudge, -view.lat]).translate([view.w / 2, view.h / 2]).scale(radius() * view.k).clipAngle(view.k > 1.05 ? Math.min(90, Math.asin(1 / view.k) * 57.3 + 4) : 90).precision(.4);

function frame(now) { requestAnimationFrame(frame); draw(now); }
function draw(now) {
  if (!round || $('game').hidden) return;
  const m = cam.move;
  if (m) {
    const t = Math.min(1, (now - m.t0) / m.ms), e = 1 - (1 - t) ** 3;
    [view.lon, view.lat] = m.fly(e); view.k = m.k0 + (m.k1 - m.k0) * e; view.dirty = true;
    if (t === 1) cam.move = null;
  }
  if (!view.dirty || !view.w || cv.hidden) return;
  // While it moves, draw a lighter map. At rest, the full one is worth its time only from close by.
  const busy = !!cam.move || now - view.moved < 140;
  view.dirty = busy;
  view.map = view.k > 2.5 ? busy ? W.movingClose : W.map : busy ? W.moving : W.close;
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); ctx.clearRect(0, 0, view.w, view.h);
  const css = getComputedStyle(document.documentElement), color = n => css.getPropertyValue(n).trim();
  globe(color);
  const spot = [view.lon, view.lat, view.k].join(); if (busy || !G.pin || round.over || round.shown || spot === view.told) return;
  view.told = spot; clearTimeout(resting); resting = setTimeout(() => { if (G?.pin && !round.over && !round.shown) speak(`Pin at ${where()}`); }, 500);   // once the map rests, however it was moved
}
function globe(color) {
  let p = projection(), path = d3.geoPath(p, ctx); const {guesses, over, answer} = round, r = radius();   // zooming magnifies the map inside the same circle
  ctx.save(); ctx.beginPath(); ctx.arc(view.w / 2, view.h / 2, r, 0, 7); ctx.fillStyle = color('--sea'); ctx.fill(); ctx.clip();
  ctx.beginPath(); path(view.map.land);
  // At a few exact angles d3 takes the whole disc for land. A hundred metres to the side it does not, and nobody can see the difference.
  for (let i = 1; i < 4 && !view.dirty && flooded(p, r); i++) { p = projection(i * .001); path = d3.geoPath(p, ctx); ctx.beginPath(); path(view.map.land); }
  ctx.fillStyle = color('--land'); ctx.fill();
  if (G.paints) return G.paints(color, p, path, r);
  if (G.pin) return pins(color, p, path, r);
  if (G.quiz || G.slide) return quizMap(color, p, path, r);
  const ends = G.route ? [answer.from, answer.to] : G.borders ? [answer] : [], pale = G.route || G.borders;
  const missed = !over || G.route && over === 'won' ? [] : (G.route ? land.shortest(answer) : G.borders ? answer.nb.map(x => W.byId.get(x)) : [answer]).filter(c => !guesses.includes(c));
  const shown = [...guesses, ...missed, ...ends];
  const tint = c => { if (ends.includes(c)) return color('--ink'); const m = worth(c); return color(m === 'x' ? '--right' : G.borders ? '--miss' : '--h' + m); };
  for (const c of shown) { ctx.beginPath(); path(view.map.shape(c)); ctx.fillStyle = tint(c); ctx.globalAlpha = pale && missed.includes(c) ? .4 : 1; ctx.fill(); ctx.globalAlpha = 1; }   // missed countries are paler
  ctx.lineJoin = 'round'; ctx.strokeStyle = color('--coast'); ctx.lineWidth = .8; ctx.beginPath(); path(view.map.borders); path(view.map.coast); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(view.w / 2, view.h / 2, r, 0, 7); ctx.strokeStyle = color('--coast'); ctx.lineWidth = 1; ctx.stroke();
  const here = [view.lon, view.lat], dots = [];
  for (const c of shown) {
    const spot = c.center;
    if (d3.geoDistance(here, spot) > 1.5) continue;
    const [[x0, y0], [x1, y1]] = path.bounds(c.main); if (Math.max(x1 - x0, y1 - y0) > 9) continue;   // too small to see without a marker
    const [x, y] = p(spot); if (Math.hypot(x - view.w / 2, y - view.h / 2) > r) continue;
    dots.push([x, y]); ctx.beginPath(); ctx.arc(x, y, c === answer ? 8 : 6.5, 0, 7); ctx.fillStyle = tint(c); ctx.fill(); ctx.strokeStyle = color('--ink'); ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.font = '700 14px "Libre Franklin", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4;
  const names = [];   // where a name already stands, so that none covers another; the ends come first
  const told = [...new Set([...round.at ? [round.at] : [], ...G.borders ? [...ends, ...guesses.filter(c => G.mark(c) === 'x'), ...missed] : G.route ? ends : over ? [answer] : []])];
  for (const c of told) {
    if (d3.geoDistance(here, c.center) > 1.5) continue;
    const chief = ends.includes(c) || c === answer || c === round.at; ctx.font = `${chief ? '700 14px' : '600 12px'} "Libre Franklin", sans-serif`;
    const box = path.bounds(c.main), small = chief && box[1][1] - box[0][1] < 44, dot = Math.max(box[1][0] - box[0][0], box[1][1] - box[0][1]) <= 9;   // name a small country from above, not over it
    const [x, mid] = p(c.center), half = ctx.measureText(c.name).width / 2 + 4, tx = Math.max(half, Math.min(view.w - half, x)), first = dot ? mid - 19 : small ? box[0][1] - 10 : mid;
    if (Math.hypot(x - view.w / 2, mid - view.h / 2) > r || G.borders && small && c !== round.at) continue;   // the message names it, and above it is another country
    const free = t => !names.some(n => Math.abs(n.y - t) < 14 && Math.abs(n.x - tx) < n.half + half) && !dots.some(([dx, dy]) => Math.abs(dy - t) < 14 && Math.abs(dx - tx) < half + 6);
    const y = (chief ? [first, first - 14, dot ? mid + 19 : box[1][1] + 12, first - 28] : [first]).find(free) ?? (chief ? first : null); if (y === null) continue;
    names.push({x: tx, y, half}); ctx.strokeStyle = color('--bg'); ctx.strokeText(c.name, tx, y + 5); ctx.fillStyle = color('--ink'); ctx.fillText(c.name, tx, y + 5);
  }
}
/** Whether the land about to be filled covers sea as well. Only a disc that is land all over is looked at closely, as that takes time. */
function flooded(p, r) {
  const spots = Array.from({length: 13}, (_, i) => { const a = i * 2.4, d = r * .95 * Math.sqrt(i / 12); return [view.w / 2 + d * Math.cos(a), view.h / 2 + d * Math.sin(a)]; });
  return spots.every(([x, y]) => ctx.isPointInPath(x * view.dpr, y * view.dpr)) && spots.some(s => { const at = p.invert(s); return at && [W.moving, view.map].every(m => !d3.geoContains(m.land, at)); });   // the light map answers most of it sooner
}
/** The country being asked about, then its answer. At the end, every one, green where you were right. */
function quizMap(color, p, path, r) {
  const {guesses, answer, shown} = round, over = !shown && round.over, i = asked(), cx = view.w / 2, cy = view.h / 2;
  const good = n => G.slide ? G.points(n) >= 50 : right(n), tint = n => color(shown || over ? (good(n) ? '--right' : '--h3') : '--ink');
  const marked = (over ? [...answer.places.entries()] : [[i, answer.places[i]]]).flatMap(([n, q]) => G.places(q).map(c => [n, c]));
  for (const [n, c] of marked) { ctx.beginPath(); path(view.map.shape(c)); ctx.fillStyle = tint(n); ctx.fill(); }
  ctx.lineJoin = 'round'; ctx.strokeStyle = color('--coast'); ctx.lineWidth = .8; ctx.beginPath(); path(view.map.borders); path(view.map.coast); ctx.stroke(); ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.strokeStyle = color('--coast'); ctx.lineWidth = 1; ctx.stroke();
  const dots = [];
  for (const [n, c] of marked) {   // too small to see without a marker
    const [[x0, y0], [x1, y1]] = path.bounds(c.main); if (Math.max(x1 - x0, y1 - y0) > 9 || d3.geoDistance([view.lon, view.lat], c.center) > 1.5) continue;
    const [x, y] = p(c.center); if (Math.hypot(x - cx, y - cy) > r) continue;
    dots.push([x, y]); ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fillStyle = tint(n); ctx.fill(); ctx.strokeStyle = color('--bg'); ctx.lineWidth = 2; ctx.stroke();
  }
  if (over) return placeNames(color, p, r, dots);
  if (!shown || !G.spot) return;
  const spot = G.spot(answer.places[i]); if (d3.geoDistance([view.lon, view.lat], spot) > 1.5) return;
  const [x, y] = p(spot), name = G.caption(answer.places[i]); if (Math.hypot(x - cx, y - cy) > r) return;
  ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fillStyle = color('--bg'); ctx.fill(); ctx.strokeStyle = color('--ink'); ctx.lineWidth = 2; ctx.stroke();
  ctx.font = '700 14px "Libre Franklin", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4;
  const half = ctx.measureText(name).width / 2 + 4, tx = Math.max(half, Math.min(view.w - half, x)); ctx.strokeStyle = color('--bg'); ctx.strokeText(name, tx, y - 13); ctx.fillStyle = color('--ink'); ctx.fillText(name, tx, y - 13);
}
/** After a round of questions, the names of its places, leaving out any that would cover another. The one asked for comes first. */
function placeNames(color, p, r, dots, heads = []) {
  const taken = [...dots.map(([x, y]) => ({x, y, half: 8, tall: 13})), ...heads.map(([x, y]) => ({x, y: y - 19, half: 10, tall: 16}))], order = round.answer.places.map((_, i) => i).sort((a, b) => (b === round.at) - (a === round.at));
  ctx.textAlign = 'center'; ctx.lineWidth = 4;
  for (const i of order) {
    const spot = spotOf(i), name = captionOf(i); if (d3.geoDistance([view.lon, view.lat], spot) > 1.5) continue;
    const [x, y] = p(spot); if (Math.hypot(x - view.w / 2, y - view.h / 2) > r) continue;
    ctx.font = `${i === round.at ? '700 14px' : '600 12px'} "Libre Franklin", sans-serif`;
    const half = ctx.measureText(name).width / 2 + 4, tx = Math.max(half, Math.min(view.w - half, x)), spots = G.pin ? [y + 17, y - 14] : [y - 14, y + 17], ty = spots.find(t => !taken.some(n => Math.abs(n.y - t) < (n.tall ?? 15) && Math.abs(n.x - tx) < n.half + half)) ?? (i === round.at ? spots[0] : null); if (ty === null) continue;
    taken.push({x: tx, y: ty, half}); ctx.strokeStyle = color('--bg'); ctx.strokeText(name, tx, ty + 4); ctx.fillStyle = color('--ink'); ctx.fillText(name, tx, ty + 4);
  }
}
/** Where to write each country's name: a spot of it in sight, clear of the feature. Worked out once the globe rests, then kept for the question. */
function nameSpots(p, r, f, lands) {
  const key = `${roundKey()}/${asked()}`; if (round.spots?.key === key) return round.spots.list; if (cam.move || view.dirty) return [];
  const cx = view.w / 2, cy = view.h / 2, line = f.lines.flat().map(x => d3.geoDistance(x, [view.lon, view.lat]) < 1.5 ? p(x) : null).filter(Boolean), grid = [];
  for (let x = -.84; x <= .85; x += .12) for (let y = -.84; y <= .85; y += .12) if (Math.hypot(x, y) < .86) { const q = [cx + x * r, cy + y * r], at = p.invert(q); if (at) grid.push({at, q, clear: Math.min(34, ...line.map(l => Math.hypot(l[0] - q[0], (l[1] - q[1]) * 1.6))) - Math.hypot(x, y) * 12}); }
  // The smallest country has the least choice, so it goes first. Each keeps clear of the pin and of the names before it.
  const pin = round.answer.pin[asked()] && p(round.guesses[asked()]), put = pin ? [{x: pin[0], y: pin[1] - 20, half: 18, tall: 32}] : [];
  const list = [...lands].sort((a, b) => a.area - b.area).map(c => {
    const s = W.moving.shape(c), half = c.name.length * 3.6 + 4, clash = ([x, y]) => put.some(n => Math.abs(n.y - y) < n.tall && Math.abs(n.x - x) < n.half + half) ? 80 : 0;
    const best = grid.filter(g => d3.geoContains(s, g.at)).map(g => ({...g, clear: g.clear - clash(g.q)})).reduce((a, b) => b.clear > (a?.clear ?? -999) ? b : a, null); if (best) put.push({x: best.q[0], y: best.q[1], half, tall: 17}); return [c, best?.at ?? c.center];
  });
  round.spots = {key, list}; return list;
}
/** Before the answer, far enough out to see which part of the world it is; after it, close enough to see its countries. */
function wildAim(now) {
  const f = round.over && !round.shown || G.pin && !round.shown ? null : round.answer.places[asked()], pin = f && G.pin && round.guesses[asked()];
  if (!pin) return cam.set(f && {center: f.middle}, now, !f ? 1 : round.shown ? f.zoom : Math.min(1.5, f.zoom));
  const ends = [pin, ...f.lines.flat()], center = d3.geoCentroid({type: 'MultiPoint', coordinates: [pin, f.middle, f.middle]}), far = Math.max(...ends.map(x => d3.geoDistance(center, x)));   // all of it, and the pin
  cam.set({center}, now, Math.max(1, Math.min(7, 1 / Math.sin(Math.min(Math.PI / 2, far + .08)))));
}
/** Rivers and mountains: coasts alone until the answer, then the countries with their names. At the end, all five. */
function wildMap(color, p, path, r) {
  const {answer, guesses, shown} = round, over = !shown && round.over, i = asked(), f = answer.places[i], mine = shown && !answer.pin[i] && guesses[i] && !right(i) ? W.byId.get(guesses[i]) : null;
  // A range may be several outlines that overlap: the fill comes last, and hides the edges inside.
  const draw = x => { ctx.beginPath(); path(x.shape); ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = color(x.kind === 'm' ? '--range' : '--river'); ctx.lineWidth = 3; ctx.stroke(); if (x.kind === 'm') { ctx.fillStyle = color('--range-in'); ctx.fill(); } };
  const lands = shown ? countriesOf(f) : [];
  if (shown) { ctx.globalAlpha = .3; for (const c of lands) { ctx.beginPath(); path(view.map.shape(c)); ctx.fillStyle = color('--right'); ctx.fill(); } ctx.globalAlpha = 1; if (mine) { ctx.beginPath(); path(view.map.shape(mine)); ctx.fillStyle = color('--h3'); ctx.fill(); } }
  ctx.lineJoin = 'round'; ctx.strokeStyle = color('--coast'); ctx.lineWidth = .8; ctx.beginPath(); path(view.map.coast); if (shown || over) path(view.map.borders); ctx.stroke();
  if (over) answer.places.forEach(draw); else if (shown || !answer.pin[i]) draw(f);
  const pin = shown && answer.pin[i] ? guesses[i] : null, d = pin && landed(i); if (d?.km) { ctx.beginPath(); path({type: 'LineString', coordinates: [pin, d.at]}); ctx.strokeStyle = color('--ink'); ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.stroke(); ctx.setLineDash([]); }
  ctx.restore(); ctx.beginPath(); ctx.arc(view.w / 2, view.h / 2, r, 0, 7); ctx.strokeStyle = color('--coast'); ctx.lineWidth = 1; ctx.stroke();
  const seen = spot => { if (d3.geoDistance([view.lon, view.lat], spot) > 1.5) return null; const q = p(spot); return Math.hypot(q[0] - view.w / 2, q[1] - view.h / 2) <= r ? q : null; };
  if (over) return placeNames(color, p, r, []);
  if (shown) {
    const taken = [], at = pin && seen(pin); if (at) taken.push({x: at[0], y: at[1] - 20, half: 14, tall: 28});
    ctx.font = '600 12px "Libre Franklin", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4;
    for (const [c, spot] of nameSpots(p, r, f, [...mine ? [mine] : [], ...lands])) {
      const q = seen(spot); if (!q) continue; const half = ctx.measureText(c.name).width / 2 + 4, x = Math.max(half, Math.min(view.w - half, q[0]));
      if (taken.some(n => Math.abs(n.y - q[1]) < (n.tall ?? 15) && Math.abs(n.x - x) < n.half + half)) continue; taken.push({x, y: q[1], half}); ctx.strokeStyle = color('--bg'); ctx.strokeText(c.name, x, q[1] + 4); ctx.fillStyle = color('--ink'); ctx.fillText(c.name, x, q[1] + 4);
    }
    if (at) marker(color, ...at, 1);
  } else if (answer.pin[i]) marker(color, view.w / 2, view.h / 2, 1);
}
/** Pinpoint: only coasts until a pin has landed, then the place, its pin and the gap between them. */
function pins(color, p, path, r) {
  const {guesses, answer, shown} = round, over = !shown && round.over, which = over ? guesses.map((_, i) => i) : shown ? [guesses.length - 1] : [], here = [view.lon, view.lat], cx = view.w / 2, cy = view.h / 2;
  for (const i of which) if (!answer.city[i]) { ctx.beginPath(); path(view.map.shape(answer.places[i])); ctx.fillStyle = color('--right'); ctx.fill(); }
  ctx.lineJoin = 'round'; ctx.strokeStyle = color('--coast'); ctx.lineWidth = .8; ctx.beginPath(); path(view.map.coast); if (which.length) path(view.map.borders); ctx.stroke();
  for (const i of which) {
    const {km: d, at} = landed(i);
    if (d) { ctx.beginPath(); path({type: 'LineString', coordinates: [guesses[i], at]}); ctx.strokeStyle = color('--ink'); ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.stroke(); ctx.setLineDash([]); }
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.strokeStyle = color('--coast'); ctx.lineWidth = 1; ctx.stroke();
  const seen = spot => { if (d3.geoDistance(here, spot) > 1.5) return null; const q = p(spot); return Math.hypot(q[0] - cx, q[1] - cy) <= r ? q : null; };
  const dots = [], heads = [];
  for (const i of which) {
    const c = answer.places[i], town = answer.city[i], spot = town || c.tiny ? seen(town ? city(c) : c.center) : null, pin = seen(guesses[i]);
    if (spot) { dots.push(spot); ctx.beginPath(); ctx.arc(...spot, 7, 0, 7); ctx.fillStyle = color('--right'); ctx.fill(); ctx.strokeStyle = color('--ink'); ctx.lineWidth = 1.5; ctx.stroke(); }
    if (pin) { heads.push(pin); marker(color, ...pin, over ? .7 : 1); }
  }
  if (over) placeNames(color, p, r, dots, heads); else if (!shown) marker(color, cx, cy, 1);
}
/** A pin whose tip is at x, y. */
function marker(color, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-3, -12, -13, -16, -13, -27); ctx.arc(0, -27, 13, Math.PI, 0); ctx.bezierCurveTo(13, -16, 3, -12, 0, 0);
  ctx.fillStyle = color('--ink'); ctx.fill(); ctx.strokeStyle = color('--bg'); ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -27, 4.5, 0, 7); ctx.fillStyle = color('--bg'); ctx.fill(); ctx.restore();
}
requestAnimationFrame(frame);

/** Population: the slider goes up in equal ratios, so that a small country has as much room as a large one. */
const START_SIZE = 5e7;
const slid = () => sizes[+$('size').value];
function slideTo(n) {
  const box = $('size'); box.min = rangeOf(round.seed).endsWith('x') ? 0 : sizes.findIndex(x => x >= 1e6); box.max = sizes.length - 1;
  box.value = sizes.reduce((best, x, i) => Math.abs(Math.log(x / n)) < Math.abs(Math.log(sizes[best] / n)) ? i : best, 0); slideSays();
}
function slideSays() { const t = people(slid()); $('size-now').textContent = t; $('size').setAttribute('aria-valuetext', t); }
$('size').oninput = slideSays;
for (const [k, by] of [['fewer', -1], ['more', 1]]) $(k).onclick = () => { $('size').value = +$('size').value + by; slideSays(); };
$('size').onkeydown = e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); drop(); } };
/** The answer between the two countries closest in size, with your guess beside them. */
function ladder(c, guess) {
  const near = [...new Set([...known, c])].filter(x => x === c || !unfair.population.includes(x.id) && !round.answer.places.slice(asked()).includes(x))   // not one still to be asked
    .sort((a, b) => b.people - a.people), i = near.indexOf(c);
  const rows = near.slice(Math.max(0, i - 1), i + 2).map(x => [x.name, x.people, x === c ? 'is' : '']), most = Math.max(guess, ...rows.map(r => r[1]));
  return [['Your guess', guess, 'you'], ...rows].sort((a, b) => b[1] - a[1]).map(([name, n, kind]) => { const bar = el('i'); bar.style.width = 100 * n / most + '%'; return el('div', {className: 'size ' + kind}, el('span', {}, name), el('b', {}, people(n)), bar); });
}
/** Landmarks: the photo. The next one is fetched early. */
function photo() {
  const i = asked(), l = round.answer.places[i], next = round.answer.places[i + 1], img = $('photo').querySelector('img'), src = `landmarks/${l?.id}.webp`;
  if (!l || round.over || img.getAttribute('src') === src) return;
  img.onload = () => { if (next) new Image().src = `landmarks/${next.id}.webp`; };   // only then, so that it does not hold this one up
  $('photo').classList.remove('failed'); img.onerror = () => $('photo').classList.add('failed'); img.alt = l.name; img.src = src;
}
/** The flag under six covers. They come off in an order set by the puzzle, so everyone sees the same pieces. */
function flag(moved) {
  const box = $('flag'), img = box.querySelector('img'), src = `flags/${round.answer.id}.svg`, seed = round.seed;
  const order = [0, 1, 2, 3, 4, 5].sort((a, b) => hash(seed + a) - hash(seed + b)), open = Math.min(6, round.guesses.length + 1);
  if (img.getAttribute('src') !== src) {
    box.classList.remove('ready');
    img.onload = () => { box.style.setProperty('--ratio', img.naturalWidth / img.naturalHeight); box.classList.add('ready'); if (round && board() === 'flag') flag(); };
    img.onerror = () => { img.removeAttribute('src'); if (round && board() === 'flag') { box.hidden = true; $('flag-error').hidden = false; speak('The flag did not load. There is a button to try again.'); } };
    img.src = src;
  }
  box.querySelectorAll('i').forEach((t, i) => t.classList.toggle('off', order.indexOf(i) < open));
  const seen = box.classList.contains('ready') ? order.slice(0, open).map(i => `${PIECES[i]}: ${listed(coloursOf(img, i))}`) : [];
  box.setAttribute('aria-label', `Part of the hidden flag, ${open} of 6 pieces shown. ${seen.join('. ')}`);
  if (moved && seen.length) speak(`New piece, ${seen.at(-1)}`);
}
const PIECES = ['Top left', 'Top middle', 'Top right', 'Bottom left', 'Bottom middle', 'Bottom right'];
/** The colours in one piece of a flag, the largest first: what anyone looking at it sees, and no more. */
function coloursOf(img, piece) {
  const w = 60, h = 60, c = document.createElement('canvas').getContext('2d', {willReadFrequently: true}), iw = img.naturalWidth / 3, ih = img.naturalHeight / 2, count = {};
  c.drawImage(img, piece % 3 * iw, Math.floor(piece / 3) * ih, iw, ih, 0, 0, w, h);
  const d = c.getImageData(0, 0, w, h).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 127) { const n = colourName(d[i], d[i + 1], d[i + 2]); count[n] = (count[n] ?? 0) + 1; }
  // A little of a colour that lies between two others there is only the soft edge where they meet.
  const all = Object.entries(count).sort((a, b) => b[1] - a[1]), real = ([n, much]) => much > w * h * .025 && !(much < w * h * .12 && BLENDS[n]?.some(pair => pair.every(x => count[x] > much)));
  const big = all.filter(real).slice(0, 4).map(([n]) => n); return big.length ? big : ['nothing'];
}
const BLENDS = {'light blue': [['blue', 'white'], ['dark blue', 'white']], grey: [['black', 'white'], ['blue', 'white'], ['dark blue', 'white'], ['green', 'white'], ['yellow', 'white']], orange: [['red', 'yellow'], ['dark red', 'yellow']], brown: [['red', 'black'], ['orange', 'black'], ['red', 'green'], ['orange', 'white']], purple: [['red', 'blue'], ['red', 'dark blue']], green: [['yellow', 'light blue'], ['yellow', 'blue']], 'dark red': [['red', 'black'], ['red', 'green'], ['red', 'yellow'], ['red', 'blue']]};
function colourName(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), light = (max + min) / 2, chroma = max - min;
  if (chroma < (light < 80 ? 20 : 40)) return light > 200 ? 'white' : light < 60 ? 'black' : 'grey';
  const hue = (max === r ? (g - b) / chroma + 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4) % 6 * 60;
  if (hue < 14 || hue >= 330) return max < 170 ? 'dark red' : 'red';
  if (hue < 40) return light < 90 ? 'brown' : 'orange';
  return hue < 68 ? 'yellow' : hue < 170 ? 'green' : hue >= 262 ? 'purple' : light < 66 && chroma < 90 ? 'dark blue' : light > 140 || hue < 205 && light > 85 ? 'light blue' : 'blue';
}

$('flag-error').querySelector('button').onclick = () => { paint(false); $('title').focus({preventScroll: true}); };

// Spin with a finger or mouse; pinch or wheel to zoom. The page scrolls from anywhere outside the circle.
const fingers = new Map(); let pinch = 0, tap = null;
cv.addEventListener('pointerdown', e => {
  if ((!G || !round || board() !== 'globe')) return;
  const r = cv.getBoundingClientRect(); if (Math.hypot(e.clientX - r.left - view.w / 2, e.clientY - r.top - view.h / 2) > radius()) return;
  cam.move = null; $('q').blur(); fingers.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); pinch = 0; tap = fingers.size === 1 ? [e.clientX, e.clientY, r] : null;
});
cv.addEventListener('pointermove', e => {
  const was = fingers.get(e.pointerId); if (!was) return;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > 8) tap = null;
  if (fingers.size === 2) {
    const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) zoom(d / pinch); pinch = d; return;
  }
  const turn = 57.3 / (radius() * view.k); view.moved = performance.now();
  view.lon -= (e.clientX - was[0]) * turn; view.lat = Math.max(-85, Math.min(85, view.lat + (e.clientY - was[1]) * turn)); view.dirty = true;
});
for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => {
  const at = tap && t === 'pointerup' && G?.pin && !round.over && !round.shown ? projection().invert([e.clientX - tap[2].left, e.clientY - tap[2].top]) : null;
  fingers.delete(e.pointerId); pinch = 0; tap = null;
  if (at) { cam.move = {t0: performance.now(), ms: calm.matches ? 1 : 250, fly: d3.geoInterpolate([view.lon, view.lat], at), k0: view.k, k1: view.k}; view.dirty = true; }   // Pinpoint: jump to a tapped spot
});
cv.addEventListener('touchstart', e => { const t = e.touches[0], r = cv.getBoundingClientRect(); if (G && round && board() === 'globe' && Math.hypot(t.clientX - r.left - view.w / 2, t.clientY - r.top - view.h / 2) <= radius()) e.preventDefault(); }, {passive: false});
cv.addEventListener('wheel', e => { if ((!G || !round || board() !== 'globe')) return; e.preventDefault(); zoom(Math.exp(-e.deltaY / 400)); }, {passive: false});
cv.addEventListener('keydown', e => {
  const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[e.key];
  if ((G?.pin || G?.paints && round?.shown) && e.key === 'Enter') { e.preventDefault(); if (!e.repeat) drop(); return; }
  if ((!G || !round || board() !== 'globe') || !d && !'+=-'.includes(e.key)) return;
  e.preventDefault(); cam.move = null;
  if (!d) return zoom(e.key === '-' ? 1 / 1.3 : 1.3);
  const by = (e.shiftKey ? 1.2 : 12) / view.k; view.lon += d[0] * by; view.lat = Math.max(-85, Math.min(85, view.lat + d[1] * by)); view.dirty = true;
});
/** Where the middle of the globe is, in words. */
function where() {
  const lon = ((view.lon + 540) % 360 + 360) % 360 - 180, say = (n, a, b) => { const v = Math.abs(n).toFixed(view.k > 3 ? 1 : 0); return +v ? `${v} degrees ${n > 0 ? a : b}` : null; };
  return `${say(view.lat, 'north', 'south') ?? 'the equator'}, ${say(lon, 'east', 'west') ?? '0 degrees'}`;
}
function zoom(f) { view.moved = performance.now(); view.k = Math.max(1, Math.min(8, view.k * f)); view.dirty = true; }

/* ---------- panels ---------- */
const panel = $('panel');
function show(title, ...body) { open(title, ...body); }
function open(title, ...body) { $('panel-title').textContent = title; $('panel-body').replaceChildren(...body); if (!panel.open) panel.showModal(); panel.focus(); panel.scrollTop = 0; }
panel.querySelector('.close').onclick = () => panel.close();
panel.addEventListener('close', settle);
/** Gives focus a place when what had it has gone: the result, or else the title. Never the text box, which would open a phone's keyboard. */
function settle() { if (round && [null, document.body].includes(document.activeElement)) (round.over && !round.shown && $('done').querySelector('h2') || $('title')).focus({preventScroll: true}); }
panel.onclick = e => { if (e.target === panel) { const r = panel.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) panel.close(); } };

function help(first) {
  const open = (title, ...body) => show(title, ...body, el('div', {className: 'acts stay'}, el('button', {className: 'pill', onclick: () => panel.close()}, first === true ? 'Play' : 'Done')));
  const body = [el('p', {}, G.line + (G.max ? '.' : ' in as few guesses as you can.')), el('h3', {}, 'How it works'), el('ul', {className: 'how'}, ...G.how.map(t => el('li', {}, t)))];
  if (G.route) {
    const ends = {from: W.byId.get('BGR'), to: W.byId.get('CHE')};
    body.push(el('h3', {}, 'Example: Bulgaria to Switzerland'), ...['HUN', 'ITA', 'ESP'].map(t => { const c = W.byId.get(t), n = land.extra(c, ends), s = el('div', {className: 'sample'}, el('i'), el('b', {}, c.name), el('span', {}, longer(n))); s.style.setProperty('--heat', n ? `var(--h${n === 1 ? 2 : 0})` : 'var(--right)'); return s; }), el('p', {className: 'next'}, 'A new puzzle every day at midnight.'));
    return open('How to play', ...body);
  }
  if (G.scored || G.borders) { body[0].textContent = G.line + '.'; body.push(el('p', {className: 'next'}, 'A new puzzle every day at midnight.')); return open('How to play', ...body); }
  const [a, tried] = G.sample, answer = W.byId.get(a); body.push(el('h3', {}, `Example: the answer is ${G.label(answer)}`));
  if (G.max) {
    body.push(el('ol', {className: 'rows'}, ...[...tried, a].map(t => { const c = W.byId.get(t), d = G.gap(c, answer), li = el('li', {className: c === answer ? 'right' : ''}, ...cells(c, answer)); li.style.setProperty('--heat', heat(d)); if (c !== answer) li.lastChild.style.color = step(d) > 3 ? '#fff' : '#1a1a1a'; return li; })));
  } else for (const t of tried) {
    const c = W.byId.get(t), d = G.gap(c, answer), s = el('div', {className: 'sample'}, el('i'), el('b', {}, G.label(c)), el('span', {}, G.text(d))); s.style.setProperty('--heat', heat(d)); body.push(s);
  }
  const scale = el('div', {className: 'scale', ariaHidden: 'true'}, ...[0, 1, 2, 3, 4, 5].map(i => { const x = el('i'); x.style.background = `var(--h${i})`; return x; }));
  body.push(el('h3', {}, 'Colours'), scale, el('div', {className: 'ends'}, el('span', {}, 'Far'), el('span', {}, 'Close')), el('p', {className: 'next'}, 'A new puzzle every day at midnight.'));
  open('How to play', ...body);
}
let clock;
/** A game's statistics. Tomorrow counts, after flying west; later days are from a clock set wrong. */
const statsOf = name => summary(Object.fromEntries(Object.entries(dailyLog()[name] ?? {}).filter(([day]) => day <= dayFrom(1))));
function stats() {
  const s = statsOf(id), live = s.last >= dayFrom(-1) ? s.streak : 0;
  const top = G.max || Math.max(8, ...Object.keys(s.dist).map(Number)), groups = G.bands ? G.bands : G.max ? [1, 2, 3, 4, 5, 6].map(n => [n, n, String(n)]) : [[1, 3, '1–3'], [4, 6, '4–6'], [7, 9, '7–9'], [10, 14, '10–14'], [15, Math.max(15, top), '15+']];
  const counts = groups.map(([a, b]) => Object.entries(s.dist).reduce((t, [n, v]) => t + (n >= a && n <= b ? v : 0), 0)), most = Math.max(1, ...counts);
  const own = round.over === 'won' && round.daily ? tally() : -1;
  const bars = el('div', {className: 'bars'}, ...groups.flatMap(([a, b, label], i) => { const bar = el('i', {className: own >= a && own <= b ? 'now' : ''}, String(counts[i])); bar.style.width = 100 * counts[i] / most + '%'; return [el('span', {}, label), bar]; }));
  const body = [el('p', {}, 'Daily puzzles only.'), el('div', {className: 'nums'}, ...[[s.played, 'Played'], G.scored ? [Math.max(0, ...Object.keys(s.dist).map(Number)), 'Best score'] : [s.played ? Math.round(100 * s.won / s.played) : 0, 'Solved %'], [live, 'Current streak'], [s.best, 'Best streak']].map(([n, t]) => el('div', {}, el('b', {}, num(n)), el('span', {}, t)))), el('h3', {}, G.scored ? 'Scores' : G.borders ? 'Misses' : 'Guesses'), bars];
  const late = stale(), left = el('b'), tick = () => { const n = new Date(), t = Math.max(0, new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n) / 1000 | 0; left.textContent = [t / 3600, t / 60 % 60, t % 60].map(x => String(x | 0).padStart(2, '0')).join(':'); if (!late && stale()) nextDay(); };   // yesterday's round, finished today, may show its result
  tick(); clearInterval(clock); clock = setInterval(() => panel.open ? tick() : clearInterval(clock), 1000);
  body.push(el('p', {className: 'next'}, 'Next puzzle in ', left));
  if (navigator.standalone === false) body.push(el('p', {className: 'next'}, 'Safari can clear these after a week without a visit. The Home Screen app keeps them.'));
  if (round.over && round.daily) body.push(acts(true));
  open(round.over && round.daily ? (round.over === 'won' ? outcome(tally(), true) : G.route || G.borders ? 'Not solved' : `It was ${G.label(round.answer)}`) : 'Statistics', ...body);
}
function settings() {
  const set = (key, label, options) => el('div', {className: 'set'}, el('span', {id: 's-' + key}, label), (() => {
    const g = el('div', {className: 'seg'}); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-labelledby', 's-' + key);
    for (const [v, t] of options) g.append(el('label', {}, el('input', {type: 'radio', name: key, value: v, checked: prefs[key] === v, onchange: () => { prefer(key, v); applyPrefs(); if (round) { paint(false); say(said); } view.dirty = true; } }), el('span', {}, t)));
    return g;
  })());
  open('Settings', set('theme', 'Theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]), set('units', 'Distance', [['km', 'Kilometres'], ['mi', 'Miles']]), set('contrast', 'High contrast', [['normal', 'Off'], ['high', 'On']]),
    el('label', {className: 'set'}, 'Your name', nameBox({onchange: e => setName(e.target.value)})),
    el('div', {className: 'set'}, 'Your progress', el('button', {className: 'pill plain', onclick: moveOut, ariaLabel: 'Copy your progress to another device'}, 'Copy')));
}
/* ---------- moving to another device ---------- */
/** What a finished daily round scored. */
function scoreOf(name, day, guesses) {
  if (!GAMES[name].tally) return guesses.length;
  const playing = [id, G, round];
  [id, G, round] = [name, GAMES[name], {guesses: GAMES[name].count ? guesses.slice(0, GAMES[name].count) : guesses.map(x => W.byId.get(x)).filter(Boolean), answer: GAMES[name].puzzle?.(day, true) ?? todays(name, day)}]; const n = tally();
  [id, G, round] = playing; return n;
}
/** Fills the log on every opening: once from the totals an older version kept, and always with a finished daily round it
 *  lacks, which an old version still open in another tab can leave behind. */
function startLog() {
  const first = !store.get('log'), log = dailyLog();
  for (const name of Object.keys(GAMES)) {
    const old = first && store.get('stats.' + name), slot = saved('day.' + name);
    if (old?.played) {
      const seen = {};
      for (const [key, r] of Object.entries(store.get('played', {}))) { const [game, day] = key.split('/'); if (game === name && isDay(day) && r?.over && Array.isArray(r.guesses)) seen[day] = r.over === 'won' ? scoreOf(name, day, r.guesses) : -1; }
      const days = rebuild(old, seen); if (Object.keys(days).length) log[name] = days;
    }
    if (slot?.over && isDay(slot.day)) (log[name] ??= {})[slot.day] ??= slot.over === 'won' ? slot.n ?? scoreOf(name, slot.day, slot.guesses) : -1;
  }
  store.set('log', log);
  // Capitals and Pinpoint ask other things than they did before 2027, so rounds saved then no longer fit. Their results are in the log.
  if (store.get('edition') !== 2) {
    for (const name of CHANGED) {
      for (const slot of ['day.', 'free.']) localStorage.removeItem(SAVED + slot + name);
      for (const shelf of ['going', 'played', 'boards']) store.set(shelf, Object.fromEntries(Object.entries(store.get(shelf, {})).filter(([k]) => !k.startsWith(name + '/'))));
    }
    store.set('edition', 2);
  }
}
/** What a real result can look like in each game, for links that anyone could have written. */
function rules() {
  return Object.fromEntries(Object.entries(GAMES).map(([name, g]) => {
    const most = g.count ?? (g.max || (g.route ? 10 : g.borders ? 18 : 195)), valid = x => g.raw ? g.raw(x) : W.byId.has(x);
    return [name, {low: g.scored || g.borders ? 0 : 1, worst: g.borders ? MISSES : undefined, high: g.borders ? MISSES - 1 : g.graded ? BEST : most, loses: !g.scored,
      fits: (guesses, n) => guesses.length > 0 && guesses.length <= most && (!g.scored || guesses.length === most) && guesses.every(valid) && (n < 0 || scoreOf(name, dayKey(), guesses) === n)}];
  }));
}
async function moveOut() {
  const today = {};
  for (const name of Object.keys(GAMES)) { const s = saved('day.' + name); if (s?.over) today[name] = {n: s.guesses.length, ...s}; }
  // Ready before the tap: Safari allows copying only as a direct answer to one.
  const url = new URL(location.pathname, location.origin); url.hash = 'move/' + await pack({id: mine, name: prefs.name ?? '', log: dailyLog(), today, atlas: atlas()});
  const copy = async () => { try { await navigator.clipboard.writeText(url.href); toast('Copied'); } catch { toast('Could not copy'); } };
  open('Copy your progress', el('ol', {className: 'how numbered'}, el('li', {}, 'Copy your progress here, or send it to yourself.'), el('li', {}, 'On the other device, open the link. In the Home Screen app, tap Paste a link at the bottom of the first page.')),
    el('p', {}, 'The two histories are joined. Nothing is lost on either side.'),
    el('div', {className: 'acts'}, el('button', {className: 'pill', onclick: copy}, 'Copy'), navigator.share ? el('button', {className: 'pill plain', onclick: () => navigator.share({url: url.href}).catch(() => {})}, 'Send') : ''));
}
/** Everything this app has saved. */
const ours = () => Object.entries(localStorage).filter(([k]) => k.startsWith(SAVED));
async function moveIn(code) {
  const theirs = await unpack(code, rules(), dayKey());
  if (!theirs) return open('That link is incomplete', el('p', {}, 'Copy your progress again on the other device, and make sure the whole link comes across.'));
  const {added} = combine(dailyLog(), theirs.log), theirMap = theirs.atlas ? clean(theirs.atlas, mappedIds, dayKey(), dayFrom(1)) : fromLog(theirs.log), ordered = a => JSON.stringify([a.c, a.m].map(x => Object.entries(x).sort())), more = ordered(join(atlas(), theirMap)) !== ordered(atlas());
  if (!added && !more) return open('Already up to date', el('p', {}, 'Every daily result in that link is on this device.'));
  const replaced = Object.keys(theirs.today).filter(name => { const s = saved('day.' + name); return s?.day === dayKey() && !s.over && s.guesses.length; }).map(name => `${GAMES[name].title} (${groupOf(name)})`);
  open('Is this your progress?', el('p', {}, `It is from ${theirs.name ? `${theirs.name} on ` : ''}another device, and has ${added ? `${num(added)} daily ${added === 1 ? 'result' : 'results'}` : 'progress on its map'} that ${added > 1 ? 'are' : 'is'} not here. Add it only if it is yours. Results already here stay as they are.`),
    replaced.length ? el('p', {}, `Finished there today, so your unfinished round here is replaced: ${replaced.join(', ')}.`) : '',
    el('div', {className: 'acts'}, el('button', {className: 'pill', onclick: () => {
      const before = ours();
      const here = dailyLog(), empty = !Object.keys(here).length;   // read again: another tab may have finished a round since
      store.set('log', combine(here, theirs.log).log); const both = join(atlas(), theirMap); award(both, goals(both), dayKey()); store.set('atlas', both);
      for (const [name, t] of Object.entries(theirs.today)) {
        const s = saved('day.' + name); if (s && (s.day > t.day || s.day === t.day && s.over)) continue;
        store.set('day.' + name, {...t, n: scoreOf(name, t.day, t.guesses)}); keep('played', {guesses: t.guesses, over: t.over}, `${name}/${t.day}`);
      }
      // A new device becomes the same player. One already in use keeps its own name in challenges, and knows the other as you.
      if (theirs.id && theirs.id !== mine) { if (empty) store.set('player', mine = theirs.id); else store.set('alsoMe', [...new Set([...store.get('alsoMe', []), theirs.id])].slice(-10)); }
      if (!prefs.name && theirs.name) setName(theirs.name);
      home(); const after = JSON.stringify(ours());
      open('Added', el('p', {}, 'Your statistics and your map now include them.'), el('div', {className: 'acts'}, el('button', {className: 'pill', onclick: () => panel.close()}, 'Done'), el('button', {className: 'pill plain', onclick: () => {
        if (JSON.stringify(ours()) !== after) return toast('Too late: you have played since');
        for (const [k] of ours()) localStorage.removeItem(k);
        for (const [k, v] of before) localStorage.setItem(k, v);
        location.reload();
      }}, 'Undo')));
    }}, 'Yes, add it'), el('button', {className: 'pill plain', onclick: () => panel.close()}, 'Cancel')));
}
/** For the Home Screen app: iOS opens links in Safari, so a challenge or your progress can be pasted in here. */
$('paste').onclick = () => {
  const box = el('input', {className: 'name-box', type: 'text', required: true, placeholder: 'Paste the link here', autocomplete: 'off'}), wrong = el('p', {className: 'soft'}); wrong.setAttribute('role', 'alert');
  open('Paste a link', el('form', {onsubmit: e => {
    e.preventDefault(); const hash = box.value.match(/#((?:[a-z-]+\/c|move)\/[\w-]+)/)?.[1];
    if (!hash) return wrong.textContent = 'That is not a link from Geo Games.'; panel.close(); if (location.hash === '#' + hash) go(); else location.hash = hash;
  }}, el('label', {className: 'stack'}, 'A challenge from a friend, or your progress from another device.', box), wrong, el('div', {className: 'acts'}, el('button', {className: 'pill'}, 'Open'))));
};
$('atlas').onclick = showAtlas; $('open-help').onclick = help; $('open-stats').onclick = stats; $('open-settings').onclick = settings;
dark.addEventListener('change', () => { applyPrefs(); view.dirty = true; redrawWorld(); });

/* ---------- sharing ---------- */
async function share() {
  const light = ['⬜', '🟨', '🟧', '🟥', '🟫', '⬛'], blue = ['1', '2', '3', '4', '5', '6'].map(n => n + '\ufe0f\u20e3');
  const marks = trail().map(m => G.scored || G.borders ? (m === 'x' || m > 4 ? (prefs.contrast === 'high' ? '🟦' : '🟩') : m > 2 ? '🟨' : G.graded ? '⬜' : prefs.contrast === 'high' ? '🟧' : '🟥') : m === 'x' ? '✅' : (prefs.contrast === 'high' ? blue : light)[m]);
  const url = new URL(location.pathname, location.origin); url.hash = round.daily ? id : `${id}/${round.seed}`;
  const text = `Geo Games: ${G.title}${round.daily ? ', ' + dayName(round.seed) : ''}\n${outcome(tally(), round.over === 'won')}\n${marks.slice(0, 24).join('')}${marks.length > 24 ? '…' : ''}\n${url}`;
  await send(text);
}
async function send(text) {
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({text}); else { await navigator.clipboard.writeText(text); toast('Copied'); } }
  catch (e) { if (e.name !== 'AbortError') toast('Could not share'); }
}

/* ---------- challenges ---------- */
const player = () => { let p = store.get('player'); if (!p) store.set('player', p = Math.random().toString(36).slice(2, 8)); return p; };
let mine = player();   // tells your results from your friends'; made up on this device
/** This player, here or on a device whose progress was added here. */
const isMe = p => p === mine || store.get('alsoMe', []).includes(p);
const rivals = () => round.board;
const full = () => rivals().length >= MAX_PLAYERS;
const called = p => p.id === mine ? 'You' : p.name || 'A friend';
/** Your row comes from the round on this device, never from a link. */
const me = () => ({id: mine, name: prefs.name ?? '', n: tally(), won: round.over === 'won', trail: trail().join('')});
const goal = () => { const best = rank(rivals(), G.scored)[0]; return best.won && G.borders ? `${called(best)} found them all with ${misses(best.n)}. Can you?` : best.won ? `${called(best)} solved it in ${best.n}. Can you beat that?` : `${called(best)} did not solve it. Can you?`; };
const nameBox = props => el('input', {className: 'name-box', type: 'text', name: 'player-name', maxLength: 16, autocomplete: 'given-name', value: prefs.name ?? '', ...props});
function setName(v) { prefer('name', v.trim()); }
function challenge() {
  if (prefs.name) return sendChallenge();
  const box = nameBox({required: true, enterKeyHint: 'send'});
  open('Your name', el('form', {onsubmit: e => { e.preventDefault(); if (!box.value.trim()) return; setName(box.value); panel.close(); sendChallenge(); }},
    el('label', {className: 'stack'}, 'Your friends see this beside your score.', box), el('div', {className: 'acts'}, el('button', {className: 'pill'}, 'Send'))));
}
function sendChallenge() {
  const reply = rivals().length, own = me(); if (panel.open) panel.close();
  const url = new URL(location.pathname, location.origin); url.hash = `${id}/c/${encode({seed: round.seed, players: [...rivals(), own]})}`;
  const did = G.scored ? `I got ${outcome(own.n)}.` : own.won ? G.borders ? `I found them all with ${misses(own.n)}.` : `I solved it in ${tries(own.n)}.` : 'I did not solve it.';
  return send(`Geo Games: ${G.title}\n${did} ${reply ? 'Here are the scores.' : 'Can you beat me?'}\n${url}`);
}
/** A challenge without the scores its game cannot give, or null if none are left. */
function possible(name, dare) {
  const {low, high, worst = high} = rules()[name], players = dare?.players.filter(p => p.won ? p.n >= low && p.n <= high : p.n <= worst);
  return players?.length ? {...dare, players} : null;
}
/** A friend's row of squares in words. */
function trailWords(trail) {
  const words = G.graded ? ['under 5 points', '5 or more', '20 or more', '40 or more', '60 or more', '80 or more'] : G.route ? ['off the route', '', 'one country longer'] : G.quiz || G.borders ? ['wrong'] : ['very far', 'far', 'fairly far', 'fairly close', 'close', 'very close'];
  const all = [...trail].map(t => t === 'x' ? G.graded ? '95 or more' : G.route ? 'on a shortest route' : 'right' : words[t] ?? 'wrong');
  return all.slice(0, 12).join(', ') + (all.length > 12 ? `, and ${all.length - 12} more` : '');
}
function results() {
  if (!rivals().length) return stats();
  const order = rank([...rivals(), me()], G.scored), own = order.find(p => p.id === mine), best = order.find(p => p.id !== mine);
  const title = own.place < best.place ? 'You win' : own.place === best.place ? own.won ? 'It is a tie' : 'Nobody solved it' : `${called(best)} wins`;
  open(title, el('p', {}, reveal()), el('ol', {className: 'scores'}, ...order.map(p => el('li', {className: p.id === mine ? 'me' : ''},
    el('b', {}, String(p.place)), el('span', {}, called(p), el('span', {className: 'trail', ariaHidden: 'true'}, ...[...p.trail].map(t => { const i = el('i', {}, t === 'x' ? '✓' : ''); i.style.background = t === 'x' ? 'var(--good)' : G.graded ? green(t * 17) : G.scored || G.borders ? 'var(--cover)' : `var(--h${t})`; return i; })), el('span', {className: 'quiet'}, trailWords(p.trail))),
    el('span', {}, made(p))))), full() ? el('p', {}, `This table is full, at ${MAX_PLAYERS} friends.`) : '', acts(true),
    el('p', {className: 'next'}, el('button', {className: 'link', onclick: () => { round.board = []; keep('boards', []); panel.close(); paint(false); toast('Scores removed'); }}, 'Remove these scores')));
}
/** What a challenge draws from, when it is not everything. */
function choiceName() {
  if (KNOWN[id]) { if (round.daily || isDay(round.seed)) return ''; const {kind} = famousOf(round.seed, id); return `the ${poolFor(id, round.seed).length} best known${KNOWN[id].only[kind] ?? ''}`; }
  return [rangeOf(round.seed) && rangeName(rangeOf(round.seed)), {c: 'capitals only', l: 'countries only'}[kindOf(round.seed)]].filter(Boolean).join(', ');
}
function invite() {
  const parts = rank(rivals(), G.scored).map(p => el('li', {}, `${called(p)}: ${G.scored ? outcome(p.n) : made(p)}`));
  store.set('seen.' + id, true);
  open(rivals().length === 1 ? `${called(rivals()[0])} challenged you` : 'You are challenged', el('p', {}, `Same puzzle, one round each. ${G.line}${choiceName() ? ` (${choiceName()})` : ''}.`), el('h3', {}, 'To beat'), el('ul', {className: 'how'}, ...parts),
    el('h3', {}, 'How it works'), el('ul', {className: 'how'}, ...G.how.map(t => el('li', {}, t))), el('div', {className: 'acts'}, el('button', {className: 'pill', onclick: () => panel.close()}, 'Play')));
}

/* ---------- pages ---------- */
function inGroup(g) { prefer('group', g); }
$('groups').replaceChildren(...Object.keys(GROUPS).map(g => el('button', {onclick: () => { inGroup(g); home(); }}, g)));
function home() {
  round = null; id = null; document.body.classList.add('at-home'); delete document.body.dataset.board; document.title = 'Geo Games'; $('title').textContent = 'Geo Games'; $('title').classList.remove('long');
  $('today').textContent = new Date().toLocaleDateString(undefined, {weekday: 'long', month: 'short', day: 'numeric'});
  const count = totals(atlas())[0]; $('atlas').hidden = !count; $('atlas').lastChild.textContent = `${num(count)} of ${mapped.length}`; $('atlas').setAttribute('aria-label', `Your map: ${count} of ${mapped.length} countries found`);
  $('hint').hidden = Object.keys(dailyLog()).length > 0;   // until the first daily result
  const today = name => { const s = saved('day.' + name); return s?.day === dayKey() ? s : null; };
  const group = Object.hasOwn(GROUPS, prefs.group) ? prefs.group : 'Map';
  for (const b of $('groups').children) b.setAttribute('aria-pressed', b.textContent === group);
  $('games').replaceChildren(...GROUPS[group].map(name => {
    const g = GAMES[name], now = today(name), tile = el('i', {className: 'tile'}, icon('g-' + name)); tile.style.setProperty('--tile', g.tile);
    const [label, done] = now?.over ? [g.scored ? g.short(now.n) : now.over === 'won' ? g.borders ? misses(now.n)[0].toUpperCase() + misses(now.n).slice(1) : `Solved in ${now.guesses.length}` : 'Finished', true] : [now?.guesses.length ? 'Continue' : 'Play', false];
    const {going, href} = unlimited(name);
    return el('li', {}, el('a', {className: 'day', href: '#' + name}, tile, el('div', {}, el('b', {}, g.title), el('span', {}, g.line)), el('span', {className: 'pill' + (done ? ' done' : '')}, label)),
      el('a', {className: 'more', href, onclick: e => { if (!going) { e.preventDefault(); chooseRange(name); } }, ariaLabel: `${going ? 'Continue unlimited' : 'Unlimited'} ${g.title}`}, going ? 'Continue unlimited' : 'Unlimited'));
  }));
}
/** Opens what the address asks for. Whatever goes wrong there, the home page still works. */
function go() {
  try { route(); }
  catch (e) {
    reportError(e); history.replaceState(null, '', location.pathname + location.search);
    $('home').hidden = false; $('game').hidden = true; home(); open('That did not open', el('p', {}, 'Something in that link or saved round is damaged. Everything else still works.'));
  }
}
function route() {
  const [name, part, code] = location.hash.slice(1).split('/'), game = Object.hasOwn(GAMES, name) ? GAMES[name] : null, dare = game && part === 'c' ? possible(name, decode(code ?? '')) : null;
  const seed = part === 'c' ? dare?.seed : part;
  if (panel.open) panel.close();
  $('home').hidden = !!game; $('game').hidden = !game;
  if (Object.hasOwn(RETIRED, name)) { history.replaceState(null, '', location.pathname + location.search); home(); const now = GAMES[RETIRED[name]]; return open('That game has gone', el('p', {}, `${now.title} has taken its place.`), el('div', {className: 'acts'}, el('button', {className: 'pill', onclick: () => { location.hash = RETIRED[name]; }}, `Play ${now.title}`))); }
  if (!game) { home(); if (name === 'move') { history.replaceState(null, '', location.pathname + location.search); moveIn(part ?? ''); } return; }
  const old = part === 'c' && dare?.version === 1 && CHANGED.includes(name); if (old) { $('home').hidden = false; $('game').hidden = true; home(); return open('That challenge is too old', el('p', {}, `${game.title} has changed since it was sent. Play a new round, and send that one.`), el('div', {className: 'acts'}, el('button', {className: 'pill', onclick: () => { location.hash = name; }}, `Play ${game.title}`))); }
  const cut = rangeOf(seed) && !enough(name, rangeOf(seed));   // no game makes such a link, and some could not even start it
  if (isDay(seed) && seed > dayKey()) {   // a friend whose day started sooner
    $('home').hidden = false; $('game').hidden = true; home();
    return open('Not open yet', el('p', {}, `This is the puzzle for ${dayName(seed)}. Open the link again on that day.`));
  }
  inGroup(groupOf(name));   // so Back leads to the games you were among
  document.body.classList.remove('at-home'); scrollTo(0, 0); document.title = `${game.title}, ${groupOf(name).toLowerCase()} | Geo Games`;
  begin(name, seed && seed !== dayKey() && !cut ? seed : undefined); settle();   // a challenge on today's puzzle is today's puzzle
  if (cut || part === 'c' && !dare) return open('That link is incomplete', el('p', {}, 'Ask your friend to send the challenge again. Until then, here is today’s puzzle.'), el('div', {className: 'acts'}, el('button', {className: 'pill', onclick: () => panel.close()}, 'Play today’s puzzle')));
  const left = !part && saved('day.' + name);
  if (left && left.day === dayFrom(-1) && !left.over && left.guesses.length) {   // begun before midnight, and it can still count
    store.set('seen.' + name, true);
    return open('Finish yesterday’s puzzle?', el('p', {}, `You had begun the one for ${dayName(left.day)}, and it still counts for that day. Your first move in today’s puzzle gives it up.`),
      el('div', {className: 'acts'}, el('button', {className: 'pill', onclick: () => { location.hash = `${name}/${left.day}`; }}, 'Finish it'), el('button', {className: 'pill plain', onclick: () => panel.close()}, 'Play today’s')));
  }
  if (dare) {
    round.board = merge(round.board, dare.players.filter(p => !isMe(p.id)));
    if (round.board.length) keep('boards', round.board);
    paint(false);
    if (round.over) return results();
    if (round.board.length) { if (!G.route && !G.scored && !G.borders) say(goal()); if (!round.guesses.length) return invite(); }
  }
  const seen = 'seen.' + name;
  if (!store.get(seen)) { store.set(seen, true); help(!round.over); }
}
addEventListener('hashchange', go);
for (const [i, m] of ['moving', 'close', 'map', 'movingClose'].entries()) setTimeout(() => W[m], 600 + i * 300);   // ready before the first game or drag needs them
// Left open past midnight: an unfinished daily round still counts for its own day; a finished one gives way to the new day.
const stale = () => round?.daily && round.over && round.seed !== dayKey();
// A page can stay open for days, so a new day also fetches the current version: every device must have the same puzzle.
const nextDay = () => { if (id) history.replaceState(null, '', '#' + id); location.reload(); };
const opened = dayKey();
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (!$('home').hidden) opened === dayKey() ? home() : nextDay(); else if (stale()) nextDay(); });
try { startLog(); startAtlas(); } catch (e) { reportError(e); }   // damaged data must not stop the games
go();
if (location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});   // plays offline; see sw.js
if (location.hostname === 'localhost') window.geo = {famous, wild, landed, pointRow, coloursOf, colourName, special, get round() { return round; }, view, W, GAMES, known, poolFor, get mine() { return mine; }, todays, stats: name => dailyLog()[name] ? statsOf(name) : null};
