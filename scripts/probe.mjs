const c = [
  'https://www.ndr.de/home/index-rss.xml', 'https://www.ndr.de/nachrichten/info/index-rss.xml', 'https://www.ndr.de/index-rss.xml', 'https://www.ndr.de/nachrichten/rss.xml',
  'https://www.br.de/nachrichten/meldungen/rss.xml', 'https://www.br.de/br24/rss.xml', 'https://feeds.br.de/br24/feed.xml', 'https://www.br24.de/nachrichten/rss', 'https://www.br.de/nachrichten/index.rss', 'https://www.br24.de/feed',
  'https://monde-diplomatique.de/rss.xml', 'https://monde-diplomatique.de/!p4596;rss/', 'https://monde-diplomatique.de/feed', 'https://monde-diplomatique.de/rss/', 'https://monde-diplomatique.de/!rss', 'https://monde-diplomatique.de/!p4592;rss/', 'https://www.monde-diplomatique.de/rss'
];
for (const u of c) {
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'NewsroomReader/1.0' }, signal: AbortSignal.timeout(15000) });
    const t = await r.text();
    const ok = r.ok && /<(rss|feed|rdf:RDF)[\s>]/i.test(t);
    console.log(`::warning title=probe ${ok ? 'OK' : 'no'}::${u} ${r.status} ${r.url}`);
  } catch (e) { console.log(`::warning title=probe err::${u} ${e.message}`); }
}
// Also print RSS links advertised on homepages.
for (const u of ['https://monde-diplomatique.de/', 'https://www.br.de/nachrichten/', 'https://www.ndr.de/nachrichten/']) {
  try {
    const t = await (await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } })).text();
    const links = [...t.matchAll(/<link[^>]+type="application\/(rss|atom)\+xml"[^>]*>/gi)].map((m) => (m[0].match(/href="([^"]+)"/) || [])[1]);
    const rssy = [...new Set([...t.matchAll(/href="([^"]*(rss|feed)[^"]*)"/gi)].map((m) => m[1]))].slice(0, 8);
    console.log(`::warning title=links::${u} alt=${links.join(' ')} other=${rssy.join(' ')}`);
  } catch (e) { console.log(`::warning title=links err::${u} ${e.message}`); }
}
