import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: path.resolve(__dirname),
  publicDir: path.resolve(__dirname, 'public'),
  build: {
    outDir: 'dist',
    emptyOutDir: true
  },
  server: {
    port: 4200,
    fs: {
      allow: [
        path.resolve(__dirname),
        path.resolve(__dirname, '..'),
        path.resolve(__dirname, '../..')
      ]
    }
  },
  resolve: {
    alias: {
      '@ackplus/react-tanstack-data-table': path.resolve(__dirname, '../../packages/react-tanstack-data-table/src/index.ts'
      ),
      '@ackplus/mui-tanstack-data-grid': path.resolve(__dirname, '../../packages/mui-tanstack-data-grid/src/index.ts')
    }
  },
  // Two TanStack Table majors live side by side: the legacy v1 grid (aliased to its src) needs v8,
  // the 2.x grid and this app need v9. Dev pre-bundling keys deps by name, so it served ONE copy to
  // both ("does not provide an export named 'getFilteredRowModel'"). Unbundled, each import resolves
  // from its own package's node_modules, as the production build already does.
  // Its CommonJS dependency still needs pre-bundling (Vite's nested-include syntax).
  optimizeDeps: {
    exclude: ['@tanstack/react-table'],
    include: ['@tanstack/react-table > use-sync-external-store/shim/with-selector'],
  },
  plugins: [react()]
});
