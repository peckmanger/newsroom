# Newsroom

A calm, ad-free news reader for iPhone, Android and desktop, built as a Progressive Web App and hosted on GitHub Pages. It merges trusted newsrooms from Germany, Europe and the world into one feed. There is no account and no database: settings stay on your device.

**App:** https://peckmanger.github.io/newsroom/

## Features

- **Top-News:** on the phone the page opens with the Tagesschau homepage's top stories in the editors' order, each with picture, teaser and the other outlets' versions. Below them come a wide Weltlage button to the globe, the favourite outlets (if any are chosen), the sections (Konflikte & Kriege, Umfragen, Energie, Bahn) and the remaining top stories, which can be switched between Alle, Deutschland, Europa and International (sorted by the countries a story mentions).
- **Lieblingsquellen:** up to three outlets, chosen in the settings. They come first in the feed's outlet tabs, and each has its own page, opened from a button on Top-News.
- **Globus:** a side view (globe button in the header of Top-News, and the wide Weltlage button below the Tagesschau stories) with dots where the last 24 hours' stories happen. Turn it with a finger, tap a dot for its headlines.
- **Konflikte & Kriege:** a globe with the current wars and conflicts and a list below it. Each has its own page: map, short background, deaths a month, who fights whom, top stories and links. Ukraine keeps its front line (VIINA data, updated daily); Sudan, Yemen, Myanmar and the Sahel have maps of who holds which town; the others show where people were killed. The list updates itself (see below), and single conflicts can be hidden on their page or in the settings.
- **Umfragen:** own charts of the poll average and the single polls for the Bundestag and every Landtag (DAWUM data).
- **Suche:** headlines of all sources from the last seven days (search button in the header).
- **Mehrere Perspektiven:** the preview lists how other outlets report the same story.
- **Themen:** Politik, Wirtschaft, Tech, Wissen, Kultur and Sport as filters in the feed; choose which ones in the settings.
- **Sprachen:** German, English or both.
- **Feed:** all chosen outlets in one list, newest first. The same story is grouped into one card ("Auch bei …"), also across German and English, and does not appear again on its own.
- **Outlet tabs** along the top. Choose and order them in the settings.
- **Eilmeldungen:** breaking news of the last 24 hours (Tagesschau and SZ alerts, remembered on the device even after the outlets drop the flag), plus the day's big stories that at least three outlets cover.
- **Vorschau:** tap a story for its headline, the outlet's own short teaser and a link to the full article on the outlet's site. Swipe from the left edge to go back.
- **Sport:** an own tab with a button for each sport (football, ice hockey, handball, basketball, ski jumping, biathlon, alpine and cross-country skiing), ordered by season, by what is on and by your favourites. Games, tables and statistics of 13 leagues; races, podiums and calendars of four World Cups; the four hills of the Vierschanzentournee as 3D models. Special events (tournament, World Championships, Olympics) show only while they run. Teams, leagues and nations can be favourites. News is combined or split into Deutschland and International. The sport filter in the settings does not apply here.
- **Wetter:** off by default, switched on in the settings. A forecast card on Top-News and a full forecast (now, 24 hours, 7 days) with animated symbols. Tagesschau weather reports appear there as links instead of in the feed.
- **Gespeichert:** bookmarks that work offline (bookmark button in the header of Top-News, Feed and Sport; in the sidebar on the desktop).
- **Einstellungen:** sources for the feed and the tabs, conflicts to hide, a football and sport filter, your own muted words, a Bundesland for Tagesschau regional news, light or dark design, text size, export and import of all settings.
- **Offline:** the last loaded headlines stay visible without a connection.
- **Updates:** after each deploy the app shows "Neue Version verfügbar – Neu laden".
- German and English sources only.

## Desktop

From 1024px width the app shows a sidebar (tabs, sections, sources), the list and the article side by side.
Section pages open in the article column. Conflicts, the globe and the Tagesschau top stories also use the list column
for their stories; the globe's list follows the chosen country or the part in sight. The search (⌘K / Ctrl K) opens in the list column. Below that width the phone
layout is used. See `src/wide.ts`, `src/components/Sidebar.tsx` and the "Desktop" part of `src/styles.css`.

The look is plain: grey page, white panels, one copper accent, and colour only where it means something (breaking news, parties, map markers, sports). The colours are the variables at the top of `src/styles.css`, for light and dark. The typeface is Libre Franklin (SIL Open Font License), served by the app itself through `@fontsource-variable/libre-franklin`.

## Access code

The news copies are encrypted with an access code, and the app asks for it once per device.

1. On GitHub, open the repository's **Settings › Secrets and variables › Actions**.
2. Create or edit the secret `ACCESS_CODE`. Use four or five random words: anyone can download the encrypted files and try codes, and only a long code makes that hopeless. Upper and lower case do not matter.
3. Start **Actions › Deploy to GitHub Pages › Run workflow**, or wait for the next hourly run. After a change every device asks for the new code, and the search archive starts again from empty.

Without the secret the deploy stops, so readable copies are never published by accident.

What the code protects: the feed copies and the search archive (`feeds/*.enc`, AES-256-GCM, key made from the code with PBKDF2). The app holds only a check value that opens nothing. What stays public: this repository, the app's own code, and the open data (polls, front line, conflicts, energy, rail, symbol pictures). Keep the code to yourself: the Tagesschau and other terms allow private use, not publication.

## First start

On the very first visit in a browser the app shows an install page before it asks for the access code: a direct
**Installieren** button where the browser offers one (Chrome, Edge), otherwise the steps for that device. Safari does not
let a web page open its install dialog. The page does not come back after **Im Browser weiter**, in the installed app, or
on devices that already hold a key. See `src/install.ts` and `src/components/Install.tsx`.

## Install on the iPhone

1. Open the app address in Safari.
2. Tap Share (on newer iOS versions inside the menu next to the address), then **Zum Home-Bildschirm** and **Hinzufügen**.
3. Always open it from the Home Screen. Safari and the installed app keep separate settings.

Use **Einstellungen › Daten › Exportieren** now and then as a backup. iOS can clear data of web apps that are not used for a while.

## Install on Android

1. Open the app's address in Chrome.
2. Tap **Installieren** at the bottom of the app's settings, or Chrome's three-dot menu, then **Zum Startbildschirm hinzufügen** and **Installieren**.

The back gesture closes the open article or section page first, and leaves the app only from a list. Tablets from 1024px width show the desktop layout.

## How the feeds are loaded

Most news sites do not let a web page read their feeds directly (CORS). The app gets around that in two ways:

1. **Feed copies on GitHub Pages (default, no setup).** Every deploy, and a scheduled run every hour, fetches all RSS feeds and publishes them, encrypted with the access code, next to the app under `feeds/`. GitHub often starts scheduled runs late or skips some, so these copies can be a few hours old. The Tagesschau is always read live from its API. The same step lists any feed that cannot be reached as a warning on the run, and the CI on pull requests does the same.
2. **Your own feed proxy (optional, live).** A tiny Cloudflare Worker in `worker/` fetches feeds on demand. It only fetches the outlets on its allowlist, caches each feed for two minutes and stores nothing about you. The free plan is far more than one person needs.

```bash
cd worker
npx wrangler login      # opens Cloudflare in the browser; a free account is enough
npx wrangler deploy     # prints the address, e.g. https://newsroom-proxy.<name>.workers.dev
```

You do not need this. If you set one up anyway, paste that address (only the `https://…workers.dev` address, nothing else) into **Einstellungen › Erweitert › Eigener Feed-Proxy**, or save it as the repository variable `PROXY_URL` so every build has it. Anything that is not such an address is ignored, and if the proxy fails the app falls back to the copies.

The same run keeps `feeds/archive.json.enc`, the headlines (no teasers) of the last seven days, which the search uses. Each run starts from the archive that is online and adds the new headlines.

For the Sport tab the run also builds `feeds/sports.json` (`scripts/fetch-sports.mjs`; no keys needed). It reads whole seasons from OpenLigaDB, podiums from the World Cup season pages on Wikipedia, and start times, top tens, handball and basketball from TheSportsDB, whose free access allows 30 requests a minute: each run therefore reads only the most urgent rounds and keeps the rest in `feeds/sports-cache.json`. The very first run starts from `scripts/data/sports-seed.json`. While a football or ice hockey game is on, the app asks OpenLigaDB itself once a minute. New seasons need the dates in `EVENTS` and `TOUR` (`src/sports.ts`) and the leagues' zones and rounds in `src/liga.ts` checked. The terrain of the four hills in `src/data/` was made once with `scripts/build-sport-maps.py`.

For Konflikte & Kriege it builds `feeds/conflicts.json` and one `feeds/conflict-<id>.json` each (`scripts/fetch-conflicts.mjs`):

- **Events:** the monthly files of UCDP Candidate Events, no key needed. The run finds the newest one itself and keeps the last twelve in the Actions cache. They come out about a month late.
- **News:** the headline archive of the same run. A conflict on the list counts as reported when at least three headlines from two outlets name it with a word of war. Two states that are on no list are added when six headlines from four outlets report an armed attack between them. The file holds only counts and dates, no headlines.
- **What is shown:** fighting between states with at least 25 deaths in the last five months, other conflicts with at least 100, and those in the news in that time. After five months (`KEEP_DAYS`) without either, a conflict disappears. Gang and cartel violence in countries without a listed conflict does not count.
- **Check:** each run compares the result with Wikipedia's list of ongoing armed conflicts and names larger ones that are missing.

German names, backgrounds and map sections are in `src/conflictlist.ts`. Conflicts missing there get a name from their countries. The backgrounds are fixed texts and need a look now and then.

GitHub pauses scheduled runs in repositories with no activity for 60 days. If the feeds stop updating, open the Actions tab and re-enable the workflow.

## Logo

The icon in use is `design/logo/e-glas-adaptiv.svg` (a frosted glass sheet of headlines over a red live dot). iOS has no documented way for a web app to supply a dark icon and darkens the picture's background itself, so every shape is a mid-tone that reads on white and on black. `e-glas-mono.svg` is the one-colour version for Android themed icons. Older drafts are in the same folder. `public/icon.svg` is the one in use; after changing it, run `npm run icons` (needs Google Chrome and ImageMagick) to render the PNG icons.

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

The app is for private, non-commercial use. It shows what a link list needs and leaves the journalism with the outlets:

- Headlines, the outlet's own short teaser (cut to 240 characters), time and a link to the original article. No full article text, photos or videos, with one exception: Tagesschau articles show their text, pictures and videos, loaded from the Tagesschau API on the device when opened and never copied.
- Stories without a picture show one from Wikimedia Commons if their headline names a person, institution, place or thing in the catalogue (public domain, CC0, CC BY, CC BY-SA or OGL), copied at build time and labelled with author, licence and links. The catalogue is `scripts/data/symbols.json`, the matching is in `src/symbols.ts`. Sport stories use the app's own drawings. A country gets its parliament, only for stories about its politics. General topics get no picture, nor do stories about violence, crime or accidents. The label ("Symbolbild", for people "Archivbild"), author, licence and links are on the article page.
- Outlet names appear as plain text. The app uses no outlet logos, brand colours or other branding, and its icon is its own.
- The feed copies under `feeds/` hold only those fields for each item, with the outlet named as the source and a note that all rights stay with it.
- The Tagesschau API is for private, non-commercial use and asks for at most 60 calls an hour; the app refreshes it at most every four minutes.
- AP closed its own RSS feeds in 2024; the app reads AP's verified Flipboard account instead.
- Front line: [VIINA](https://github.com/zhukovyuri/VIINA) (Zhukov, University of Michigan), territorial control by populated place, Open Database License. The deploy job turns it into a coarse grid (`feeds/front.json`, ODbL as well) at most twice a day; place coordinates in `scripts/data/ua-places.csv` come from GeoNames (CC BY 4.0) via VIINA. DeepStateMap and ISW maps are only linked: their terms do not allow redrawing them.
- Conflicts: [UCDP Candidate Events Dataset](https://ucdp.uu.se/), Uppsala University, CC BY 4.0; `feeds/conflicts.json` is a summary of it. Maps of control: the war map modules of the English [Wikipedia](https://en.wikipedia.org/), CC BY-SA 4.0, and so are the areas drawn from them. A map last edited more than five months ago is not shown.
- Polls: [dawum.de](https://dawum.de/), Open Database License; `feeds/polls.json` is a summary of it, credited in the app.
- The globe uses Natural Earth map data (public domain) via `world-atlas`.
- Football and ice hockey: [OpenLigaDB](https://www.openligadb.de/), Open Database License. Winter sports: World Cup pages of the English [Wikipedia](https://en.wikipedia.org/), CC BY-SA 4.0, and [TheSportsDB](https://www.thesportsdb.com/), which also has handball and basketball. All three are kept by volunteers. Teams appear with letters in their colours, never with crests.
- Terrain around the four hills: see `scripts/build-sport-maps.py` for the elevation data.
- Weather data: [Open-Meteo.com](https://open-meteo.com/) under CC BY 4.0, credited in the app.

The repository holds code only, never fetched articles.
