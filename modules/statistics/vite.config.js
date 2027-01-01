import { defineConfig } from 'vite';
import { compression } from 'vite-plugin-compression2';

export default defineConfig({
  base: process.env.ZENITHMATH_GITHUB_PAGES === 'true'
    ? '/zenithmath/statistics-app/'
    : '/statistics-app/',
  plugins: [compression({ algorithms: ['brotliCompress'], threshold: 1024 })],
  server: {
    host: '127.0.0.1',
    strictPort: true,
  },
  build: {
    outDir: '../../public/statistics-app',
    emptyOutDir: true,
    target: 'ES2022',
    cssTarget: 'chrome120',
    sourcemap: true,
  },
});
