// Writes site/files.json: every file the games start with, and its fingerprint. The offline worker reads it to learn what
// changed and to be sure that the files it saves belong together. Run it after changing anything in site/; a test checks.
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
const site = new URL('../site/', import.meta.url), list = d => readdirSync(new URL(d, site)).map(f => d + f);
export function files() {
  const names = [...list('').filter(f => /\.(js|css|json|webmanifest)$/.test(f) && f !== 'sw.js' && f !== 'files.json'), ...list('vendor/'), ...list('fonts/').filter(f => f.endsWith('.woff2')), 'icon.svg', 'icon-180.png'].sort();
  const hash = f => createHash('sha256').update(readFileSync(new URL(f, site))).digest('hex');
  return JSON.stringify(Object.fromEntries([['./', hash('index.html')], ...names.map(f => [f, hash(f)])]), null, 1) + '\n';
}
if (process.argv[1] === new URL(import.meta.url).pathname) writeFileSync(new URL('files.json', site), files());
