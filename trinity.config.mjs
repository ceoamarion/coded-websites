import { defineConfig } from 'vite';
export default defineConfig({
  root: 'public/trinity',
  base: '/coded-websites/trinity/',
  publicDir: false,
  build: { outDir: '../../dist/trinity', emptyOutDir: true },
});
