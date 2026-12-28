// Daily results, one per game and day, and the link that carries them to another device.
// `log` is {game: {'2026-12-26': n}}: n is the guesses or the score, or -1 for a puzzle not solved.
import {isDay, cleanName} from './challenge.js';

export const FIRST_DAY = '2026-12-26';   // the day the games opened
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
/** The days behind the running totals that versions before 2026-12-27 kept. `old` is a game's totals, and `seen` the days this
 *  device still has rounds for, some of which never counted. The totals decide how many days there are and what they scored. */
export function rebuild(old, seen) {
  const out = {}, left = {...old.dist}; let losses = old.played - old.won;
  const take = n => { if (!(left[n] > 0)) return false; left[n]--; return true; };
  const streak = []; for (let i = 0, day = old.last; i < old.streak && day; i++, day = before(day)) streak.push(day);
  const unknown = streak.filter(day => { if (seen[day] >= 0 && take(seen[day])) { out[day] = seen[day]; return false; } return true; });
  for (const day of unknown) { const n = Object.keys(left).find(k => left[k] > 0); if (n !== undefined) { take(n); out[day] = +n; } }
  for (const day of Object.keys(seen).sort()) if (!(day in out) && (seen[day] < 0 ? losses-- > 0 : take(seen[day]))) out[day] = seen[day];
  return out;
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
/** data: {id, name, log, today: {game: {day, guesses, over, n}}, atlas}. The atlas comes back as it was sent, for atlas.js to check. */
export async function pack(data) {
  const bytes = await through(new TextEncoder().encode(JSON.stringify([1, data])), new CompressionStream('deflate-raw'));
  let text = ''; for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** Anyone can write such a link, so only what a real one could hold comes through. Null if it is damaged.
 *  rules: {game: {low, high, fits}}: the scores a win can have, and whether a finished round is a real one for its day. */
export async function unpack(code, rules, today) {
  try {
    if (code.length > 3e5) return null;
    const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let size = 0;
    for (let r; !(r = await reader.read()).done;) { if ((size += r.value.length) > 3e6) return null; parts.push(r.value); }
    const [version, d] = JSON.parse(await new Blob(parts).text());
    if (version !== 1) return null;
    const log = {}, rounds = {};
    for (const [game, {low, high, fits}] of Object.entries(rules)) {
      const days = Object.entries(d.log?.[game] ?? {}).filter(([day, n]) => isDay(day) && day >= FIRST_DAY && day <= today && Number.isInteger(n) && (n === -1 && low > 0 || n >= low && n <= high));
      if (days.length) log[game] = Object.fromEntries(days);
      const t = d.today?.[game];
      if (t?.day === today && today in (log[game] ?? {}) && Array.isArray(t.guesses) && t.over === (log[game][today] < 0 ? 'lost' : 'won') && fits(t.guesses, log[game][today])) rounds[game] = {day: today, guesses: t.guesses, over: t.over};
    }
    return {id: typeof d.id === 'string' && /^[a-z0-9]{1,8}$/.test(d.id) ? d.id : null, name: typeof d.name === 'string' ? cleanName(d.name) : '', log, today: rounds, atlas: d.atlas};
  } catch { return null; }
}
