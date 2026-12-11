import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          geo: ['d3-geo', 'topojson-client', 'world-atlas/countries-110m.json'],
          react: ['react', 'react-dom']
        }
      }
    }
  }
});
