// Line diagrams: the strip of stops while playing, and the player's line beside a shortest one at the end.
const INK = '#111317', LINE = '#e5007d';
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const wrap = s => {
  if (s.length < 14 || !s.includes(' ')) return [s];
  const w = s.split(' ');
  let best = [s], m = s.length;
  for (let i = 1; i < w.length; i++) { const l = [w.slice(0, i).join(' '), w.slice(i).join(' ')], n = Math.max(...l.map(x => x.length)); if (n < m) { m = n; best = l; } }
  return best;
};

/** Stops so far, left to right with slanted names. */
export function strip(names, height, wide) {
  const gap = wide ? 84 : 56, y = height - 19, x0 = 26, font = wide ? 16 : 13, w = x0 + gap * (names.length - 1) + (wide ? 96 : 74);
  const stops = names.map((n, i) => {
    const x = x0 + i * gap, last = i === names.length - 1, r = last ? 9 : 6.5, l = wrap(n);
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="${last ? 5 : 4}"/>` +
      `<text transform="translate(${x + 3 - (l.length - 1) * 4} ${y - 15}) rotate(-38)" font-size="${font}" font-weight="${last ? 700 : 600}">` +
      l.map((t, k) => `<tspan x="${(l.length - 1 - k) * 9}" y="${(k - l.length + 1) * font * 1.02}">${esc(t)}</tspan>`).join('') + '</text>';
  });
  return `<svg width="${w}" height="${height}" role="img" aria-label="Stops so far: ${esc(names.join(', '))}">` +
    `<path d="M${x0} ${y}H${x0 + gap * (names.length - 1)}" stroke="${LINE}" stroke-width="11" stroke-linecap="round"/>` +
    `<path d="M${x0 + gap * (names.length - 1) + 12} ${y}H${w}" stroke="#d4d8de" stroke-width="6" stroke-dasharray="6 6"/>${stops.join('')}</svg>`;
}

/** Stops so far, top to bottom. */
export function column(names, width) {
  const gap = 42, x = 35, h = 30 + gap * (names.length - 1) + 24, yy = i => 28 + i * gap;
  return `<svg width="${width}" height="${h}" role="img" aria-label="Stops so far: ${esc(names.join(', '))}">` +
    `<path d="M${x} ${yy(names.length - 1)}V${h}" stroke="#d4d8de" stroke-width="6" stroke-dasharray="6 6"/>` +
    `<path d="M${x} ${yy(0)}V${yy(names.length - 1)}" stroke="${LINE}" stroke-width="12" stroke-linecap="round"/>` +
    names.map((n, i) => { const last = i === names.length - 1;
      return `<circle cx="${x}" cy="${yy(i)}" r="${last ? 10 : 7}" fill="#fff" stroke="${INK}" stroke-width="${last ? 5.5 : 4}"/>` +
        `<text x="62" y="${yy(i) + 6}" font-size="17" font-weight="${last ? 700 : 500}">${esc(n)}</text>`; }).join('') + '</svg>';
}

/** Longest run of stops, in order, that both lines share: pairs of indexes. */
function common(a, b) {
  const t = Array.from({length: a.length + 1}, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) a[i] === b[j] ? out.push([i++, j++]) : t[i + 1][j] >= t[i][j + 1] ? i++ : j++;
  return out;
}

/** Geometry of the two lines, used for the page and for the picture to share. */
export function compare(mine, best, {width, gap, off, bow, top}) {
  const pairs = common(mine, best), rows = [];
  let r = 0;
  pairs.forEach(([i, j], n) => {
    rows.push({r, both: mine[i]});
    const [i2, j2] = pairs[n + 1] || [mine.length, best.length], a = i2 - i - 1, b = j2 - j - 1;
    for (let k = 1; k <= a; k++) rows.push({r: r + k, mine: mine[i + k]});
    for (let k = 1; k <= b; k++) rows.push({r: r + k, best: best[j + k], out: a > 0});
    r += Math.max(a, b) + 1;
  });
  const split = rows.some(x => x.best), x = split ? Math.round(width * .47) : 30, y = n => top + n * gap;
  const stops = rows.map(s => ({...s, y: y(s.r), x: s.best ? x + off + (s.out ? bow : 0) : x}));
  const onMine = stops.filter(s => s.both || s.mine), onBest = stops.filter(s => s.both || s.best);
  let d = '';
  onBest.forEach((s, i) => {
    const sx = s.both ? x + off : s.x;
    if (!i) { d = `M${sx} ${s.y}`; return; }
    const p = onBest[i - 1], px = p.both ? x + off : p.x, m = Math.abs(sx - px);
    d += sx > px ? `V${p.y + 6}L${sx} ${p.y + 6 + m}V${s.y}` : sx < px ? `V${s.y - 6 - m}L${sx} ${s.y - 6}V${s.y}` : `V${s.y}`;
  });
  return {stops, split, x, off, best: d, mine: `M${x} ${onMine[0].y}V${onMine.at(-1).y}`, height: y(r - 1) + top, end: onMine.at(-1)};
}

export function compareSvg(mine, best, name, width, height, arrived) {
  const big = width > 600, spec = {width, gap: 1, off: 13, bow: 22, top: 22}, rows = compare(mine, best, spec).height - 44;
  // Fit without scrolling where the rows allow it.
  const g = compare(mine, best, {...spec, gap: Math.max(31, Math.min(big ? 56 : 42, Math.floor((height - 45) / rows)))}), f = big ? 20 : 16;
  const room = g.x - 26;
  const label = (s, x, end) => {
    const n = name(s.both || s.mine || s.best), size = end ? Math.min(f, room / (n.length * .52)) : Math.min(f, (width - x - 8) / (n.length * .52));
    return `<text x="${x}" y="${s.y + size * .35}" font-size="${size.toFixed(1)}" font-weight="${s.both ? 700 : 500}"${end ? ' text-anchor="end"' : ''}>${esc(n)}</text>`;
  };
  return `<svg width="${width}" height="${g.height}" role="img" aria-label="Your line: ${esc(mine.map(name).join(', '))}. A shortest line: ${esc(best.map(name).join(', '))}.">` +
    `<g fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="${g.best}" stroke="${INK}" stroke-width="5"/><path d="${g.mine}" stroke="${LINE}" stroke-width="11"/></g>` +
    (arrived || mine.length < 2 ? '' : `<path d="M${g.x - 13} ${g.end.y + (g.end.both ? 17 : 13)}h26" stroke="${LINE}" stroke-width="7"/>`) +
    g.stops.map((s, i) => {
      const last = s.both && s.both === best.at(-1);
      const mark = s.both ? `<rect x="${g.x - 9}" y="${s.y - 9}" width="${g.off + 18}" height="18" rx="9" fill="${last ? '#ffd21e' : '#fff'}" stroke="${INK}" stroke-width="4"/>`
        : `<circle cx="${s.x}" cy="${s.y}" r="6.5" fill="#fff" stroke="${INK}" stroke-width="4"/>`;
      return mark + (g.split && !s.best ? label(s, g.x - 19, true) : label(s, s.best ? s.x + 17 : g.x + g.off + (s.both ? 20 : 12), false));
    }).join('') + '</svg>';
}

/** The souvenir: both lines without the names of the stops, so it gives nothing away. */
export async function poster({mine, best, from, to, head, sub, arrived}) {
  const W = 1080, H = 1080, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), font = (w, s) => { x.font = `${w} ${s}px "Avenir Next","Avenir","Helvetica Neue",Arial,sans-serif`; };
  const text = (t, px, py, w, s, max) => { do font(w, s); while (x.measureText(t).width > max && --s > 20); x.fillText(t, px, py); };
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.fillStyle = INK; x.fillRect(0, 0, W, 330);
  x.fillStyle = '#a9b0bb'; text('From', 72, 128, 500, 40, 200); text('To', 72, 242, 500, 40, 200);
  x.fillStyle = '#fff'; text(from, 210, 132, 700, 84, 800);
  x.fillStyle = '#ffd21e'; text(to, 210, 246, 700, 84, 800);
  x.fillStyle = INK; text(head, 72, 930, 700, 60, 936);
  x.fillStyle = '#3b414a'; text(sub, 72, 996, 500, 38, 936);
  // The diagram lies on its side: a quarter turn makes the rows run left to right.
  const g = compare(mine, best, {width: 0, gap: 100, off: 30, bow: 70, top: 0});
  const s = Math.min(1.7, 850 / Math.max(1, g.height)), len = g.height * s;
  x.save(); x.translate((W - len) / 2, 590); x.scale(s, s); x.transform(0, 1, 1, 0, 0, -g.x);
  x.lineJoin = x.lineCap = 'round';
  x.strokeStyle = INK; x.lineWidth = 11; x.stroke(new Path2D(g.best));
  x.strokeStyle = LINE; x.lineWidth = 26; x.stroke(new Path2D(g.mine));
  if (!arrived && mine.length > 1) { x.lineWidth = 14; x.stroke(new Path2D(`M${g.x - 32} ${g.end.y + 36}h64`)); }
  x.strokeStyle = INK; x.lineWidth = 9;
  for (const p of g.stops) {
    x.fillStyle = p.both === best.at(-1) ? '#ffd21e' : '#fff'; x.beginPath();
    p.both ? x.roundRect(g.x - 21, p.y - 21, g.off + 42, 42, 21) : x.arc(p.x, p.y, 16, 0, 7);
    x.fill(); x.stroke();
  }
  x.restore();
  return new Promise(ok => c.toBlob(b => ok(b && new File([b], 'line.png', {type: 'image/png'})), 'image/png'));
}
