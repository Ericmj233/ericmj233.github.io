import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const routes = JSON.parse(fs.readFileSync(path.join(root, 'nfc', 'routes-dev.json'), 'utf8'));
const releasePath = path.join(root, 'nfc', 'routes-release.json');
if (!fs.existsSync(releasePath)) throw new Error('Missing routes-release.json. Keep the release ledger present.');
const release = JSON.parse(fs.readFileSync(releasePath, 'utf8'));
if (!['development', 'released'].includes(release.mode)) throw new Error('Invalid routes-release.json mode');
if (routes.mode !== 'development' || !routes.routes || Object.keys(routes.routes).length !== 12) throw new Error('Expected 12 development route mappings');
const base = path.join(root, 'nfc', 'release', 'nfc', 'marvel', 'player-v1');
const read = file => fs.readFileSync(path.join(base, file), 'utf8');
const tracks = JSON.parse(read('tracks.json'));
const ui = JSON.parse(read('ui.json'));
for (const [,key] of read('player.js').matchAll(/(?:ui\.|data-ui=")([\p{Script=Han}]+)/gu)) {
  if (typeof ui[key] !== 'string') throw new Error('Missing UI text: ' + key);
}
const ids = new Set();
const catalog = fs.readFileSync(path.join(root, 'nfc/release/nfc/marvel/index.html'), 'utf8');
for (const [slug, info] of Object.entries(routes.routes)) {
  if (!/^[a-z2-9]{10}$/.test(slug) || slug.slice(0, 5) !== routes.familyCode || !/^\d{2}$/.test(info.id)) throw new Error('Invalid 5+5 route: ' + slug);
  const url = '/' + slug + '/';
  if (info.url !== 'https://ericmj233.github.io' + url || info.itemCode !== slug.slice(5) || info.familyCode !== routes.familyCode) throw new Error('Route mismatch: ' + slug);
  if (!catalog.includes('href="' + url + '"><b>' + info.id + '</b>')) throw new Error('Missing catalog link: ' + slug);
  const t = tracks[info.id];
  if (!t?.title || !t.artist || ids.has(info.id)) throw new Error('Invalid or duplicate track: ' + info.id);
  ids.add(info.id);
  for (const file of [t.audio, t.cover || t.badge, t.badge]) {
    if (!file?.startsWith('media/') || !fs.statSync(path.join(base, file)).isFile()) throw new Error('Invalid media: ' + file);
  }
  const pagePath = path.join(root, 'nfc', 'release', slug, 'index.html');
  if (!fs.existsSync(pagePath)) throw new Error('Missing route page: ' + slug);
  if (!fs.readFileSync(pagePath, 'utf8').includes('data-id="' + info.id + '"')) throw new Error('Route page points to the wrong item: ' + slug);
}
if (release.mode === 'released') {
  if (!release.mappings || Object.keys(release.mappings).length === 0) throw new Error('Released mode requires a non-empty immutable mapping ledger');
  for (const [slug, id] of Object.entries(release.mappings)) {
    if (!routes.routes[slug] || routes.routes[slug].id !== id) throw new Error('Released route was removed or remapped: ' + slug);
  }
}
const baseRef = process.env.GITHUB_BASE_REF;
if (baseRef) {
  const raw = execFileSync('git', ['show', 'origin/' + baseRef + ':nfc/routes-release.json'], { cwd: root, encoding: 'utf8' });
  const baseRelease = JSON.parse(raw);
  if (baseRelease.mode === 'released') {
    if (release.mode !== 'released') throw new Error('A released route ledger cannot return to development mode.');
    for (const [slug, id] of Object.entries(baseRelease.mappings || {})) {
      if (!release.mappings || release.mappings[slug] !== id) throw new Error('Immutable release ledger entry changed or disappeared: ' + slug);
      if (!routes.routes[slug] || routes.routes[slug].id !== id) throw new Error('Released route was removed or remapped: ' + slug);
    }
  }
}
console.log('Validated ' + Object.keys(routes.routes).length + ' routes (' + release.mode + ').');
