// Writes site/landmarks.js and site/landmarks/*.webp from tools/landmarks.txt:
//   node tools/build-landmarks.mjs <new empty folder>
// The folder keeps what was downloaded, so a second run is quick. Needs ImageMagick. Wikipedia limits how fast it can be
// asked, so the first run takes several minutes. The best known come first: by how many people read the English article and
// in how many languages there is one. A new ranking changes the daily puzzles, so rebuild only knowingly.
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {promisify} from 'node:util';
const run = promisify(execFile), folder = process.argv[2]; if (!folder) throw new Error('Which folder?');
const root = new URL('../', import.meta.url), out = new URL('site/landmarks/', root).pathname; mkdirSync(folder, {recursive: true}); mkdirSync(out, {recursive: true});
const rows = readFileSync(new URL('tools/landmarks.txt', root), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => { const [article, name, ids, kind, fact, photo] = l.split('|'); return {article, name, ids: ids.split(','), kind, fact, photo}; });
const slug = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ \(.*\)/, '').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const pause = s => new Promise(f => setTimeout(f, 1000 * s)), groups = (a, n) => Array.from({length: Math.ceil(a.length / n)}, (_, i) => a.slice(i * n, i * n + n));
async function get(url, options = {}) {
  for (let i = 0; i < 8; i++) { const r = await fetch(url, {...options, headers: {...options.headers, 'user-agent': 'landmark-data-script/1.0 (offline data preparation)'}}); if (r.ok) return r; if (r.status !== 429) throw new Error(`${r.status} ${url}`); await pause(1 + +(r.headers.get('retry-after') ?? 5)); }
  throw new Error('Still told to wait: ' + url);
}
const ask = (site, query) => get(`https://${site}/w/api.php`, {method: 'POST', body: new URLSearchParams({format: 'json', formatversion: 2, ...query})}).then(r => r.json());
async function facts() {
  for (const part of groups(rows, 45)) {
    const about = {action: 'query', redirects: 1, titles: part.map(r => r.article).join('|')}, page = (q, title) => { for (const m of [...q.normalized ?? [], ...q.redirects ?? []]) if (m.from === title) title = m.to; return q.pages.find(p => p.title === title); };
    const {query} = await ask('en.wikipedia.org', {...about, prop: 'coordinates|pageprops', colimit: 500});
    for (const r of part) { const p = page(query, r.article); r.item = p?.pageprops?.wikibase_item; if (!r.item) throw new Error('No article: ' + r.article); const c = p.coordinates?.[0]; r.at = c && [c.lon, c.lat]; }
    const {entities} = await ask('www.wikidata.org', {action: 'wbgetentities', props: 'sitelinks|claims', ids: part.map(r => r.item).join('|')}).catch(() => ({entities: {}}));
    for (const r of part) { const e = entities[r.item], c = e?.claims.P625?.[0]?.mainsnak.datavalue?.value; r.languages = e ? Object.keys(e.sitelinks).filter(k => k.endsWith('wiki') && k !== 'commonswiki').length : 0; r.at ??= c && [c.longitude, c.latitude]; if (!r.at) throw new Error('No place: ' + r.article); }
    for (let more = {}; more;) {   // the middle day of the last sixty, so that one day in the news does not count
      const a = await ask('en.wikipedia.org', {...about, prop: 'pageviews', pvipdays: 60, ...more});
      for (const r of part) { const v = Object.values(page(a.query, r.article)?.pageviews ?? {}).filter(x => x !== null).sort((x, y) => x - y); if (v.length) r.reads = v[v.length >> 1]; }
      more = a.continue;
    }
  }
  for (const part of groups(rows, 50)) {
    const {query} = await ask('commons.wikimedia.org', {action: 'query', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: 960, iiextmetadatafilter: 'LicenseShortName|Artist', titles: part.map(r => 'File:' + r.photo).join('|')});
    for (const r of part) {
      const i = query.pages.find(p => p.title === 'File:' + r.photo)?.imageinfo?.[0]; if (!i) throw new Error('No photo: ' + r.photo);
      const text = (i.extmetadata.Artist?.value ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&quot;/g, "'").replace(/\s+/g, ' ').trim();
      Object.assign(r, {by: text.length > 60 ? text.slice(0, 57).trim() + '…' : text || 'Unknown author', licence: i.extmetadata.LicenseShortName.value, page: i.descriptionurl, small: i.thumburl});
      if (!/^(CC0|CC BY|Public domain|FAL|KOGL)/.test(r.licence)) throw new Error(`${r.article}: ${r.licence}`);
    }
  }
  return rows.map(({article, photo, item, at, languages, reads, by, licence, page, small}) => ({article, photo, item, at, languages, reads, by, licence, page, small}));
}
// Asks again only when a landmark or its photo is new.
const saved = `${folder}/facts.json`, known = new Map((existsSync(saved) ? JSON.parse(readFileSync(saved)) : []).map(r => [r.article + '|' + r.photo, r]));
if (!rows.every(r => known.has(r.article + '|' + r.photo))) { for (const r of await facts()) known.set(r.article + '|' + r.photo, r); writeFileSync(saved, JSON.stringify([...known.values()], null, 1)); }
for (const r of rows) Object.assign(r, known.get(r.article + '|' + r.photo), {id: slug(r.article)});
for (const f of readdirSync(out)) if (!rows.some(r => f === r.id + '.webp')) rmSync(out + f);   // left from an older list
const jobs = [...rows], worker = async () => {
  for (let r; r = jobs.shift();) {
    const from = `${folder}/${createHash('sha1').update(r.photo).digest('hex')}`; if (!existsSync(from)) { writeFileSync(from, Buffer.from(await (await get(r.small)).arrayBuffer())); await pause(.15); }
    await run('magick', [from, '-auto-orient', '-resize', '720x720>', '-strip', '-quality', '72', `${out}${r.id}.webp`]);
  }
};
await Promise.all([worker(), worker(), worker()]);
for (const k of ['reads', 'languages']) [...rows].sort((a, b) => b[k] - a[k]).forEach((r, i) => { r.place = (r.place ?? 0) + i; });
rows.sort((a, b) => a.place - b.place || (a.id < b.id ? -1 : 1));
writeFileSync(new URL('site/landmarks.js', root), `// The best known first. Written by tools/build-landmarks.mjs from tools/landmarks.txt; photos and facts about them are from Wikimedia.
export const LANDMARKS = [\n${rows.map(({id, name, ids, kind, at, fact, by, licence, page}) => '  ' + JSON.stringify({id, name, ids, kind, at: at.map(x => +x.toFixed(3)), fact, by, licence, page})).join(',\n')},\n];\n`);
console.log(rows.length, 'landmarks');
