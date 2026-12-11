/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const isolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'logo.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Travel Ledger',
        short_name: 'Ledger',
        description: 'Travel currency converter and expense tracker that works offline.',
        theme_color: '#101827',
        background_color: '#101827',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,ico,woff2}'],
        // The receipt scanner (~7 MB on a device) is cached on first use / "Get ready for offline"
        // instead of being precached for everyone; each device only needs one of the three cores.
        globIgnores: ['ocr/**'],
        navigateFallback: '/index.html',
        // Exchange rates are cached by the app itself in IndexedDB, never by the service worker,
        // so a stale HTTP cache can never be mistaken for a live rate.
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/ocr/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'ocr-assets',
              expiration: { maxEntries: 12 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // On-device voice: the pinned transformers.js build and its WebAssembly runtime.
            // Fetched only after the person downloads the voice model; the model files themselves
            // are cached by transformers.js ("transformers-cache").
            urlPattern: ({ url }) =>
              url.origin === 'https://cdn.jsdelivr.net' && /^\/npm\/(@huggingface\/transformers|onnxruntime-web)@/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'voice-runtime',
              expiration: { maxEntries: 10 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // Same headers as vercel.json: cross-origin isolation lets the on-device voice model use
  // several CPU threads (about twice as fast).
  server: { headers: isolation },
  preview: { headers: isolation },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})
