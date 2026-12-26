// The rules, with no drawing in them, so a script can test them.
const R = Math.PI / 180;
/** Unit vector of a [lon, lat]. */
export const vec = ([x, y]) => [Math.cos(y * R) * Math.cos(x * R), Math.cos(y * R) * Math.sin(x * R), Math.sin(y * R)];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export class Round {
  constructor(capitals, answer) {
    this.caps = capitals.map(c => ({...c, v: vec(c.at), lit: true}));
    this.answer = this.caps.find(c => c.id === answer);
    this.probes = [];   // {at, v, word, before, after}
    this.cuts = [];     // Vectors n: a point p is under fog when p . n > 0
    this.turns = [];    // 'first' | 'warmer' | 'colder' | 'wrong' | 'found'
    this.counts = [capitals.length];
    this.over = null;   // 'found' | 'gaveup'
  }
  get lit() { return this.caps.filter(c => c.lit); }
  get last() { return this.probes.at(-1); }
  /** The dividing plane between the last point and this one, or null when they are the same place. */
  cut(at) {
    if (!this.last) return null;
    const n = sub(vec(at), this.last.v);
    return Math.hypot(...n) < 1e-4 ? null : n;   // under a kilometre apart
  }
  send(at) {
    const v = vec(at), probe = {at, v, word: 'first', before: this.lit.length};
    if (this.last) {
      const n = this.cut(at);
      if (!n) return null;
      // The answer and every other capital go through the same product, and negating a float is exact,
      // so the side the answer is on can never be the side that fogs.
      const warmer = dot(this.answer.v, n) >= 0;
      probe.word = warmer ? 'warmer' : 'colder';
      probe.fog = warmer ? n.map(x => -x) : n;
      this.cuts.push(probe.fog);
      for (const c of this.caps) if (c.lit && dot(c.v, probe.fog) > 0) c.lit = false;
    }
    this.probes.push(probe);
    this.turns.push(probe.word);
    probe.after = this.lit.length;
    this.counts.push(probe.after);
    return probe;
  }
  guess(cap) {
    if (!cap.lit || this.over) return null;
    if (cap === this.answer) { this.turns.push('found'); this.over = 'found'; return true; }
    cap.lit = false;
    this.turns.push('wrong');
    this.counts.push(this.lit.length);
    return false;
  }
  giveUp() { this.over = 'gaveup'; }
}
