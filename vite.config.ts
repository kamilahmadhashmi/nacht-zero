import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/')) return 'three-core';
          if (id.includes('node_modules/n8ao') || id.includes('node_modules/postprocessing')) return 'postfx';
          if (id.includes('node_modules/three.quarks')) return 'quarks';
          if (id.includes('node_modules/yuka')) return 'yuka';
        },
      },
    },
  },
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
});
