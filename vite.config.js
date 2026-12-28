import { defineConfig } from 'vite';
import { movementServer } from './tools/movement-server.mjs';
export default defineConfig(({mode}) => ({
  // Keep the /walking/ alias as a distinct HTML entry in the static build.
  resolve: { preserveSymlinks: true },
  plugins: [movementServer()],
  server: { watch: { ignored: ['**/artifacts/walking/movements/**'] } },
  build: mode === 'coaster'
    ? { outDir: 'dist-coaster', rollupOptions: { input: 'coaster/index.html' } }
    : { rollupOptions: { input: { controllers: 'engine-sandbox/index.html', sandbox: 'index.html', walking: 'walking/index.html', parkour: 'parkour/index.html', crowd: 'crowd/index.html' } } },
}));
