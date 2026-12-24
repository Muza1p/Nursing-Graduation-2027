import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      {
        name: 'safe-vite-client-ws-send',
        transform(code, id) {
          if (id.includes('vite/dist/client/client.mjs')) {
            return code.replace(
              'ws.send(JSON.stringify(data))',
              'ws?.send?.(JSON.stringify(data))'
            );
          }
        },
      },
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/',
          name: 'معهد التمريض — دفعة التمريض 2027',
          short_name: 'تخرج التمريض',
          description: 'المنصة الطلابية لحفلة السكراب وحفل التخرج لمعهد التمريض — دفعة التمريض 2027.',
          theme_color: '#090B10',
          background_color: '#090B10',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          dir: 'rtl',
          lang: 'ar',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          importScripts:['/offline-pdf.js'],maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          cleanupOutdatedCaches: true,globPatterns:['**/*.{js,css,html,svg,png,woff2}','notes/*.json','feed/*.jpg'],
          clientsClaim: true,
          globIgnores: ['**/AdminDashboard-*.js','**/AiTrendsStudioPage-*.js','**/GraduationStudio-*.js','**/MusicLibraryPage-*.js','**/GraduateDashboard-*.js','**/aistudio/**'],
          skipWaiting: true,
          navigateFallbackDenylist: [/^\/__\/auth/],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
