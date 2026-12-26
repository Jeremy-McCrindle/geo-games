// Daily results, one per game and day, and the link that carries them to another device.
// `log` is {game: {'2026-12-26': n}}: n is the guesses or the score, or -1 for a puzzle not solved.
import {isDay} from './challenge.js';

const before = day => new Date(Date.parse(day) - 864e5).toISOString().slice(0, 10);

/** What Statistics shows, worked out from a game's days. */
export function summary(days = {}) {
  const s = {played: 0, won: 0, streak: 0, best: 0, last: null, dist: {}};
  for (const day of Object.keys(days).sort()) {
    const n = days[day]; s.played++;
    if (n < 0) s.streak = 0;
    else { s.won++; s.dist[n] = (s.dist[n] || 0) + 1; s.streak = s.last === before(day) ? s.streak + 1 : 1; s.best = Math.max(s.best, s.streak); }
    s.last = day;
  }
  return s;
}
/** Both histories together. A day in both keeps the result in `mine`, so adding the same one twice changes nothing. */
export function combine(mine, theirs) {
  const out = structuredClone(mine); let added = 0;
  for (const [game, days] of Object.entries(theirs)) for (const [day, n] of Object.entries(days)) {
    out[game] ??= {}; if (!(day in out[game])) { out[game][day] = n; added++; }
  }
  return {log: out, added};
}

const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
/** data: {id, name, log, today: {game: {day, guesses, over, n}}} */
export async function pack(data) {
  const bytes = await through(new TextEncoder().encode(JSON.stringify([1, data])), new CompressionStream('deflate-raw'));
  let text = ''; for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** Anyone can write such a link, so only what a real one could hold comes through. Null if it is damaged. */
export async function unpack(code, games, latest) {
  try {
    if (code.length > 3e5) return null;
    const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let size = 0;
    for (let r; !(r = await reader.read()).done;) { if ((size += r.value.length) > 3e6) return null; parts.push(r.value); }
    const [version, d] = JSON.parse(await new Blob(parts).text());
    if (version !== 1) return null;
    const log = {}, today = {};
    for (const g of games) {
      const days = Object.entries(d.log?.[g] ?? {}).filter(([day, n]) => isDay(day) && day <= latest && Number.isInteger(n) && n >= -1 && n <= 500);
      if (days.length) log[g] = Object.fromEntries(days);
      const t = d.today?.[g]; if (t && isDay(t.day) && t.day <= latest && Array.isArray(t.guesses) && t.guesses.length <= 195 && ['won', 'lost'].includes(t.over) && Number.isInteger(t.n)) today[g] = {day: t.day, guesses: t.guesses, over: t.over, n: t.n};
    }
    return {id: /^[a-z0-9]{1,8}$/.test(d.id) ? d.id : null, name: typeof d.name === 'string' ? d.name.slice(0, 16) : '', log, today};
  } catch { return null; }
}
