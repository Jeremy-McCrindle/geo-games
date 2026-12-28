import http from 'node:http';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {after} from 'node:test';
import {open} from '../tools/shot.mjs';
import {files} from '../tools/list-files.mjs';

const TYPES = {html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json', woff2: 'font/woff2', webp: 'image/webp'};
/** Lets a test play a new version, a broken server or a stalled one. `edit` changes files, and `bad` says how some fail. */
/** A file as this server gives it, with the test's edits. */
async function content(path) {
  if (path === '/files.json') { const names = Object.keys(JSON.parse(files())), hash = async n => createHash('sha256').update(await content('/' + (n === './' ? 'index.html' : n))).digest('hex'); return JSON.stringify(Object.fromEntries(await Promise.all(names.map(async n => [n, await hash(n)])))); }
  let body = await readFile(new URL('../site' + path, import.meta.url));
  if (path.endsWith('app.css')) body += serve.extraCss;
  return path.endsWith('.js') ? serve.edit(path, String(body)) : body;
}
export const serve = {mode: 'ok', extraCss: '', edit: (path, text) => text, bad: () => null, send: (path, body) => body};
const server = http.createServer(async (q, r) => {
  if (serve.mode === 'stalled') return;
  if (serve.mode === 'broken') { r.statusCode = 503; return r.end('down'); }
  r.setHeader('cache-control', 'max-age=600');   // as GitHub Pages does
  const path = new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html');
  const bad = serve.bad(path); if (bad === 'stall') return; if (bad) { r.statusCode = bad; return r.end(); }
  try { const body = await serve.send(path, await content(path)); r.setHeader('content-type', TYPES[path.split('.').pop()] ?? 'text/plain'); const tag = `"${createHash('sha1').update(body).digest('hex')}"`; r.setHeader('etag', tag); if (q.headers['if-none-match'] === tag) { r.statusCode = 304; return r.end(); } r.end(body); } catch { r.statusCode = 404; r.end(); }
});
/** Ends what a stalled server left waiting. */
export const drop = () => server.closeAllConnections();
await new Promise(f => server.listen(0, f));
export const URL0 = `http://localhost:${server.address().port}/`;
export const wait = ms => new Promise(f => setTimeout(f, ms));

/** The game has loaded and drawn the page; a fixed wait is too short on a slow machine. */
export const ready = page => page.waitForFunction(() => window.geo && (!geo.round || document.querySelector('#canvas').hidden || geo.view.w));

/** One player on one phone, past the first-visit help. */
export async function player({date, help = false} = {}) {
  const {page, close} = await open('about:blank', 'test');
  if (date) await page.clock.setFixedTime(new Date(date));
  await page.addInitScript(() => { window.sent = []; navigator.share = d => { window.sent.push(d.text); return Promise.resolve(); }; });
  await page.goto(URL0); await ready(page);
  if (!help) await page.evaluate(() => ['countries', 'routes', 'neighbours', 'pinpoint', 'quiz', 'population', 'flags', 'landmarks'].forEach(n => localStorage.setItem('geo.seen.' + n, 'true')));
  const me = {
    page, close,
    at: d => page.clock.setFixedTime(new Date(d)),
    go: async hash => { await page.goto('about:blank'); await page.goto(URL0 + hash); await ready(page); },
    guess: async name => { await page.fill('#q', name); await page.locator('#form .pill').tap(); await wait(70); },
    state: () => page.evaluate(() => ({n: geo.round.guesses.length, over: geo.round.over, answer: geo.round.answer.name, last: geo.round.guesses.at(-1)?.id, say: document.querySelector('#say').textContent, toast: document.querySelector('#toast').textContent})),
    win: async () => me.guess((await me.state()).answer),
    stats: () => page.evaluate(() => geo.stats('countries')),
    title: async () => { await page.waitForSelector('#panel[open]'); return page.textContent('#panel-title'); },
    /** The result under the globe, once a round is over. */
    result: async () => { await page.waitForSelector('#done:not([hidden])'); return page.textContent('#done h2 + p'); },
    link: () => page.evaluate(() => sent.at(-1).split('\n').at(-1).split('#')[1]),
  };
  open_.push(close);
  return me;
}
const open_ = [];
after(async () => { await Promise.all(open_.map(f => f())); server.closeAllConnections(); server.close(); });
