// Builds site/world.json from Natural Earth (public domain).
// Usage: node tools/build-data.mjs <dir holding the three Natural Earth GeoJSON files named below>
// Needs network once, for npx mapshaper. See docs/data.md for sources and the country standard.
import fs from 'fs';
import path from 'path';
import {execFileSync} from 'child_process';
import {fileURLToPath} from 'url';

const src = path.resolve(process.argv[2]);
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../site/world.json');
const tmp = path.join(src, 'build');
fs.mkdirSync(tmp, {recursive: true});
const read = f => JSON.parse(fs.readFileSync(path.join(src, f + '.geojson')));
const ms = (...a) => execFileSync('npx', ['--yes', 'mapshaper@0.8.32', ...a], {cwd: tmp, stdio: 'inherit'});

// Entries in the ISO file that are not UN members or observers although Natural Earth types them as states.
const NOT_UN = new Set(['TWN', 'HKG', 'MAC', 'SXM', 'GRL', 'CUW', 'ABW', 'JEY', 'GGY', 'IMN', 'ALA', 'ESH', 'ATA', 'GIB', 'MYT', 'IOT', 'FLK', 'SJM']);
const STATE = /^(Sovereign country|Country|Sovereignty)$/;
const NAME = {PRK: 'North Korea', KOR: 'South Korea', SSD: 'South Sudan', CAF: 'Central African Republic', DOM: 'Dominican Republic',
  BIH: 'Bosnia and Herzegovina', SWZ: 'Eswatini', GNQ: 'Equatorial Guinea', VAT: 'Vatican City', MHL: 'Marshall Islands',
  VCT: 'Saint Vincent and the Grenadines', ATG: 'Antigua and Barbuda', STP: 'São Tomé and Príncipe', CPV: 'Cape Verde', SLB: 'Solomon Islands',
  CIV: 'Ivory Coast', TUR: 'Turkey', COD: 'DR Congo', TLS: 'Timor-Leste', USA: 'United States', COG: 'Republic of the Congo'};
const ALIAS = {USA: ['USA', 'US', 'America', 'United States of America'], GBR: ['UK', 'Britain', 'Great Britain', 'England', 'Scotland', 'Wales'],
  ARE: ['UAE', 'Emirates'], COD: ['DRC', 'Democratic Republic of the Congo', 'Congo Kinshasa', 'Zaire'], COG: ['Congo', 'Congo Brazzaville'],
  CZE: ['Czech Republic'], TUR: ['Türkiye'], CIV: ["Côte d'Ivoire", 'Cote dIvoire'], SWZ: ['Swaziland'], MKD: ['Macedonia'], MMR: ['Burma'],
  CPV: ['Cabo Verde'], TLS: ['East Timor'], VAT: ['Holy See'], NLD: ['Holland'], CAF: ['CAR'], BIH: ['Bosnia'], KOR: ['Korea', 'Republic of Korea'],
  PRK: ['DPRK'], LKA: ['Ceylon'], VCT: ['St Vincent'], KNA: ['St Kitts and Nevis'], LCA: ['St Lucia'], STP: ['Sao Tome'], PNG: ['PNG'], SAU: ['KSA'], NZL: ['NZ']};
const CONT = {MDV: 'Asia', MUS: 'Africa', SYC: 'Africa'};
// Seats of government or constitutional capitals where Natural Earth lists another city, several, or none.
const CAP = {ZAF: 'Pretoria', CIV: 'Yamoussoukro', BOL: 'Sucre', MMR: 'Naypyidaw', BEN: 'Porto-Novo', TZA: 'Dodoma', PSE: 'Ramallah', SSD: 'Juba',
  LKA: 'Sri Jayawardenepura Kotte'};
const CAP_FIX = {NRU: ['Yaren', 166.921, -0.547], BDI: ['Gitega', 29.925, -3.427], PLW: ['Ngerulmud', 134.624, 7.501]};
const CAP_NAME = {KAZ: 'Astana', COL: 'Bogotá', USA: 'Washington, D.C.', DNK: 'Copenhagen', AND: 'Andorra la Vella'};
// Land borders that simplification or blank disputed areas hide.
const TOUCH = new Set(['ITA-VAT', 'VAT-ITA', 'BWA-ZMB', 'ZMB-BWA', 'CHN-PAK', 'PAK-CHN',
  'KOR-PRK', 'PRK-KOR', 'ISR-SYR', 'SYR-ISR', 'GUY-VEN', 'VEN-GUY']);
// Old spellings, and the other city where a country splits the role of capital.
const CAP_ALIAS = {UKR: ['Kiev'], BOL: ['La Paz'], ZAF: ['Cape Town', 'Bloemfontein'], MNG: ['Ulan Bator'], KAZ: ['Nur-Sultan'], LKA: ['Colombo', 'Kotte'],
  CHN: ['Peking'], MDA: ['Kishinev'], BEN: ['Cotonou'], NLD: ['The Hague'], USA: ['Washington']};
const A3 = {PSX: 'PSE', SDS: 'SSD'};

const iso = read('ne_10m_admin_0_countries_iso');
const full = new Map(iso.features.map(f => [f.properties.ISO_A3_EH, f.geometry])); // before simplification, which drops small islands
for (const f of iso.features) {
  const p = f.properties, id = p.ISO_A3_EH;
  const un = id === 'PSE' || id === 'ISR' || (STATE.test(p.TYPE) && !NOT_UN.has(id));
  f.properties = {id, un, name: NAME[id] || p.NAME_LONG || p.NAME, cont: CONT[id] || p.CONTINENT, pop: p.POP_EST};
}
fs.writeFileSync(path.join(tmp, 'iso.json'), JSON.stringify(iso));
fs.writeFileSync(path.join(tmp, 'all.json'), JSON.stringify(read('ne_10m_admin_0_countries')));
// Land the ISO view leaves unassigned becomes neutral "XXX" shapes, so the map has no holes.
ms('all.json', '-dissolve', '-erase', 'iso.json', 'remove-slivers', '-explode', '-filter-islands', 'min-area=400km2', '-dissolve', '-each', 'id="XXX",un=false,name="Disputed area",cont="",pop=0', '-o', 'gap.json');
ms('-i', 'iso.json', 'gap.json', 'combine-files', '-merge-layers', 'force', 'name=c', '-snap',
  '-simplify', 'variable', 'interval=Math.max(80,Math.min(4000,Math.sqrt(this.area)/45))', 'keep-shapes', '-clean', 'gap-fill-area=20000km2',
  '-o', 'geo.json', 'format=geojson', 'precision=0.001');
ms('geo.json', 'name=c', '-o', 'topo.json', 'format=topojson', 'quantization=400000', 'id-field=id');

const topo = JSON.parse(fs.readFileSync(path.join(tmp, 'topo.json')));
const geo = JSON.parse(fs.readFileSync(path.join(tmp, 'geo.json')));
topo.objects.c.geometries.forEach(g => { delete g.properties; });

const cities = read('ne_10m_populated_places_simple').features.map(f => f.properties);
const un = geo.features.filter(f => f.properties.un).sort((a, b) => a.properties.name.localeCompare(b.properties.name));
const rad = Math.PI / 180;
const vec = ([x, y]) => [Math.cos(y * rad) * Math.cos(x * rad), Math.cos(y * rad) * Math.sin(x * rad), Math.sin(y * rad)];
const rings = f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
// Points about 6 km apart along the full-detail borders. In a country over 100,000 km2, an island under 50 km2 that
// is more than 200 km from the rest is left out: a lone ocean rock would make Brazil look closer than anyone expects.
const km2 = ([r]) => Math.abs(r.reduce((t, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return t + (x * b - a * y); }, 0) / 2) * 111 * 111 * Math.cos(r[0][1] * rad);
const apart = ([x, y], [a, b]) => Math.hypot((x - a) * Math.cos(y * rad), y - b) * 111;
const bigEnough = ps => {
  if (ps.reduce((t, p) => t + km2(p), 0) < 1e5) return ps;
  const big = ps.filter(p => km2(p) >= 50);
  return ps.filter(p => big.includes(p) || big.some(q => q[0].some(v => apart(p[0][0], v) < 200)));
};
const STEP = 6;
const pts = un.map(f => bigEnough(rings({geometry: full.get(f.properties.id)})).flatMap(p => p.flatMap(r => {
  const o = [vec(r[0])];
  let run = 0;
  for (let i = 1; i < r.length; i++) {
    const [a, b] = [r[i - 1], r[i]], len = Math.hypot((b[0] - a[0]) * Math.cos(a[1] * rad), b[1] - a[1]) * 111;
    if (len > STEP) for (let k = 1, n = Math.ceil(len / STEP); k < n; k++) o.push(vec([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]));
    if ((run += len) >= STEP) { o.push(vec(b)); run = 0; }
  }
  return o;
}))).map(l => Float64Array.from(l.flat()));
const arcsOf = id => {
  const s = new Set(), walk = a => (Array.isArray(a) ? a.forEach(walk) : s.add(a < 0 ? ~a : a));
  walk(topo.objects.c.geometries.find(g => g.id === id).arcs);
  return s;
};
const arcs = un.map(f => arcsOf(f.properties.id));
const nb = un.map(() => []);
const dist = [];
for (let i = 0; i < un.length; i++) for (let j = 0; j < i; j++) {
  let touch = TOUCH.has(un[i].properties.id + '-' + un[j].properties.id);
  for (const a of arcs[i]) if (arcs[j].has(a)) { touch = true; break; }
  if (touch) { nb[i].push(un[j].properties.id); nb[j].push(un[i].properties.id); dist.push(0); continue; }
  let m = -1;
  const P = pts[i], Q = pts[j];
  for (let x = 0; x < P.length; x += 3) for (let y = 0; y < Q.length; y += 3) { const d = P[x] * Q[y] + P[x + 1] * Q[y + 1] + P[x + 2] * Q[y + 2]; if (d > m) m = d; }
  dist.push(Math.max(1, Math.round(Math.acos(Math.min(1, m)) * 6371)));
}
const countries = un.map((f, i) => {
  const {id, name, cont, pop} = f.properties;
  let cap = CAP_FIX[id];
  if (!cap) {
    const c = cities.find(x => (A3[x.adm0_a3] || x.adm0_a3) === id && (CAP[id] ? x.name === CAP[id] : x.featurecla === 'Admin-0 capital'));
    if (!c) throw new Error('no capital for ' + id);
    cap = [CAP_NAME[id] || c.name, +c.longitude.toFixed(3), +c.latitude.toFixed(3)];
  }
  return {id, name, alias: ALIAS[id] || [], capAlias: CAP_ALIAS[id] || [], cont, pop, cap, nb: nb[i]};
});
fs.writeFileSync(out, JSON.stringify({topo, countries, dist}));
console.log(countries.length, 'countries,', topo.objects.c.geometries.length, 'shapes,', fs.statSync(out).size, 'bytes');
