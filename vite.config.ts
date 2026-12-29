/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// Served by GitHub Pages at https://technosrijan.github.io/fretlab/.
export default defineConfig({
  base: '/fretlab/',
  plugins: [
    preact(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/*.png', 'samples/**/*.mp3'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3,webmanifest}'],
        globIgnores: ['**/splash/**', 'legacy/**'],   // iOS reads launch images once, at Add to Home Screen
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\/legacy\//],   // the goodbye page for the retired ChordLab, not this app
        cleanupOutdatedCaches: true,
      },
      manifest: {
        name: 'FretLab',
        short_name: 'FretLab',
        description: 'Ear, fretboard and harmony trainer for guitarists',
        start_url: './', scope: './', id: '/fretlab/', display: 'standalone', orientation: 'portrait',
        background_color: '#15111f', theme_color: '#15111f',
        categories: ['music', 'education'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
