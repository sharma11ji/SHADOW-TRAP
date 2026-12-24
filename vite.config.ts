import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({command}) => {
  const base =
    process.env.VITE_BASE_PATH ??
    (command === 'build' ? '/shadow-trap-game/' : '/');

  let appVersion = '1.0.0';
  try {
    const pkgRaw = fs.readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf8');
    const pkg = JSON.parse(pkgRaw) as { version?: string };
    if (pkg.version && pkg.version !== '0.0.0') {
      appVersion = pkg.version;
    }
  } catch {
    // Fallback to default version
  }

  const buildTimeIso = new Date().toISOString();
  const gitSha = (process.env.GITHUB_SHA || process.env.BUILD_ID || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
  const buildStamp = buildTimeIso.replace(/[-:TZ.]/g, '').slice(0, 14);
  const buildId = command === 'build'
    ? (gitSha ? `${appVersion}-${gitSha}-${buildStamp}` : `${appVersion}-${buildStamp}`)
    : `${appVersion}-dev`;

  return {
    base,
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __APP_BUILD_ID__: JSON.stringify(buildId),
      __APP_BASE_PATH__: JSON.stringify(base),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: base,
          name: 'SHADOW TRAP',
          short_name: 'SHADOW TRAP',
          description:
            'Escape 5 mysterious worlds and 50 treacherous levels while outrunning your own deadly Shadow Copy in a 2D atmospheric cartoon platformer.',
          theme_color: '#09090F',
          background_color: '#09090F',
          display: 'standalone',
          orientation: 'landscape',
          start_url: base,
          scope: base,
          categories: ['games', 'action'],
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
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
          cacheId: 'shadow-trap',
          skipWaiting: false,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/version.json', '**/404.html', '**/property-intelligence.html'],
          ignoreURLParametersMatching: [/^utm_/, /^fbclid$/],
          // Online-only game: never serve fake offline fallback or cache auth/player/version data
          navigateFallback: null,
          runtimeCaching: [
            {
              urlPattern: /\/version\.json(\?.*)?$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /\/manifest\.webmanifest(\?.*)?$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /\/(api|ws)(\/|$)/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'shadow-trap-google-fonts-stylesheets',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'shadow-trap-google-fonts-webfonts',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Copies src/assets into dist/, emits version.json for live update detection,
      // and adds SPA 404.html + .nojekyll for clean GitHub Pages hosting.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          if (fs.existsSync(distDir)) {
            const versionManifest = {
              app: 'SHADOW TRAP',
              version: appVersion,
              buildId,
              buildTime: buildTimeIso,
              basePath: base,
            };
            fs.writeFileSync(
              path.resolve(distDir, 'version.json'),
              JSON.stringify(versionManifest, null, 2),
              'utf8',
            );
          }
          const distIndex = path.resolve(distDir, 'index.html');
          if (fs.existsSync(distIndex)) {
            fs.copyFileSync(distIndex, path.resolve(distDir, '404.html'));
            fs.writeFileSync(path.resolve(distDir, '.nojekyll'), '');
          }
        },
      },
    ],
    build: {
      chunkSizeWarningLimit: 700,
      rolldownOptions: {
        input: {
          main: path.resolve(import.meta.dirname, 'index.html'),
          propertyIntelligence: path.resolve(import.meta.dirname, 'property-intelligence.html'),
        },
        output: {
          codeSplitting: {
            groups: [
              { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
              { name: 'firebase-vendor', test: /node_modules[\\/](firebase|@firebase)[\\/]/, priority: 25 },
              { name: 'ui-vendor', test: /node_modules[\\/](lucide-react|motion|framer-motion)[\\/]/, priority: 20 },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true as const,
    },
  };
});
