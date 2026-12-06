import { defineConfig, configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      // Shared data-studio contract corpus only; the production Vite server is unchanged.
      allow: [__dirname, path.resolve(__dirname, '../../../Backend/Servers/zig-server-v2/tests/fixtures/data_studio')],
    },
  },
  resolve: {
    // Test-only opt-in for Windows environments where native realpath is unavailable.
    preserveSymlinks: process.env.UO_TEST_PRESERVE_SYMLINKS === '1',
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@components': path.resolve(__dirname, './src/components'),
      '@services': path.resolve(__dirname, './src/services'),
      '@types': path.resolve(__dirname, './src/types'),
      '@utils': path.resolve(__dirname, './src/utils'),
      '@hooks': path.resolve(__dirname, './src/hooks'),
      '@config': path.resolve(__dirname, './src/config'),
      '@contexts': path.resolve(__dirname, './src/contexts'),
    },
  },
  test: {
    server: {
      deps: { inline: ['@mui/x-data-grid'] },
    },
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    environment: 'jsdom',
    // The editor uses the native Node runner; npm test runs it after Vitest.
    exclude: [...configDefaults.exclude, 'tests/architecture-*.test.mjs'],
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
})
