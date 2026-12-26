// Borders as a graph: distances, shortest routes, and the pairs worth playing.
const KNOWN = ('PRT ESP FRA ITA DEU POL NOR SWE FIN GRC TUR UKR NLD BEL CHE AUT HUN ROU CZE DNK BGR HRV SRB ' +
  'CHN IND VNM THA IRN IRQ SAU PAK MNG KAZ MYS KHM NPL BGD SYR JOR MMR AFG LAO PRK YEM ' +
  'EGY ZAF NGA KEN MAR DZA TUN LBY ETH SEN GHA TZA SDN COD CMR MOZ ZWE UGA AGO MLI SOM ' +
  'BRA ARG CHL PER COL MEX USA CAN VEN BOL ECU PAN CRI GTM URY PRY').split(' ');

/** Borders between `to` and every country that can reach it. */
export function steps(byId, to) {
  const d = new Map([[to, 0]]);
  for (const id of d.keys()) for (const n of byId.get(id).nb) if (!d.has(n)) d.set(n, d.get(id) + 1);
  return d;
}

const onward = (byId, d, id) => byId.get(id).nb.filter(n => d.get(n) === d.get(id) - 1);

/** How many different shortest routes there are. */
export function ways(byId, d, from) {
  const memo = new Map();
  const count = id => {
    if (!d.get(id)) return 1;
    if (!memo.has(id)) memo.set(id, onward(byId, d, id).reduce((s, n) => s + count(n), 0));
    return memo.get(id);
  };
  return count(from);
}

/** The shortest route that shares the most stops with the player's line. */
export function shortest(byId, d, from, mine) {
  const memo = new Map();
  const best = id => {
    if (!memo.has(id)) {
      const next = onward(byId, d, id).map(best).sort((a, b) => b.score - a.score)[0];
      memo.set(id, {score: mine.includes(id) + (next ? next.score : 0), path: [id, ...(next ? next.path : [])]});
    }
    return memo.get(id);
  };
  return best(from).path;
}

/** Pairs 4 to 8 borders apart where at least half of the stops on the way offer a choice. */
export function pairs(byId) {
  const out = [];
  for (const b of KNOWN) {
    const d = steps(byId, b);
    for (const a of KNOWN) {
      const n = d.get(a);
      if (!(n >= 4 && n <= 8)) continue;
      let level = new Set([a]), choice = 0;
      for (let i = 1; i < n; i++) {
        level = new Set([...level].flatMap(id => onward(byId, d, id)));
        if (level.size > 1) choice++;
      }
      if (choice >= (n - 1) / 2) out.push([a, b]);
    }
  }
  return out;
}
