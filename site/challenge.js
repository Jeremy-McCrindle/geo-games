// A challenge link carries the puzzle and everyone's results after the #, so no server ever sees it.
// Anyone can write such a link, so decode() accepts only what a real one could hold.
export const MAX_PLAYERS = 12;
export const cleanName = s => String(s ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, 16).trim();

/** Version 1 is from before 2027, when two games asked other things.
 *  players: [{id, name, n: guesses made, or points in Pinpoint, won, trail: one of 0-5 per wrong guess, x for the right one}] */
export function encode({seed, players}) {
  const text = JSON.stringify([2, seed, ...players.slice(0, MAX_PLAYERS).map(p => [p.id, cleanName(p.name), p.n, p.won ? 1 : 0, p.trail.slice(0, 40)])]);
  return btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decode(code) {
  try {
    const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const [version, seed, ...rows] = JSON.parse(new TextDecoder().decode(bytes));
    if (version !== 1 && version !== 2 || typeof seed !== 'string' || !/^[a-z0-9-]{1,16}$/.test(seed) || !rows.length) return null;
    const players = rows.slice(0, MAX_PLAYERS).map(([id, name, n, won, trail]) => {
      if (typeof id !== 'string' || typeof trail !== 'string') throw 0;
      if (!/^[a-z0-9]{1,8}$/.test(id) || !Number.isInteger(n) || n < 0 || n > 500 || !/^[0-5x]{0,40}$/.test(trail)) throw 0;
      return {id, name: cleanName(name), n, won: won === 1, trail};
    });
    return {version, seed, players: merge(players)};
  } catch { return null; }
}
/** A real calendar day, such as 2026-12-26. */
export function isDay(s) {
  if (!/^\d{4}-\d\d-\d\d$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}
/** Everyone once. The first result known for a player stands, so a second try never improves it. */
export function merge(...lists) {
  const seen = new Map();
  for (const p of lists.flat()) if (!seen.has(p.id)) seen.set(p.id, p);
  return [...seen.values()].slice(0, MAX_PLAYERS);
}
/** Best first: the fewest guesses, or with `high` the most points. Equal results share a place. Unsolved comes last, however many guesses it took. */
export function rank(players, high = false) {
  const score = p => !p.won ? Infinity : high ? -p.n : p.n, order = [...players].sort((a, b) => (score(a) > score(b)) - (score(a) < score(b)));
  return order.map(p => ({...p, place: 1 + order.filter(q => score(q) < score(p)).length}));
}
