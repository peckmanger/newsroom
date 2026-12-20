import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { pbkdf2Sync } from 'node:crypto';

// GitHub Pages serves the app from /newsroom/.
const base = process.env.BASE_PATH ?? '/newsroom/';

// Optional access code (repository secret ACCESS_CODE). Only a salted, slow hash ends up in the app;
// src/gate.ts must use the same salt and iterations.
const code = (process.env.ACCESS_CODE ?? '').trim().toLowerCase();
const accessHash = code ? pbkdf2Sync(code, 'newsroom-access-v1', 210000, 32, 'sha256').toString('hex') : '';

export default defineConfig({
  base,
  define: { 'import.meta.env.VITE_ACCESS_HASH': JSON.stringify(accessHash) },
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
        theme_color: '#FFFFFF',
        background_color: '#FFFFFF',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            // Feeds: try the network first, fall back to the last copy when offline.
            urlPattern: ({ url }) => url.pathname.includes('/api2u/') || url.pathname.includes('/feeds/') || url.searchParams.has('url'),
            handler: 'NetworkFirst',
            options: { cacheName: 'feeds', networkTimeoutSeconds: 8, expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 2 } }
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
