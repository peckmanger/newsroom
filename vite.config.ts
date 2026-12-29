import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { checkValue, masterKey } from './src/crypto.ts';

// GitHub Pages serves the app from /newsroom/.
const base = process.env.BASE_PATH ?? '/newsroom/';

// Access code (repository secret ACCESS_CODE). Only a check value ends up in the app (see src/crypto.ts).
const code = (process.env.ACCESS_CODE ?? '').trim();
const accessCheck = code ? await checkValue(await masterKey(code)) : '';

export default defineConfig({
  base,
  define: { 'import.meta.env.VITE_ACCESS_CHECK': JSON.stringify(accessCheck) },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg', 'apple-touch-icon.png', 'robots.txt'],
      manifest: {
        name: 'Newsroom',
        short_name: 'Newsroom',
        description: 'Nachrichten aus Deutschland, Europa und der Welt in einem ruhigen Feed.',
        lang: 'de',
        theme_color: '#F3F4F5',
        background_color: '#F3F4F5',
        display: 'standalone',
        id: base,
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon-monochrome-512.png', sizes: '512x512', type: 'image/png', purpose: 'monochrome' }
        ]
      },
      workbox: {
        navigateFallback: 'index.html',
        globPatterns: ['**/*.{js,css,html,woff2}', 'assets/*.svg'],
        runtimeCaching: [
          {
            // Feeds: try the network first, fall back to the last copy when offline.
            urlPattern: ({ url }) => url.pathname.includes('/api2u/') || url.pathname.includes('/feeds/') || url.searchParams.has('url'),
            handler: 'NetworkFirst',
            options: { cacheName: 'feeds', networkTimeoutSeconds: 8, expiration: { maxEntries: 140, maxAgeSeconds: 60 * 60 * 24 * 2 } }
          },
          {
            urlPattern: ({ request }) => request.destination === 'image',
            handler: 'CacheFirst',
            options: { cacheName: 'images', expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 3 } }
          }
        ]
      }
    })
  ],
  test: { environment: 'node' }
} as any);
