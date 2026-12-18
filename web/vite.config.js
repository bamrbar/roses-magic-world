import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // works from any folder or host (GitHub Pages, Netlify, itch.io)
  server: { fs: { allow: ['..'] }, host: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
