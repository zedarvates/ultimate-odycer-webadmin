import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'node:url'
import { NOTICE_INDEX, thirdPartyNotices } from './scripts/third-party-notices'
// @ts-expect-error -- validateur de catalogue partagé avec le script Node
import { publicAddonCatalog } from './scripts/public-addon-catalog.mjs'

const projectRoot = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react(), publicAddonCatalog(projectRoot), thirdPartyNotices()],
  resolve: {
    // Dependency junctions keep their workspace path in managed Windows builds.
    preserveSymlinks: true,
    alias: {
      '@': path.resolve(projectRoot, './src'),
      '@components': path.resolve(projectRoot, './src/components'),
      '@services': path.resolve(projectRoot, './src/services'),
      '@types': path.resolve(projectRoot, './src/types'),
      '@utils': path.resolve(projectRoot, './src/utils'),
      '@hooks': path.resolve(projectRoot, './src/hooks'),
      '@config': path.resolve(projectRoot, './src/config'),
      '@contexts': path.resolve(projectRoot, './src/contexts'),
    },
  },
  server: {
    // `server.port` l'emporte sur toute variable d'environnement. Respecter
    // PORT permet aux previews et conteneurs d'assigner un port libre, avec
    // 5174 comme port canonique du WebAdmin en developpement local.
    port: Number(process.env.PORT) || 5174,
    host: true,
    proxy: {
      '/api': {
        // Le backend attend le préfixe /api tel quel (api.zig le strippe lui-même) :
        // ne PAS le réécrire ici, sinon toutes les réponses dev sont le fallback SPA.
        // Ne pas réutiliser VITE_API_URL ici : cette variable est injectée
        // dans le bundle navigateur (souvent `/api` pour rester same-origin),
        // alors que le proxy exige obligatoirement une URL absolue.
        target: process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8082',
        changeOrigin: true,
      },
      '/ws': {
        target: process.env.VITE_WS_URL || 'ws://localhost:8082',
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    license: { fileName: NOTICE_INDEX },
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'mui-vendor': ['@mui/material', '@mui/icons-material', '@emotion/react', '@emotion/styled'],
          'query-vendor': ['@tanstack/react-query'],
        },
      },
    },
  },
})
