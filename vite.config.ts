import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { compression } from 'vite-plugin-compression2';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    compression({ algorithms: ['brotliCompress'], threshold: 1024 }),
  ],
  server: {
    host: '127.0.0.1',
    port: 5191,
    strictPort: true,
    watch: { ignored: ['**/modules/geometry/**'] },
  },
  build: { target: 'ES2022', cssTarget: 'chrome120', sourcemap: true },
});
