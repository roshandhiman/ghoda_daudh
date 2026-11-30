import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': 'http://localhost:8080' },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) {
            return id.includes('/three/src/renderers/') || id.endsWith('/three/build/three.module.js') ? 'three-renderer' : 'three-core'
          }
        },
      },
    },
  },
})
