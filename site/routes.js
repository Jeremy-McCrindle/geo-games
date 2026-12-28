// Which countries join two others by land. Works on the countries of world.json, whose `nb` lists land neighbours.
// Players may pass through these, but no puzzle needs them: docs/data.md keeps them out of every answer.
const NEVER_NEEDED = ['ISR', 'PSE'];
// Borders that only a detached part has. They count, but a route shown to the player prefers another when it can.
const DETACHED = ['TUR-AZE', 'AZE-TUR', 'POL-RUS', 'RUS-POL', 'LTU-RUS', 'RUS-LTU'];

export function network(countries) {
  const byId = new Map(countries.map(c => [c.id, c])), seen = new Map();
  /** From one country: steps to every other it can reach by land, and how many shortest ways there are. */
  function spread(id, avoid = []) {
    const key = id + avoid;
    if (seen.has(key)) return seen.get(key);
    const steps = {[id]: 0}, ways = {[id]: 1}, queue = [id];
    for (const x of queue) for (const y of byId.get(x).nb) {
      if (avoid.includes(y)) continue;
      if (!(y in steps)) { steps[y] = steps[x] + 1; ways[y] = 0; queue.push(y); }
      if (steps[y] === steps[x] + 1) ways[y] += ways[x];
    }
    seen.set(key, {steps, ways});
    return seen.get(key);
  }
  return {
    /** Puzzles: well-known ends, three to six countries between them, and a real choice of shortest route. */
    puzzles(list) {
      const ends = list.filter(c => c.nb.length).sort((a, b) => (a.id < b.id ? -1 : 1)), all = [];
      ends.forEach((from, i) => {
        const {steps} = spread(from.id), {steps: free, ways} = spread(from.id, NEVER_NEEDED);
        for (const to of ends.slice(i + 1)) {
          const between = steps[to.id] - 1;
          if (between >= 3 && between <= 6 && free[to.id] === steps[to.id] && ways[to.id] > 1 && ways[to.id] < 40) all.push({id: `${from.id}-${to.id}`, name: `${from.name} to ${to.name}`, from, to, between});
        }
      });
      return all;
    },
    /** How many countries longer the best route gets by passing through c. Infinity when c cannot be reached. */
    extra(c, {from, to}) {
      const a = spread(from.id).steps, b = spread(to.id).steps;
      return c.id in a ? a[c.id] + b[c.id] - a[to.id] : Infinity;
    },
    /** Do these countries, in any order, link the two ends? */
    joined(guesses, {from, to}) {
      const open = new Set([...guesses.map(c => c.id), to.id]), queue = [from.id];
      for (const x of queue) for (const y of byId.get(x).nb) if (open.delete(y)) queue.push(y);
      return !open.has(to.id);
    },
    /** Of these countries, those on the way: the ones a shortest route through them alone would cross. */
    used(guesses, {from, to}) {
      const allowed = new Set([...guesses.map(c => c.id), from.id, to.id]);
      const steps = start => { const out = {[start]: 0}, queue = [start]; for (const x of queue) for (const y of byId.get(x).nb) if (allowed.has(y) && !(y in out)) { out[y] = out[x] + 1; queue.push(y); } return out; };
      const a = steps(from.id), b = steps(to.id);
      return guesses.filter(c => a[c.id] + b[c.id] === a[to.id]);
    },
    /** One shortest route, without its ends. */
    shortest({from, to}) {
      const {steps} = spread(to.id, NEVER_NEEDED), route = [];
      for (let at = from.id; steps[at] > 1;) {
        const next = byId.get(at).nb.filter(y => steps[y] === steps[at] - 1);
        at = next.find(y => !DETACHED.includes(`${at}-${y}`)) ?? next[0]; route.push(byId.get(at));
      }
      return route;
    },
  };
}
