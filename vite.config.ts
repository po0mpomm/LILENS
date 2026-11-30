import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 850,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('hyparquet')) return 'vendor-parquet';
          if (
            id.includes('/node_modules/three/') ||
            id.includes('\\node_modules\\three\\') ||
            id.includes('three-mesh-bvh')
          ) {
            return 'vendor-three';
          }
          if (
            id.includes('@react-three') ||
            id.includes('camera-controls') ||
            id.includes('troika') ||
            id.includes('postprocessing') ||
            id.includes('maath') ||
            id.includes('suspend-react')
          ) {
            return 'vendor-r3f';
          }
          if (id.includes('react') || id.includes('scheduler')) {
            return 'vendor-react';
          }
        },
      },
    },
  },
});
