// Writes site/flags/<id>.svg for every country that can be an answer, small ones included, from hampusborgos/country-flags (public domain).
// Usage: node tools/build-flags.mjs <country-flags checkout> <ne_10m_admin_0_countries_iso.geojson>
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const [,, flags, borders] = process.argv, out = new URL('../site/flags/', import.meta.url).pathname;
const {countries} = JSON.parse(fs.readFileSync(new URL('../site/world.json', import.meta.url)));
const two = Object.fromEntries(JSON.parse(fs.readFileSync(borders)).features.map(f => [f.properties.ISO_A3_EH, f.properties.ISO_A2_EH.toLowerCase()]));
fs.rmSync(out, {recursive: true, force: true}); fs.mkdirSync(out);
// Never answers in Flags: look-alikes, a flag in dispute, and two countries that are never answers at all.
const SKIP = ['AFG', 'TCD', 'MCO', 'ISR', 'PSE'];
for (const {id} of countries.filter(c => !SKIP.includes(c.id))) {
  let svg = fs.readFileSync(path.join(flags, 'svg', two[id] + '.svg'), 'utf8');
  const tag = svg.match(/<svg[^>]*>/)[0], size = n => +(tag.match(new RegExp(`\\s${n}="([\\d.]+)(px)?"`))?.[1] ?? 0);
  const box = tag.match(/viewBox="([^"]+)"/)?.[1] ?? `0 0 ${size('width')} ${size('height')}`, [, , w, h] = box.split(/[\s,]+/).map(Number);
  if (!(w > 0 && h > 0)) throw new Error('no size for ' + id);
  // Safari needs a width and height to know the shape of the picture.
  svg = svg.replace(tag, tag.replace(/\s(width|height|viewBox)="[^"]*"/g, '').replace('<svg', `<svg viewBox="${box}" width="900" height="${Math.round(900 * h / w)}"`));
  fs.writeFileSync(path.join(out, id + '.svg'), svg);
}
execFileSync('npx', ['--yes', 'svgo@4', '-q', '-f', out, '--config', new URL('./svgo.config.mjs', import.meta.url).pathname], {stdio: 'inherit'});
console.log(fs.readdirSync(out).length, 'flags');
