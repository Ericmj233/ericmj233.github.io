import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const routes = JSON.parse(fs.readFileSync(path.join(root, 'nfc', 'routes-dev.json'), 'utf8'));
const releasePath = path.join(root, 'nfc', 'routes-release.json');
if (!fs.existsSync(releasePath)) throw new Error('Missing routes-release.json. Keep the release ledger present.');
const release = JSON.parse(fs.readFileSync(releasePath, 'utf8'));
if (release.mode !== 'released' || routes.mode !== 'released' ||
    release.origin !== 'https://ericmj233.github.io' || !release.mappings || !routes.routes) {
  throw new Error('The NFC release ledger, published origin and released mode are required.');
}

// The physical tags issued at 7c0778a cannot be rewritten. Keep this baseline
// independent of both editable JSON files, including when running without Git.
const issued = [
  ['m616tsghypk', '复联'], ['m616tsk538k', 'X战警'], ['m616tspy4sw', '神奇四侠'],
  ['m616tsu5ph5', '钢铁侠 A'], ['m616tsnap85', '钢铁侠 B'], ['m616ts6r9sr', '美国队长'],
  ['m616tsvnqq9', '洛基'], ['m616ts75fhr', 'TVA'], ['m616tscg4px', '雷神'],
  ['m616ts7usb5', '蜘蛛侠'], ['m616tsnsea7', '神盾局特工'], ['m616tsv46kv', '死侍与金刚狼']
];
for (const [i, [slug, name]] of issued.entries()) {
  const id = String(i + 1).padStart(2, '0');
  if (release.mappings[slug] !== id || routes.routes[slug]?.name !== name) {
    throw new Error('Issued NFC address or style changed: ' + slug + ' / ' + id + ' ' + name);
  }
}
for (const [slug, id] of Object.entries(release.mappings)) {
  if (routes.routes[slug]?.id !== id) throw new Error('Released route removed or remapped: ' + slug);
}
const site = path.join(root, 'nfc', 'release');
if (fs.existsSync(path.join(site, 'CNAME'))) throw new Error('Keep the issued GitHub Pages domain.');
const base = path.join(root, 'nfc', 'release', 'nfc', 'marvel', 'player-v1');
const read = file => fs.readFileSync(path.join(base, file), 'utf8');
const tracks = JSON.parse(read('tracks.json'));
const ui = JSON.parse(read('ui.json'));
for (const asset of ['player.css', 'player.js']) {
  if (!read(asset).trim()) throw new Error('Empty player asset: ' + asset);
}
execFileSync(process.execPath, ['--check', path.join(base, 'player.js')]);
for (const [,key] of read('player.js').matchAll(/(?:ui\.|data-ui=")([\p{Script=Han}]+)/gu)) {
  if (typeof ui[key] !== 'string') throw new Error('Missing UI text: ' + key);
}
const ids = new Set();
for (const [slug, info] of Object.entries(routes.routes)) {
  if (!/^[a-z0-9]{11}$/.test(slug) || !/^[a-z0-9]{6}$/.test(routes.familyCode) || !/^[a-z2-9]{5}$/.test(info.itemCode) || slug.slice(0, 6) !== routes.familyCode || !/^\d{2}$/.test(info.id)) throw new Error('Invalid 6+5 route: ' + slug);
  const url = '/' + slug + '/';
  if (info.url !== release.origin + url || info.itemCode !== slug.slice(6) || info.familyCode !== routes.familyCode) throw new Error('Route mismatch: ' + slug);
  const t = tracks[info.id];
  if (!t?.title || !t.artist || ids.has(info.id)) throw new Error('Invalid or duplicate track: ' + info.id);
  if (release.mappings[slug] && (t.name !== info.name || t.badge !== 'media/badge-' + info.id + '.png')) {
    throw new Error('Released style or badge changed: ' + slug);
  }
  ids.add(info.id);
  for (const file of [t.audio, t.cover || t.badge, t.badge]) {
    if (!file?.startsWith('media/') || !fs.statSync(path.join(base, file)).isFile()) throw new Error('Invalid media: ' + file);
  }
  const pagePath = path.join(site, slug, 'index.html');
  if (!fs.existsSync(pagePath)) throw new Error('Missing route page: ' + slug);
  const html = fs.readFileSync(pagePath, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const body = html.match(/<body\b[^>]*>/i)?.[0] || '';
  const idsOnBody = [...body.matchAll(/\sdata-id\s*=\s*["']([^"']*)["']/gi)];
  if (idsOnBody.length !== 1 || idsOnBody[0][1] !== info.id ||
      /<meta\b[^>]*http-equiv\s*=\s*["']?refresh/i.test(html) ||
      !/<main\b[^>]*\sid=["']app["']/.test(html) ||
      !/<script\b[^>]*\ssrc=["']\/nfc\/marvel\/player-v1\/player\.js(?:\?[^"']*)?["']/.test(html) ||
      !/<link\b[^>]*\shref=["']\/nfc\/marvel\/player-v1\/player\.css(?:\?[^"']*)?["']/.test(html)) {
    throw new Error('Missing player, redirect or wrong style at ' + slug);
  }
}
// Compare the previous main commit on pushes and the PR base before merging.
const baseRef = process.env.NFC_BASE_SHA || (process.env.GITHUB_BASE_REF && 'origin/' + process.env.GITHUB_BASE_REF);
if (baseRef) {
  const raw = execFileSync('git', ['show', baseRef + ':nfc/routes-release.json'], { cwd: root, encoding: 'utf8' });
  const baseRelease = JSON.parse(raw);
  if (baseRelease.mode === 'released') {
    if (baseRelease.origin !== release.origin) throw new Error('The issued domain cannot change.');
    for (const [slug, id] of Object.entries(baseRelease.mappings || {})) {
      if (!release.mappings || release.mappings[slug] !== id) throw new Error('Immutable release ledger entry changed or disappeared: ' + slug);
    }
  }
}
console.log('Validated ' + Object.keys(routes.routes).length + ' routes (' + release.mode + ').');
