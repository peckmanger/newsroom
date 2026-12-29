// Builds dist/feeds/symbols.json and dist/feeds/symbols/<key>.jpg: freely licensed symbol pictures
// from Wikimedia Commons for stories that come without a picture (countries and topics).
// Picture: the Wikidata image (P18) of the English Wikipedia article in scripts/data/symbols.json.
// Only public domain, CC0, CC BY and CC BY-SA files are used, with author, licence and link.
// Copies are served from our own site (no requests from readers' devices to Wikimedia) and kept
// in the Actions cache (SYMBOL_CACHE) so each picture is fetched about once a month.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const UA = 'newsroom-pwa/1.0 (https://github.com/peckmanger/newsroom; build script, about 160 pictures a month)';
const MONTH = 30 * 24 * 3600 * 1000;
const WIDTH = 640;

/** Commons licence names we accept: public domain, CC0, CC BY and CC BY-SA in any version. */
export function freeLicence(name) {
  const n = String(name ?? '').trim().toLowerCase();
  if (/\b(nc|nd)\b|non-?commercial|no ?deriv|fair use|non-free/.test(n)) return false;
  return /^(public domain|pd\b|cc0|cc[ -]by(-sa)?[ -]\d)/.test(n);
}

/** CC BY and CC BY-SA require naming the author, so a file without one cannot be used. */
const NO_AUTHOR = 'Wikimedia Commons';
export const needsAuthor = (licence) => /^cc[ -]by/i.test(licence);

/** Files that are not photos of a place or thing: flags, logos, maps, coats of arms, drawings. */
export const unsuitable = (file) => /\.(svg|gif|tiff?|pdf|webm|ogv)$/i.test(file) || /flag|logo|map\b|karte|coat[ _]of[ _]arms|wappen|emblem|seal\b|topo\b|topographic|locator|orthographic|location|portrait|satellite|topography|montage|collage|harta|carte[ _]|evolution|dannebrog|stamps/i.test(file);

/** Plain text from the HTML Commons puts into Artist ("<a href=…>Name</a>"). */
const ENTITIES = { amp: '&', quot: '"', apos: "'", '#39': "'", '#039': "'", lt: '<', gt: '>', nbsp: ' ' };
export const plain = (html) => String(html ?? '').replace(/<[^>]*>/g, ' ').replace(/&(#0?39|[a-z]+);/g, (m, e) => ENTITIES[e] ?? ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

async function json(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
  if (!r.ok) throw new Error(`${r.status} ${url.split('?')[0]}`);
  return r.json();
}

const photos = (ent) => (ent?.claims?.P18 ?? []).map((c) => c.mainsnak?.datavalue?.value).filter((f) => f && !unsuitable(f));

/** Wikidata image file names (P18) of an English Wikipedia article; for a country without one, its capital's. */
async function imagesOf(title) {
  const u = `https://www.wikidata.org/w/api.php?action=wbgetentities&sites=enwiki&titles=${encodeURIComponent(title)}&props=claims&format=json`;
  const ent = Object.values((await json(u)).entities ?? {})[0];
  const own = photos(ent);
  const capital = ent?.claims?.P36?.[0]?.mainsnak?.datavalue?.value?.id;
  if (own.length || !/^Q\d+$/.test(capital ?? '')) return own;
  const cap = (await json(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${capital}&props=claims&format=json`)).entities?.[capital];
  return photos(cap);
}

/** Thumbnail address and credit of a Commons file, or null if its licence is not free enough. */
async function infoOf(file, why) {
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=${WIDTH}&titles=${encodeURIComponent(`File:${file}`)}`;
  const page = Object.values((await json(u)).query?.pages ?? {})[0];
  const ii = page?.imageinfo?.[0];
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
    alt: plain(m.ObjectName?.value) || file.replace(/\.[a-z]+$/i, '').replace(/_/g, ' ')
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
  for (const [key, title] of Object.entries(catalog)) {
    if (key.startsWith('_')) continue;
    const file = `${key.replace(/[^a-z0-9-]/g, '')}.jpg`;
    let entry = known[key];
    // Pictures kept from before the author check are looked up again.
    if (entry && entry.author === NO_AUTHOR && needsAuthor(entry.licence)) entry = undefined;
    if (!entry || entry.title !== title || Date.now() - entry.at > MONTH || !existsSync(`${cache}/${file}`)) {
      try {
        const why = [];
        let info = null;
        for (const name of (await imagesOf(title)).slice(0, 3)) if ((info = await infoOf(name, why))) break;
        if (!info) { missing.push(`${key} (${why.join('; ') || 'no photo on Wikidata'})`); continue; }
        const r = await fetch(info.thumb, { headers: { 'user-agent': UA } });
        if (!r.ok) throw new Error(`${r.status} thumbnail`);
        writeFileSync(`${cache}/${file}`, Buffer.from(await r.arrayBuffer()));
        const { thumb, ...credit } = info;
        entry = { title, at: Date.now(), ...credit };
        fetched++;
        await new Promise((ok) => setTimeout(ok, 300));
      } catch (e) {
        failed++;
        errors.push(`${key}: ${e.message}`);
        if (!entry || !existsSync(`${cache}/${file}`)) continue;
      }
    }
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
