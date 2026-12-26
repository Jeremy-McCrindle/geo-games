// Which countries join two others by land. Works on the countries of world.json, whose `nb` lists land neighbours.
export function network(countries) {
  const byId = new Map(countries.map(c => [c.id, c])), seen = new Map();
  /** From one country: steps to every other it can reach by land, and how many shortest ways there are. */
  function spread(id) {
    if (seen.has(id)) return seen.get(id);
    const steps = {[id]: 0}, ways = {[id]: 1}, queue = [id];
    for (const x of queue) for (const y of byId.get(x).nb) {
      if (!(y in steps)) { steps[y] = steps[x] + 1; ways[y] = 0; queue.push(y); }
      if (steps[y] === steps[x] + 1) ways[y] += ways[x];
    }
    seen.set(id, {steps, ways});
    return seen.get(id);
  }
  return {
    /** Puzzles: well-known ends, three to six countries between them, and a real choice of shortest route. */
    puzzles(list) {
      const ends = list.filter(c => c.nb.length).sort((a, b) => (a.id < b.id ? -1 : 1)), all = [];
      ends.forEach((from, i) => {
        const {steps, ways} = spread(from.id);
        for (const to of ends.slice(i + 1)) {
          const between = steps[to.id] - 1;
          if (between >= 3 && between <= 6 && ways[to.id] > 1 && ways[to.id] < 40) all.push({id: `${from.id}-${to.id}`, name: `${from.name} to ${to.name}`, from, to, between});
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
    /** One shortest route, without its ends. */
    shortest({from, to}) {
      const {steps} = spread(to.id), route = [];
      for (let at = from.id; steps[at] > 1;) { at = byId.get(at).nb.find(y => steps[y] === steps[at] - 1); route.push(byId.get(at)); }
      return route;
    },
  };
}
