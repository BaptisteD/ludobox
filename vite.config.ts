import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';
import { fontPreload } from './vite/fontPreload';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  plugins: [
    react(),
    // The two latin subsets paint the first screen; latin-ext loads on demand.
    fontPreload(['baloo2-latin.woff2', 'hanken-latin.woff2']),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Ludobox',
        short_name: 'Ludobox',
        description: 'Journal personnel de parties de jeux de société.',
        lang: 'fr',
        theme_color: '#C43355',
        background_color: '#FDF3E3',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        // Don't serve the SPA shell for static-asset navigations (a top-level
        // path that looks like a file with an extension, e.g. /favicon.svg).
        navigateFallbackDenylist: [/^\/[^/?]+\.[^/]+$/],
      },
      devOptions: {
        enabled: true,
      },
    }),
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: true,
    // Playwright owns the e2e/ directory; keep Vitest out of it. `.claude/`
    // may hold git worktrees of this repo (the Claude app's), whose copies of
    // the suite must not run from here.
    exclude: ['e2e/**', 'node_modules/**', 'dist/**', '.claude/**'],
  },
});
