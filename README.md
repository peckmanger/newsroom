# Newsroom

A calm, ad-free news reader for iPhone, built as a Progressive Web App and hosted on GitHub Pages. It merges trusted newsrooms from Germany, Europe and the world into one feed. There is no account and no database: settings stay on your device.

**App:** https://peckmanger.github.io/newsroom/

## Features

- **Top-News:** the most important stories right now, as one card per story with the other outlets' versions inside. Switch between Alle, Deutschland, Europa and International (sorted by the countries a story mentions).
- **Globus:** a side view (globe button on Top-News) with dots where the last 24 hours' stories happen. Turn it with a finger, tap a dot for its headlines.
- **Krieg in der Ukraine:** own map of Russian-controlled and contested places (VIINA data, updated daily), top stories on Ukraine, links to DeepStateMap and ISW. Opens from a tile on Top-News and from the globe.
- **Umfragen:** own charts of the poll average and the single polls for the Bundestag and every Landtag (DAWUM data).
- **Suche:** headlines of all sources from the last seven days (search button in the header).
- **Mehrere Perspektiven:** the preview lists how other outlets report the same story.
- **Themen:** Politik, Wirtschaft, Tech, Wissen, Kultur and Sport as filters in the feed; choose which ones in the settings.
- **Sprachen:** German, English or both.
- **Feed:** all chosen outlets in one list, newest first. The same story from several outlets is grouped ("Auch bei …").
- **Outlet tabs** along the top. Choose and order them in the settings.
- **Eilmeldungen:** breaking news of the last 24 hours (Tagesschau and SZ alerts, remembered on the device even after the outlets drop the flag), plus the day's big stories that at least three outlets cover.
- **Vorschau:** tap a story for its headline, the outlet's own short teaser and a link to the full article on the outlet's site. Swipe from the left edge to go back.
- **Wetter:** a forecast card at the top of Top-News and a full forecast (now, 24 hours, 7 days) with animated symbols. Tagesschau weather reports appear there as links instead of in the feed.
- **Gespeichert:** bookmarks that work offline.
- **Einstellungen:** sources for the feed and the tabs, a football and sport filter, your own muted words, a Bundesland for Tagesschau regional news, light or dark design, text size, export and import of all settings.
- **Offline:** the last loaded headlines stay visible without a connection.
- **Updates:** after each deploy the app shows "Neue Version verfügbar – Neu laden".
- German and English sources only.

## Access code

The app can ask for a code once per device, so that not everyone who finds the address can use it.

1. On GitHub, open the repository's **Settings › Secrets and variables › Actions › New repository secret**.
2. Name: `ACCESS_CODE`, value: your code. Upper and lower case do not matter.
3. The next deploy (at the latest within 15 minutes) switches the code on. To change it, edit the secret; every device then asks again. Delete the secret to switch it off.

Only a salted, slow hash of the code is in the app. This is a soft gate: it keeps casual visitors out, but GitHub Pages is public, so the app files and the headline copies under `feeds/` can still be downloaded by someone who looks for them. Search engines are asked not to index the app.

## Install on the iPhone

1. Open the app address in Safari.
2. Tap Share, then **Zum Home-Bildschirm**.
3. Always open it from the Home Screen. Safari and the installed app keep separate settings.

Use **Einstellungen › Daten › Exportieren** now and then as a backup. iOS can clear data of web apps that are not used for a while.

## How the feeds are loaded

Most news sites do not let a web page read their feeds directly (CORS). The app gets around that in two ways:

1. **Feed copies on GitHub Pages (default, no setup).** Every deploy, and a scheduled run every 15 minutes, fetches all RSS feeds and publishes them next to the app under `feeds/`. GitHub sometimes runs scheduled jobs a few minutes late, so news can be up to about 20 minutes old. The Tagesschau is always read live from its API. The same step lists any feed that cannot be reached as a warning on the run, and the CI on pull requests does the same.
2. **Your own feed proxy (optional, live).** A tiny Cloudflare Worker in `worker/` fetches feeds on demand. It only fetches the outlets on its allowlist, caches each feed for two minutes and stores nothing about you. The free plan is far more than one person needs.

```bash
cd worker
npx wrangler login      # opens Cloudflare in the browser; a free account is enough
npx wrangler deploy     # prints the address, e.g. https://newsroom-proxy.<name>.workers.dev
```

You do not need this. If you set one up anyway, paste that address (only the `https://…workers.dev` address, nothing else) into **Einstellungen › Erweitert › Eigener Feed-Proxy**, or save it as the repository variable `PROXY_URL` so every build has it. Anything that is not such an address is ignored, and if the proxy fails the app falls back to the copies.

The same run keeps `feeds/archive.json`, the headlines (no teasers) of the last seven days, which the search uses. Each run starts from the archive that is online and adds the new headlines.

GitHub pauses scheduled runs in repositories with no activity for 60 days. If the feeds stop updating, open the Actions tab and re-enable the workflow.

## Logo

The icon in use is `design/logo/d-glas.svg` (a frosted glass sheet of headlines over a red live dot). Older drafts are in the same folder. `public/icon.svg` is the one in use; after changing it, run `npm run icons` (needs Google Chrome and ImageMagick) to render the PNG icons.

## Adding or changing a source

Edit `src/sources.ts`, then add the feed's host to `ALLOWED_HOSTS` in `worker/src/index.ts` and deploy the worker again. A test checks that the two lists match.

## Development

```bash
npm install
npm run dev     # local server
npm test        # unit tests
npm run build   # production build in dist/
```

Every push to `main` builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## Content, copyright and terms

The app is public, so it only shows what a link list needs and leaves the journalism with the outlets:

- Headlines, the outlet's own short teaser (cut to 240 characters), time and a link to the original article. No full article text, no photos, no videos, for every outlet including the Tagesschau.
- Outlet names appear as plain text. The app uses no outlet logos, brand colours or other branding, and its icon is its own.
- The feed copies under `feeds/` hold only those fields for each item, with the outlet named as the source and a note that all rights stay with it.
- The Tagesschau API is for private, non-commercial use and asks for at most 60 calls an hour; the app refreshes it at most every four minutes.
- AP closed its own RSS feeds in 2024; the app reads AP's verified Flipboard account instead.
- Front line: [VIINA](https://github.com/zhukovyuri/VIINA) (Zhukov, University of Michigan), territorial control by populated place, Open Database License. The deploy job turns it into a coarse grid (`feeds/front.json`, ODbL as well) at most twice a day; place coordinates in `scripts/data/ua-places.csv` come from GeoNames (CC BY 4.0) via VIINA. DeepStateMap and ISW maps are only linked: their terms do not allow redrawing them.
- Polls: [dawum.de](https://dawum.de/), Open Database License; `feeds/polls.json` is a summary of it, credited in the app.
- The globe uses Natural Earth map data (public domain) via `world-atlas`.
- Weather data: [Open-Meteo.com](https://open-meteo.com/) under CC BY 4.0, credited in the app.

The repository holds code only, never fetched articles.
