// Writes site/population.js: node tools/build-population.mjs <year>. Look at what changed before keeping it: the figures are estimates.
import {readFileSync, writeFileSync} from 'node:fs';
const year = +process.argv[2]; if (!year) throw new Error('Which year?');
const site = new URL('../site/', import.meta.url), {countries} = JSON.parse(readFileSync(new URL('world.json', site)));
const [, rows] = await (await fetch(`https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json&date=${year}&per_page=400`)).json();
const figures = new Map(rows.filter(r => r.value).map(r => [r.countryiso3code, r.value])), missing = countries.filter(c => !figures.has(c.id)).map(c => c.name);
console.log('Missing:', missing.join(', ') || 'none');   // Vatican City always is, and keeps the figure in world.json
writeFileSync(new URL('population.js', site), `// Total population, World Bank indicator SP.POP.TOTL, CC BY 4.0. Written by tools/build-population.mjs.\nexport const YEAR = ${year};\nexport const PEOPLE = {${countries.map(c => c.id).filter(id => figures.has(id)).sort().map(id => `${id}: ${figures.get(id)}`).join(', ')}};\n`);
