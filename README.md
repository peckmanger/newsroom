# Newsroom

A calm, ad-free news reader for iPhone, built as a Progressive Web App and hosted on GitHub Pages. It merges trusted newsrooms from Germany, Europe and the world into one feed. There is no account and no database: settings stay on your device.

**App:** https://peckmanger.github.io/newsroom/

## Features (v1)

- **Feed:** all chosen outlets in one list, newest first. The same story from several outlets is grouped ("Auch bei …").
- **Outlet tabs** along the top. Choose and order them in the settings.
- **Eilmeldungen:** Tagesschau breaking news plus stories several outlets are covering right now.
- **Reader:** full Tagesschau articles inside the app. Other outlets show their summary and a link to the full article.
- **Gespeichert:** bookmarks that work offline.
- **Einstellungen:** sources for the feed and the tabs, light or dark design, text size, export and import of all settings.
- German and English sources only.

## Install on the iPhone

1. Open the app address in Safari.
2. Tap Share, then **Zum Home-Bildschirm**.
3. Always open it from the Home Screen. Safari and the installed app keep separate settings.

Use **Einstellungen › Daten › Exportieren** now and then as a backup. iOS can clear data of web apps that are not used for a while.

## Feed proxy

Most news sites do not let a web page read their feeds directly (CORS). A tiny Cloudflare Worker in `worker/` fetches the feeds for the app. It only fetches the outlets on its allowlist, caches each feed for two minutes and stores nothing about you. The free plan (100,000 requests a day) is far more than one person needs.

One-time setup:

```bash
cd worker
npx wrangler login      # opens Cloudflare in the browser; a free account is enough
npx wrangler deploy     # prints the address, e.g. https://newsroom-proxy.<name>.workers.dev
```

Then either paste that address into **Einstellungen › Daten › Feed-Proxy** in the app, or save it as the repository variable `PROXY_URL` (Settings › Secrets and variables › Actions › Variables) so every build has it.

Tagesschau may work without the proxy. Everything else needs it.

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

## Content and terms

The app is for private, non-commercial use. The Tagesschau API allows that, but not republishing, and asks for at most 60 calls an hour; the app refreshes a source at most every two minutes. The repository holds code only, never fetched articles.
