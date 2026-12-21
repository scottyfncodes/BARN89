import { defineConfig } from 'vite';
import { serviceWorker } from './scripts/sw-plugin.mjs';

export default defineConfig({
  base: './',
  build: { target: 'es2019', assetsInlineLimit: 0 },
  plugins: [serviceWorker()],
});
