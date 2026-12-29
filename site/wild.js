// The rivers and mountain ranges of nature.js, unpacked into shapes that can be drawn and measured.
import {NATURE} from './nature.js';
import {km} from './kit.js';

const unpack = flat => { const out = []; let x = 0, y = 0; for (let i = 0; i < flat.length; i += 2) out.push([(x += flat[i]) / 100, (y += flat[i + 1]) / 100]); return out; };
/** What a feature is called at the start of a line: without "the", and with a capital. */
const short = name => { const t = name.replace(/^the /, ''); return t[0].toUpperCase() + t.slice(1); };

export const nature = NATURE.map(f => {
  let lines, shape, middle, zoom;
  return {
    ...f, short: short(f.name),
    get lines() { return lines ??= f.line.map(unpack); },
    get shape() { return shape ??= f.kind === 'r' ? {type: 'MultiLineString', coordinates: this.lines} : {type: 'MultiPolygon', coordinates: this.lines.map(l => [l])}; },
    /** The point of the feature nearest to its centre, which for a bent river may lie far from it. */
    get middle() { if (!middle) { const c = d3.geoCentroid(this.shape); middle = f.kind === 'm' && d3.geoContains(this.shape, c) ? c : this.lines.flat().reduce((a, b) => km(b, c) < km(a, c) ? b : a); } return middle; },
    /** How far to zoom in so that all of it can be seen, with some room round it. */
    get zoom() { return zoom ??= Math.max(1, Math.min(7, 1 / Math.sin(Math.min(Math.PI / 2, .08 + Math.max(...this.lines.flat().map(p => d3.geoDistance(p, this.middle))))))); },
    /** From a pin to the nearest part of it: 0 anywhere in a range. */
    reach(pin) {
      if (f.kind === 'm' && d3.geoContains(this.shape, pin)) return {km: 0, at: pin};
      let best = {km: Infinity, at: pin};
      for (const l of this.lines) for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], n = Math.ceil(km(a, b) / 15) || 1, t = d3.geoInterpolate(a, b); for (let j = 0; j <= n; j++) { const at = t(j / n), d = km(pin, at); if (d < best.km) best = {km: d, at}; } }
      return best.km < 15 ? {km: 0, at: best.at} : best;   // the line is that rough
    },
  };
});
