// Builds dist/feeds/symbols.json and dist/feeds/symbols/<key>.jpg: freely licensed symbol pictures
// from Wikimedia Commons for stories that come without a picture (people, institutions, places).
// Picture: the Wikidata image (P18) of the English Wikipedia article in scripts/data/symbols.json.
// Only public domain, CC0, CC BY, CC BY-SA and OGL files are used, with author, licence and link.
// Copies are served from our own site (no requests from readers' devices to Wikimedia) and kept
// in the Actions cache (SYMBOL_CACHE) so each picture is fetched about once a month.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const UA = 'newsroom-pwa/1.0 (https://github.com/peckmanger/newsroom; build script, about 200 pictures a month)';
const MONTH = 30 * 24 * 3600 * 1000;
const WIDTH = 640;

/** Commons licence names we accept: public domain, CC0, CC BY, CC BY-SA and the UK's Open Government Licence. */
export function freeLicence(name) {
  const n = String(name ?? '').trim().toLowerCase();
  if (/\b(nc|nd)\b|non-?commercial|no ?deriv|fair use|non-free/.test(n)) return false;
  return /^(public domain|pd\b|cc0|cc[ -]by(-sa)?[ -]\d|ogl\b)/.test(n);
}

/** CC BY, CC BY-SA and OGL require naming the author, so a file without one cannot be used. */
const NO_AUTHOR = 'Wikimedia Commons';
export const needsAuthor = (licence) => /^(cc[ -]by|ogl)/i.test(licence);

/** Files that are not photos of a place or thing: flags, logos, maps, coats of arms, drawings. */
export const unsuitable = (file) => /\.(svg|gif|tiff?|pdf|webm|ogv)$/i.test(file) || /flag|logo|map\b|karte|coat[ _]of[ _]arms|wappen|emblem|seal\b|topo\b|topographic|locator|orthographic|location|satellite|topography|montage|collage|harta|carte[ _]|evolution|dannebrog|stamps/i.test(file);

/** Plain text from the HTML Commons puts into Artist ("<a href=…>Name</a>"). */
const ENTITIES = { amp: '&', quot: '"', apos: "'", '#39': "'", '#039': "'", lt: '<', gt: '>', nbsp: ' ' };
export const plain = (html) => String(html ?? '').replace(/<[^>]*>/g, ' ').replace(/&(#0?39|[a-z]+);/g, (m, e) => ENTITIES[e] ?? ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

async function json(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
  if (!r.ok) throw new Error(`${r.status} ${url.split('?')[0]}`);
  return r.json();
}

const photos = (ent) => (ent?.claims?.P18 ?? []).map((c) => c.mainsnak?.datavalue?.value).filter((f) => f && !unsuitable(f));

const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

/** English Wikipedia title → image file names (P18). Asks for 50 articles at once: one by one, Wikidata answers 429. */
async function imagesOf(titles) {
  const found = new Map();
  for (const part of chunks(titles, 50)) {
    const u = `https://www.wikidata.org/w/api.php?action=wbgetentities&sites=enwiki&titles=${encodeURIComponent(part.join('|'))}&props=claims|sitelinks&sitefilter=enwiki&format=json`;
    for (const ent of Object.values((await json(u)).entities ?? {})) {
      const title = ent.sitelinks?.enwiki?.title;
      if (title) found.set(title, photos(ent).slice(0, 3));
    }
  }
  return found;
}

const spaced = (file) => file.replace(/_/g, ' ');

/** Commons file name → its image info, again many at once; long answers come in several parts. */
async function infosOf(files) {
  const found = new Map();
  for (const part of chunks([...new Set(files.map(spaced))], 25)) {
    const base = `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=${WIDTH}&titles=${encodeURIComponent(part.map((f) => `File:${f}`).join('|'))}`;
    let more = {};
    for (let i = 0; more && i < 30; i++) {
      const res = await json(`${base}${Object.entries(more).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join('')}`);
      for (const page of Object.values(res.query?.pages ?? {})) if (page.imageinfo?.[0]) found.set(page.title.replace(/^File:/, ''), page.imageinfo[0]);
      more = res.continue;
    }
  }
  return found;
}

/** Thumbnail address and credit of a Commons file, or null if its licence is not free enough. */
function creditOf(file, ii, why) {
  const m = ii?.extmetadata ?? {};
  const licence = plain(m.LicenseShortName?.value);
  if (!ii?.thumburl) return why.push(`${file}: no thumbnail`), null;
  if (!/^image\/(jpeg|png)$/.test(ii.mime)) return why.push(`${file}: ${ii.mime}`), null;
  if (!freeLicence(licence)) return why.push(`${file}: licence "${licence}"`), null;
  const author = plain(m.Artist?.value);
  if (!author && needsAuthor(licence)) return why.push(`${file}: no author given`), null;
  return {
    thumb: ii.thumburl,
    author: author || NO_AUTHOR,
    licence,
    licenceUrl: /^https?:\/\//.test(m.LicenseUrl?.value ?? '') ? m.LicenseUrl.value : undefined,
    page: ii.descriptionurl,
    alt: plain(m.ObjectName?.value) || spaced(file.replace(/\.[a-z]+$/i, ''))
  };
}

async function main() {
  const out = process.argv[2] ?? 'dist/feeds';
  const cache = process.env.SYMBOL_CACHE ?? '.symbol-cache';
  mkdirSync(`${out}/symbols`, { recursive: true });
  mkdirSync(cache, { recursive: true });
  const catalog = JSON.parse(readFileSync(fileURLToPath(new URL('./data/symbols.json', import.meta.url)), 'utf8'));
  const known = existsSync(`${cache}/symbols.json`) ? JSON.parse(readFileSync(`${cache}/symbols.json`, 'utf8')) : {};
  const result = {};
  let fetched = 0, failed = 0;
  const missing = [];
  const errors = [];
  const jobs = Object.entries(catalog).filter(([key]) => !key.startsWith('_')).map(([key, title]) => {
    const file = `${key.replace(/[^a-z0-9-]/g, '')}.jpg`;
    const old = known[key];
    // A picture of another article is never kept, nor one from before the author check.
    const kept = old && old.title === title && existsSync(`${cache}/${file}`) && !(old.author === NO_AUTHOR && needsAuthor(old.licence)) ? old : undefined;
    return { key, title, file, kept, due: !kept || Date.now() - kept.at > MONTH };
  });
  let images = new Map(), infos = new Map(), asked = true;
  try {
    images = await imagesOf(jobs.filter((j) => j.due).map((j) => j.title));
    infos = await infosOf([...images.values()].flat());
  } catch (e) {
    asked = false;
    errors.push(e.message);
  }
  for (const { key, title, file, kept, due } of jobs) {
    let entry = kept;
    if (due && asked) {
      const why = [];
      let info = null;
      for (const name of images.get(title) ?? []) if ((info = creditOf(name, infos.get(spaced(name)), why))) break;
      if (!info) { missing.push(`${key} (${why.join('; ') || (images.has(title) ? 'no photo on Wikidata' : 'no such article')})`); continue; }
      try {
        const r = await fetch(info.thumb, { headers: { 'user-agent': UA } });
        if (!r.ok) throw new Error(`${r.status} thumbnail`);
        writeFileSync(`${cache}/${file}`, Buffer.from(await r.arrayBuffer()));
        const { thumb, ...credit } = info;
        entry = { title, at: Date.now(), ...credit };
        fetched++;
      } catch (e) {
        failed++;
        errors.push(`${key}: ${e.message}`);
      }
      await new Promise((ok) => setTimeout(ok, 400));
    }
    if (!entry) continue;
    copyFileSync(`${cache}/${file}`, `${out}/symbols/${file}`);
    result[key] = { ...entry, src: `symbols/${file}` };
  }
  writeFileSync(`${cache}/symbols.json`, JSON.stringify(result));
  const published = Object.fromEntries(Object.entries(result).map(([k, { title, at, ...v }]) => [k, v]));
  writeFileSync(`${out}/symbols.json`, JSON.stringify(published));
  console.log(`::notice::symbols: ${Object.keys(result).length} pictures (${fetched} fetched, ${failed} failed, ${missing.length} without a free photo)`);
  console.log(Object.entries(result).map(([k, v]) => `${k}: ${v.title} -> ${v.alt} (${v.licence})`).join('\n'));
  if (errors.length) console.log(`::warning::symbol errors: ${errors.join(' | ').slice(0, 3500)}`);
  if (missing.length) console.log(`::notice::symbols without picture: ${missing.join(' | ').slice(0, 3500)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
