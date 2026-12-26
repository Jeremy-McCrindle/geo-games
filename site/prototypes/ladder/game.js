import {load, pick, norm} from '../shared/kit.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const NS = 'http://www.w3.org/2000/svg';
const num = n => Math.round(n).toLocaleString('en');
const plural = (n, w) => `${n} ${n === 1 ? w : w.endsWith('y') ? w.slice(0, -1) + 'ies' : w + 's'}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Each heat: distances above `over` km get this word and this pair of flat colours [air, mercury].
export const HEATS = [
  {over: 12000, word: 'Deep freeze', air: '#dbe9ff', merc: '#0d1c6e', e: '🟦'},
  {over: 9000, word: 'Frozen', air: '#c3e0ff', merc: '#1438b8', e: '🟦'},
  {over: 6000, word: 'Cold', air: '#b4e8f8', merc: '#00518a', e: '🟦'},
  {over: 4000, word: 'Chilly', air: '#b2efdc', merc: '#005a55', e: '🟩'},
  {over: 2500, word: 'Mild', air: '#e2f08e', merc: '#35590a', e: '🟩'},
  {over: 1400, word: 'Warm', air: '#ffe066', merc: '#8a3d00', e: '🟨'},
  {over: 700, word: 'Hot', air: '#ffd23c', merc: '#9a2500', e: '🟧'},
  {over: 250, word: 'Roasting', air: '#ffd94f', merc: '#a61600', e: '🟧'},
  {over: 0, word: 'Scorching', air: '#ffe45c', merc: '#b00018', e: '🟥'},
  {over: -1, word: 'Touching', air: '#fff06a', merc: '#b5002e', e: '🟥'},
];
const START = {air: '#efe9dc', merc: '#1c1a17'};
const heat = d => HEATS.findIndex(h => d > h.over);
const heatWord = d => d ? HEATS[heat(d)].word : 'Next door';
const HINTS = [['Continent', 1], ['Outline', 2], ['First letter', 3]];
// Share of the tube between the cap and a guess. The power spreads close guesses; touching still leaves a gap.
const depth = d => .115 + .885 * Math.pow(d / 19500, .47);

const world = await load();
const answers = world.countries.filter(c => !c.tiny && c.pop > 3e6 && !['ISR', 'PSE'].includes(c.id));
let seed = new URLSearchParams(location.search).get('seed');
let S; // the round

/* ---------- type that is fitted, or stretched, to its box ---------- */
const pen = document.createElement('canvas').getContext('2d');
let face = '';
function ink(t) { // ink box of a text at 100px
  pen.font = `900 100px ${face}`;
  const m = pen.measureText(t);
  return {l: -m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent, w: m.width};
}
const fit = (t, width, max, min = 11) => Math.max(min, Math.min(max, width / ink(t).w * 100));
/** Fill a box with lines of text, each stretched to the full width. `from` 0 makes them grow out of the floor. */
function stretch(svg, lines, {x, y, w, h}, {squash = 6, grow = false} = {}) {
  const gap = Math.min(14, h * .045), lh = (h - gap * (lines.length - 1)) / lines.length;
  while (svg.children.length > lines.length) svg.lastChild.remove();
  lines.forEach((t, i) => {
    const el = svg.children[i] || svg.appendChild(document.createElementNS(NS, 'text'));
    const b = ink(t), sy = Math.max(.02, lh / (b.a + b.d)), sx = Math.min(w / (b.r - b.l), sy * squash);
    const at = k => `translate(${x - b.l * sx}px,${y + i * (lh + gap) + (1 - k) * lh + b.a * sy * k}px) scale(${sx},${sy * k})`;
    if (el.textContent !== t || grow) {
      el.textContent = t;
      if (grow) { el.style.transition = 'none'; el.style.transform = at(.04); el.getBoundingClientRect(); }
    }
    el.style.transition = ''; el.style.transform = at(1);
  });
}
function wrap(name, max = 3) { // split a name into lines of similar length
  const ws = name.toUpperCase().split(' ');
  let best = [ws.join(' ')], score = ws.join(' ').length;
  const go = (i, lines) => {
    if (i === ws.length) { const s = Math.max(...lines.map(l => l.length)) + lines.length * 1.5; if (s < score) { score = s; best = lines; } return; }
    if (lines.length < max) go(i + 1, [...lines, ws[i]]);
    if (lines.length) go(i + 1, [...lines.slice(0, -1), lines.at(-1) + ' ' + ws[i]]);
  };
  go(0, []);
  return best;
}
/** Draw the country as large as the svg allows. */
function portrait(svg, c, pad = 12) {
  const {width: w, height: h} = svg.getBoundingClientRect();
  if (w < 20 || h < 20) return;
  const g = c.shape.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const as = polys.map(p => d3.geoArea({type: 'Polygon', coordinates: p})), top = Math.max(...as);
  const keep = {type: 'MultiPolygon', coordinates: polys.filter((_, i) => as[i] > top * .03)}; // drop far-flung specks
  const p = d3.geoAzimuthalEqualArea().rotate([-c.center[0], -c.center[1]]).fitExtent([[pad, pad], [w - pad, h - pad]], keep);
  svg.querySelector('path').setAttribute('d', d3.geoPath(p)(keep));
}

/* ---------- layout: everything on the thermometer ---------- */
let W, H, wide, tight;
function measure() {
  const vv = window.visualViewport, vh = vv ? vv.height * vv.scale : innerHeight;
  document.body.style.setProperty('--vh', Math.round(vh) + 'px');
  tight = vh < 470; wide = innerWidth >= 700;
  $('#app').classList.toggle('tight', tight);
  document.body.style.setProperty('--cap', $('#cap').offsetHeight + 'px');
  W = $('#ladder').clientWidth; H = $('#ladder').clientHeight;
}
function paint(p) {
  document.body.style.setProperty('--air', p.air); document.body.style.setProperty('--merc', p.merc);
  document.documentElement.style.setProperty('--merc', p.merc);
  $('meta[name=theme-color]').content = p.merc;
}
function draw({fresh, flash, grow} = {}) {
  if (!S || S.over) return;
  const css = getComputedStyle($('#unit')), padL = parseFloat(css.left), padR = parseFloat(css.right);
  const inL = padL + 12, inR = padR + 12, foot = tight ? 6 : $('#foot').offsetHeight + (H - $('#foot').offsetTop - $('#foot').offsetHeight);
  const bestH = wide ? 74 : tight ? 38 : 50, travel = H - foot - bestH;
  const y = d => depth(d) * travel, best = S.best;
  const top = best ? y(best.d) : H - Math.max(wide ? 130 : tight ? 74 : 118, H * .16);
  $('#merc').style.setProperty('--y', top + 'px');
  $('#intro').hidden = !!best; $('#intro').style.top = top + (tight ? 12 : 16) + 'px';

  // The gap: how far is left, squeezed between the cap and the mercury.
  const pad = Math.min(14, top * .16), word = flash && flash.toUpperCase(), roomy = top > (wide ? 170 : 105) && best && !word;
  const lines = word ? [word] : !best ? ['FIND THE', 'HIDDEN', 'COUNTRY'] : best.d === 0 ? ['TOUCHING'] : [num(best.d) + (roomy ? '' : ' KM')];
  stretch($('#gap'), lines, {x: padL, y: pad, w: W - padL - padR, h: top - pad * 2 - (roomy ? (wide ? 28 : 20) : 0)}, {grow});
  const unit = $('#unit');
  unit.style.opacity = roomy ? 1 : 0;
  if (roomy) { unit.textContent = 'km to go, from border to border'; unit.style.transform = `translateY(${top - (wide ? 32 : 25)}px)`; }

  // Labels: the best guess rides on the surface, the rest hang on the two edges as near their true height as they fit.
  const rest = S.guesses.filter(g => g !== best).sort((a, b) => a.d - b.d);
  const floor = H - foot, start = top + bestH + 2, room = floor - start;
  let size = wide ? 58 : tight ? 23 : 30; const least = wide ? 24 : 18;
  while (size > least && (Math.ceil(rest.length / 2) + (wide ? 2 : 1)) * size > room) size--;
  const cap = Math.max(1, Math.floor(room / size));
  let shown = rest, extra = 0;
  if (rest.length > cap * 2) {
    const keep = new Set(rest.slice(0, cap * 2 - 1));
    if (S.latest !== best && !keep.has(S.latest)) { keep.delete([...keep].at(-1)); keep.add(S.latest); }
    shown = rest.filter(g => keep.has(g)); extra = rest.length - shown.length;
  }
  const side = [shown.filter(g => g.side === 0), shown.filter(g => g.side === 1)];
  const lim = [cap, extra ? cap - 1 : cap];
  for (const s of [0, 1]) while (side[s].length > lim[s] && side[1 - s].length < lim[1 - s]) { const g = side[s].pop(); g.side = 1 - s; side[1 - s].push(g); side[1 - s].sort((a, b) => a.d - b.d); }
  const pos = new Map();
  side.forEach((list, s) => {
    const ys = []; let prev = start - size / 2;
    for (const g of list) ys.push(prev = Math.max(y(g.d), prev + size));
    let next = floor - (s && extra ? size : 0) + size / 2;
    for (let i = ys.length - 1; i >= 0; i--) next = ys[i] = Math.min(ys[i], next - size);
    list.forEach((g, i) => pos.set(g, ys[i]));
  });
  const more = $('#more'); more.hidden = !extra; more.textContent = `+${extra} more, colder`;
  more.style.fontSize = size * .72 + 'px'; more.style.transform = `translateY(${floor - size * .86}px)`;

  let ticks = '', rule = '';
  for (let d = 0; d <= 19000; d += d < 1000 ? 250 : d < 5000 ? 500 : 1000) if (y(d) < top - 6) rule += `M0 ${y(d)}h7M${W} ${y(d)}h-7`;
  for (const g of S.guesses) {
    const isBest = g === best, el = g.el, name = g.c.name, ty = y(g.d), shownAt = isBest || pos.has(g);
    el.classList.toggle('best', isBest); el.classList.toggle('latest', g === S.latest && !isBest);
    el.style.visibility = shownAt ? '' : 'hidden';
    const heatW = isBest ? ink(heatWord(g.d).toUpperCase()).w / 100 * bestH * .46 + 14 : 0;
    const max = isBest ? W - inL - inR - heatW : W / 2 - inL - 8;
    const km = g.d ? num(g.d) : 'TOUCHING';
    const units = isBest ? ink(name.toUpperCase()).w : ink(name.toUpperCase()).w + ink(km).w * .82 + 50;
    const fs = Math.max(11, Math.min(isBest ? bestH * .84 : size * .84, max / units * 100));
    el.style.fontSize = fs + 'px'; el.style.height = (isBest ? bestH : size - 2) + 'px';
    const wid = isBest ? 0 : units * fs / 100, cy = isBest ? top + bestH / 2 + 1 : pos.get(g) ?? ty;
    const x = isBest || g.side === 0 ? inL : W - inR - wid, h = isBest ? bestH : size - 2;
    const to = `translate(${x}px,${cy - h / 2}px)`;
    if (g === fresh && !calm) {
      el.style.transition = 'none'; el.style.transform = `translate(${x}px,-60px)`; el.getBoundingClientRect(); el.style.transition = '';
      el.classList.add('fall'); setTimeout(() => el.classList.remove('fall'), 430);
    }
    el.style.transform = to;
    // A tick at the true height, bent towards the label when the label had to move.
    if (!isBest) { const e = g.side ? W : 0, k = g.side ? -1 : 1; ticks += `M${e} ${ty}h${k * 8}` + (shownAt ? `L${e + k * (inL - 5)} ${cy}` : ''); }
  }
  $('#marks').innerHTML = `<path class="rule" d="${rule}"/><path class="guess" d="${ticks}"/>`;
  const hw = $('#heat'); hw.hidden = !best;
  if (best) { hw.textContent = heatWord(best.d); hw.style.fontSize = bestH * .46 + 'px'; hw.style.transform = `translateY(${top + bestH * .29}px)`; }
}
function ghost() {
  const on = S.hints >= 2;
  $$('.ghost').forEach(s => { s.classList.toggle('on', on); if (on) portrait(s, S.answer, 20); });
}
function relayout() {
  measure();
  if (S?.over) return poster();
  hints(); draw(); ghost(); if (!$('#sheet').hidden) portrait($('#shape svg'), S.answer);
}

/* ---------- the round ---------- */
const input = $('#guess'), list = $('#list');
let last = '';
function say(t, {passing = false, short} = {}) {
  if (!passing) last = t;
  const el = $('#say'); if (short && fit(t.toUpperCase(), $('#cap').clientWidth - 26, 18, 1) < 14) last = t = short; el.textContent = t;
  el.style.fontSize = fit(t.toUpperCase(), $('#cap').clientWidth - 26, wide ? 28 : 18, 12) + 'px';
}
const tries = () => S.guesses.length + (S.solved ? 1 : 0) + S.cost;
function count(bump) {
  const n = tries(), el = $('#tries');
  el.querySelector('b').textContent = n; el.querySelector('small').textContent = n === 1 ? 'TRY' : 'TRIES';
  el.setAttribute('aria-label', plural(n, 'try'));
  if (bump && !calm) {
    const i = el.querySelector('i'); i.textContent = '+' + bump;
    i.animate([{opacity: 1, transform: 'translateY(60px) scale(2.2)'}, {opacity: 1, transform: 'translateY(40px) scale(2)', offset: .5}, {opacity: 0, transform: 'none'}], {duration: 900, easing: 'ease-in'});
  }
}
function begin() {
  const answer = seed === null ? pick(answers, 'ladder') : pick(answers, 'ladder', seed);
  S?.guesses.forEach(g => g.el.remove());
  clearTimeout(S?.timer);
  S = {answer, guesses: [], best: null, latest: null, hints: 0, cost: 0, log: [], over: false, solved: false};
  $('#end').hidden = true; $('#app').hidden = false; $('#app').inert = false;
  measure(); input.value = ''; suggest(); sheet(false); hints(); paint(START);
  $$('.giveup').forEach(b => { b.textContent = 'Give up'; delete b.dataset.sure; });
  say(seed === null ? 'Today’s hidden country' : 'A random hidden country'); count(); ghost(); draw({grow: true});
}
function guess(c) {
  input.value = ''; suggest();
  const old = S.guesses.find(g => g.c === c);
  if (old) {
    say(`${c.name} is already on there: ${old.d ? num(old.d) + ' km' : 'touching'}`, {passing: true});
    old.el.classList.remove('nudge'); old.el.getBoundingClientRect(); old.el.classList.add('nudge');
    return;
  }
  if (c === S.answer) return win();
  const d = world.borderKm(c, S.answer), prev = S.best, el = document.createElement('li'), w = HEATS[heat(d)].word;
  el.append(c.name); const km = document.createElement('span'); km.textContent = d ? num(d) : 'touching'; el.append(km);
  $('#labels').append(el);
  // Hang it on whichever edge is emptier around that height, and keep it there.
  const crowd = s => S.guesses.filter(g => g.side === s).reduce((n, g) => n + 1 + 9 * (Math.abs(depth(g.d) - depth(d)) < .09), 0);
  const g = {c, d, el, side: crowd(0) <= crowd(1) ? 0 : 1};
  S.guesses.push(g); S.latest = g; S.log.push(heat(d));
  if (!prev || d < prev.d) S.best = g;
  say(!prev ? `${c.name}: ${w}. Your first reading` : d < prev.d ? `${c.name}: ${w}. New best, ${num(prev.d - d)} km closer`
    : d === prev.d ? `${c.name}: ${w}. Level with ${prev.c.name}` : `${c.name}: ${w}. ${prev.c.name} is still closer`,
    {short: `${c.name}: ${w}. ${d < (prev?.d ?? Infinity) ? 'New best' : 'No closer'}`});
  paint(HEATS[heat(S.best.d)]); count();
  draw({fresh: g, flash: w, grow: true});
  clearTimeout(S.timer); const round = S;
  S.timer = setTimeout(() => S === round && draw({grow: true}), 1050);
  if (S.best === g && prev && !calm) $('#ladder').animate([{transform: 'none'}, {transform: 'translateY(-7px)'}, {transform: 'translateY(5px)'}, {transform: 'none'}], {duration: 260, delay: 330});
}

/* ---------- typing ---------- */
let options = [], sel = 0, picked = false;
function near(k) { // spellings the shared search misses, such as swapped letters
  const cost = (a, b) => {
    const D = Array.from({length: a.length + 1}, (_, i) => [i]);
    for (let j = 0; j <= b.length; j++) D[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) D[i][j] = Math.min(D[i][j], D[i - 2][j - 2] + 1);
    }
    return Math.min(...D.slice(k.length - 1).map(r => r[b.length])); // the best cut of the longer name
  };
  return world.countries.map(c => [Math.min(...c.keys.map(x => cost(x, k))), c]).filter(x => x[0] <= (k.length < 4 ? 0 : k.length < 6 ? 1 : 2))
    .sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
function suggest() {
  const k = norm(input.value), n = tight ? 5 : 6;
  options = k ? world.suggest(input.value, n) : [];
  if (k.length > 3 && options.length < 3) options = [...new Set([...options, ...near(k)])].slice(0, 3);
  sel = 0; picked = false; list.hidden = !options.length; if (options.length) sheet(false);
  list.replaceChildren(...options.map((c, i) => {
    const b = document.createElement('button'), g = S?.guesses.find(g => g.c === c);
    b.type = 'button'; b.tabIndex = -1; b.id = 'o' + i; b.setAttribute('role', 'option');
    b.append(c.name); if (g) { const s = document.createElement('small'); s.textContent = 'already guessed'; b.append(s); }
    b.onclick = () => { input.focus({preventScroll: true}); guess(c); };
    return b;
  }));
  mark();
}
function mark() {
  [...list.children].forEach((b, i) => b.setAttribute('aria-selected', i === sel));
  input.setAttribute('aria-expanded', !list.hidden);
  list.hidden ? input.removeAttribute('aria-activedescendant') : input.setAttribute('aria-activedescendant', 'o' + sel);
}
input.addEventListener('input', () => { if ($('#say').textContent !== last) say(last); suggest(); });
input.addEventListener('keydown', e => {
  if (e.key === 'Escape') { input.value = ''; suggest(); sheet(false); }
  if (!options.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault(); picked = true; sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length; mark();
});
$('#form').addEventListener('submit', e => {
  e.preventDefault();
  if (S.over || !norm(input.value)) return;
  // A near spelling is offered, never guessed for the player.
  const k = norm(input.value), c = picked ? options[sel] : world.find(input.value) || options.find(o => o.keys.some(x => (' ' + x).includes(' ' + k)));
  if (c) return guess(c);
  say(options.length ? `Did you mean ${options[0].name}? Tap it. No try used` : 'No country by that name. No try used', {passing: true});
  if (!calm) input.animate([{transform: 'translateX(-9px)'}, {transform: 'translateX(9px)'}, {transform: 'none'}], {duration: 220});
});
// Pressing anything on the play screen must not take focus from the field, or iOS closes the keyboard.
$('#app').addEventListener('mousedown', e => { if (e.target !== input && e.target.closest('button,#list,#sheet,#cap')) e.preventDefault(); });
document.addEventListener('keydown', e => {
  if (!S.over && e.target === document.body && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) input.focus();
});

/* ---------- hints ---------- */
function hints() {
  const c = S.answer, seen = [c.cont, 'Outline', `Starts with ${c.name[0]}`];
  $$('#sheet .row').forEach((b, i) => {
    const done = i < S.hints, [name, cost] = HINTS[i];
    b.replaceChildren(done ? seen[i] : name);
    if (!done) { const e = document.createElement('em'); e.textContent = '+' + plural(cost, 'try'); b.append(e); }
    b.disabled = i !== S.hints; b.classList.toggle('later', i > S.hints);
    b.hidden = i === 1 && done;
  });
  $('#shape').hidden = S.hints < 2; $('#sheet').classList.toggle('drawn', S.hints > 1);
  const next = HINTS[S.hints]; $('#hint small').textContent = next ? '+' + plural(next[1], 'try') : 'all used';
  const ph = S.hints > 2 ? `${c.cont}, ${c.name[0]}…` : S.hints ? `In ${c.cont}` : 'Type a country';
  input.placeholder = ph.toUpperCase();
  input.style.setProperty('--ph', fit(ph.toUpperCase(), input.clientWidth - (wide ? 44 : 28), wide ? 40 : 26, 12) + 'px');
}
function sheet(on) {
  $('#sheet').hidden = !on; $('#hint').setAttribute('aria-expanded', on); $('#hint b').textContent = on ? 'CLOSE' : 'HINT';
  if (on) { input.value = ''; suggest(); if (S.hints > 1) portrait($('#shape svg'), S.answer); }
}
$('#hint').onclick = () => sheet($('#sheet').hidden);
$$('#sheet .row').forEach((b, i) => b.onclick = () => {
  if (i !== S.hints) return;
  const cost = HINTS[i][1];
  S.hints++; S.cost += cost; S.log.push('h' + cost); hints(); count(cost); ghost();
  if (S.hints > 1) portrait($('#shape svg'), S.answer);
  say([`It is in ${S.answer.cont}`, 'This is its outline', `It starts with ${S.answer.name[0]}`][i] + `. ${plural(cost, 'try')} added`);
});
$$('.giveup').forEach(b => b.onclick = () => {
  if (b.dataset.sure) return lose();
  b.dataset.sure = 1; b.textContent = 'Show answer?';
  setTimeout(() => { delete b.dataset.sure; b.textContent = 'Give up'; }, 3500);
});

/* ---------- the end ---------- */
function finish(solved) { S.over = true; S.solved = solved; clearTimeout(S.timer); sheet(false); input.blur(); $('#app').inert = true; }
async function win() {
  const round = S; S.log.push('win'); finish(true); count();
  const hot = HEATS.at(-1); paint(hot);
  if (!calm) {
    // The mercury hits the cap, the cap rattles, then it goes.
    $('#labels').animate([{opacity: 1}, {opacity: 0}], {duration: 200, fill: 'forwards'}); $('#heat').hidden = $('#more').hidden = $('#intro').hidden = true;
    $('#marks').innerHTML = ''; $('#gap').replaceChildren(); $('#unit').style.opacity = 0;
    say(`${S.answer.name}!`);
    $('#merc').style.setProperty('--y', '0px');
    await sleep(240);
    $('#app').animate(Array.from({length: 14}, (_, i) => ({transform: `translate(${(i % 2 ? 1 : -1) * i * .55}px,${(i % 3 - 1) * i * .5}px)`})), {duration: 460});
    await sleep(440);
    if (S !== round) return;
    const cap = $('#cap'), fly = cap.cloneNode(true); // a copy flies, on top of the poster
    fly.id = 'flying'; fly.removeAttribute('id'); fly.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
    fly.innerHTML = ''; fly.style.cssText = `position:fixed;z-index:8;left:0;right:0;top:0;height:${cap.offsetHeight}px;background:${hot.air}`;
    document.body.append(fly); burst(cap.offsetHeight);
    fly.animate([{transform: 'none'}, {transform: 'translate(12%,-70vh) rotate(38deg)', offset: .55}, {transform: 'translate(30%,-130vh) rotate(75deg)'}], {duration: 900, easing: 'cubic-bezier(.1,.7,.6,1)'}).finished.then(() => fly.remove());
  }
  poster(true);
}
async function lose() {
  const round = S; finish(false); paint(HEATS[0]);
  if (!calm) { $('#merc').style.setProperty('--y', '0px'); $('#labels').animate([{opacity: 1}, {opacity: 0}], {duration: 300, fill: 'forwards'}); await sleep(450); }
  if (S === round) poster(true);
}
function poster(enter) {
  const c = S.answer, n = tries(), end = $('#end');
  measure(); $('#app').hidden = true; end.hidden = false;
  $('#labels').getAnimations().forEach(a => a.cancel());
  const made = plural(S.guesses.length + (S.solved ? 1 : 0), 'guess').replace('guesss', 'guesses');
  $('#verdict').innerHTML = `${S.solved ? `Solved in ${plural(n, 'try')}` : 'The answer was'}<small></small>`;
  $('#verdict small').textContent = S.solved ? (S.cost ? `${made}, and ${S.cost} for hints` : 'No hints')
    : S.best ? `${made}. Closest was ${S.best.c.name}, ${S.best.d ? num(S.best.d) + ' km away' : 'touching it'}` : 'You made no guesses';
  $('#answer').setAttribute('aria-label', c.name);
  $('#facts').textContent = `${c.cont}. Capital: ${c.cap[0]}`;
  const climb = $('#climb');
  climb.hidden = !S.log.length;
  climb.setAttribute('aria-label', 'Your climb, guess by guess: ' + S.log.map(l => l === 'win' ? 'solved' : typeof l === 'string' ? 'hint' : HEATS[l].word).join(', '));
  climb.replaceChildren(...S.log.map(l => {
    const i = document.createElement('i'), hint = typeof l === 'string' && l !== 'win';
    i.className = hint ? 'h' : ''; i.style.height = (l === 'win' ? 100 : hint ? 22 : 8 + l * 8.4) + '%';
    return i;
  }));
  const box = $('#answer').getBoundingClientRect();
  stretch($('#answer svg'), wrap(c.name), {x: 0, y: 0, w: box.width, h: box.height}, {squash: 2.2});
  portrait($('#portrait svg'), c, 4);
  if (!enter) return;
  end.focus({preventScroll: true});
  if (calm) return;
  $('#portrait').animate([{transform: 'translateY(60vh) scale(.3)'}, {transform: 'translateY(-5%) scale(1.07)', offset: .65}, {transform: 'none'}], {duration: 750, easing: 'cubic-bezier(.2,.8,.4,1)', fill: 'backwards'});
  $('#answer').animate([{transform: 'scaleY(0)'}, {transform: 'scaleY(1.12)', offset: .6}, {transform: 'none'}], {duration: 520, delay: 120, easing: 'ease-out', fill: 'backwards'});
  [...climb.children].forEach((i, k) => i.animate([{transform: 'scaleY(0)'}, {transform: 'none'}], {duration: 220, delay: 600 + k * Math.min(70, 900 / S.log.length), fill: 'backwards', easing: 'ease-out'}));
}
function burst(lid) {
  const cv = $('#burst'), dpr = Math.min(2, devicePixelRatio), w = innerWidth, h = innerHeight, g = cv.getContext('2d');
  cv.hidden = false; cv.width = w * dpr; cv.height = h * dpr;
  const u = Math.min(w, 900) / 393, inks = ['#fff06a', '#ffffff', '#ff9a1f', '#fff06a', '#ff5a36'];
  // Drops start all the way down the tube and rush out of the open top, then rain back.
  const bits = Array.from({length: 150}, (_, i) => {
    const x = w * (.5 + (Math.random() - .5) * .9), y = lid + Math.random() ** 1.5 * h;
    return {x, y, vx: (x - w / 2) * (.3 + Math.random() * 1.5), vy: -(h * (1.1 + Math.random() * 1.5)), r: (6 + 30 * Math.random() ** 2.2) * u, c: inks[i % 5]};
  });
  const t0 = performance.now(); let last = t0;
  requestAnimationFrame(function tick(t) {
    const dt = Math.min(.04, Math.max(0, t - last) / 1000); last = t;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    for (const b of bits) {
      b.vy += h * 2.6 * dt; b.x += b.vx * dt; b.y += b.vy * dt; g.fillStyle = b.c;
      const v = Math.hypot(b.vx, b.vy), long = 1 + Math.min(2.2, v / h * 1.1); // fast drops stretch
      g.beginPath(); g.ellipse(b.x, b.y, b.r * long, b.r / Math.sqrt(long), Math.atan2(b.vy, b.vx), 0, 7); g.fill();
    }
    if (t - t0 < 2400) requestAnimationFrame(tick); else cv.hidden = true;
  });
}
function shareText() {
  const day = new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
  const marks = S.log.map(l => l === 'win' ? '🌋' : typeof l === 'string' ? '💡' : HEATS[l].e);
  const rows = []; while (marks.length) rows.push(marks.splice(0, 10).join(''));
  const url = location.origin + location.pathname + (seed === null ? '' : '?seed=' + encodeURIComponent(seed));
  return `Hidden country, ${seed === null ? day : 'extra round'}\n${S.solved ? `Boiled over in ${plural(tries(), 'try')}` : 'Never reached the boil'}\n${rows.join('\n')}\n${url}`;
}
$('#share').onclick = async () => {
  const b = $('#share'), text = shareText();
  const done = t => { b.textContent = t; setTimeout(() => b.textContent = 'Share', 1800); };
  if (navigator.share) try { return await navigator.share({text}); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); done('Copied'); } catch { done('Can’t copy'); }
};
$('#again').onclick = () => {
  seed = Math.random().toString(36).slice(2, 8);
  history.replaceState(null, '', '?seed=' + seed);
  begin(); input.focus({preventScroll: true});
};

try { await document.fonts.load('900 20px Poster'); } catch { /* fall back to the next family */ }
face = getComputedStyle($('#say')).fontFamily;
begin();
addEventListener('resize', relayout);
visualViewport?.addEventListener('resize', () => { scrollTo(0, 0); relayout(); });
if (matchMedia('(hover:hover)').matches) input.focus();
