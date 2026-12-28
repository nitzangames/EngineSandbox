// The public site opens on the controller picker. Keep the development
// homepage at / and its equivalent production entry at /walking/.
import { build } from 'vite';
import { cp, rename, rmdir } from 'node:fs/promises';
import { join } from 'node:path';

const outDir = 'dist-site';
await build({ base: '/engine-sandbox/', build: { outDir, copyPublicDir: false } });
await rename(join(outDir, 'engine-sandbox/index.html'), join(outDir, 'index.html'));
await rmdir(join(outDir, 'engine-sandbox'));
await cp('public', outDir, {
  recursive: true,
  // Character cards have both PNG masters and optimized WebP images.
  filter: path => !path.endsWith('.DS_Store') &&
    !(path.startsWith(join('public', 'characters', 'cards')) && path.endsWith('.png')),
});
