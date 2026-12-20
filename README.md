# Newsroom

A calm, ad-free news reader for iPhone, built as a Progressive Web App and hosted on GitHub Pages. It merges trusted newsrooms from Germany, Europe and the world into one feed. There is no account and no database: settings stay on your device.

**App:** https://peckmanger.github.io/newsroom/

## Features

- **Top-News:** the most important stories right now: breaking news, the Tagesschau's top stories and stories that several outlets cover.
- **Feed:** all chosen outlets in one list, newest first. The same story from several outlets is grouped ("Auch bei …").
- **Outlet tabs** along the top. Choose and order them in the settings.
- **Eilmeldungen:** Tagesschau breaking news plus stories several outlets are covering right now.
- **Vorschau:** tap a story for its headline, the outlet's own short teaser and a link to the full article on the outlet's site. Swipe from the left edge to go back.
- **Wetter:** a forecast card at the top of Top-News and a full forecast (now, 24 hours, 7 days) with animated symbols. Tagesschau weather reports appear there as links instead of in the feed.
- **Gespeichert:** bookmarks that work offline.
- **Einstellungen:** sources for the feed and the tabs, a football and sport filter, your own muted words, a Bundesland for Tagesschau regional news, light or dark design, text size, export and import of all settings.
- **Offline:** the last loaded headlines stay visible without a connection.
- **Updates:** after each deploy the app shows "Neue Version verfügbar – Neu laden".
- German and English sources only.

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
- Weather data: [Open-Meteo.com](https://open-meteo.com/) under CC BY 4.0, credited in the app.

The repository holds code only, never fetched articles.
