import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

// The oldest iPhone and iPad software supported is iOS 17.
const target = ['safari17', 'ios17', 'chrome120', 'edge120', 'firefox121'];

// `--mode page` builds everything into one HTML file (tools/page.mjs), for a host that serves a single page.
export default defineConfig(({ mode }) => ({
  root: fileURLToPath(new URL('.', import.meta.url)),
  // relative paths, so the built game works from any folder of a host
  base: './',
  ...mode === 'page' && { publicDir: false, resolve: { alias: [{ find: './spawn.ts', replacement: './spawn.inline.ts' }] } },
  plugins: [
    react(),
    VitePWA({
      disable: mode === 'page',
      registerType: 'prompt',
      manifest: {
        name: 'Birth of the Federation', short_name: 'Federation', description: 'Turn-based space strategy. A private fan game.',
        display: 'standalone', background_color: '#040816', theme_color: '#040816', start_url: './', scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        // everything the game needs, so it plays with no connection
        globPatterns: ['**/*.{js,css,html,webp,png,webmanifest}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024
      }
    })
  ],
  build: mode === 'page'
    ? { target, assetsInlineLimit: () => true, outDir: 'dist-page', cssCodeSplit: false, chunkSizeWarningLimit: 16000, rolldownOptions: { output: { inlineDynamicImports: true } } }
    : { target, assetsInlineLimit: 0, outDir: 'dist', chunkSizeWarningLimit: 4000 },
  worker: { format: 'es' },
  server: { fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))] } }
}));
