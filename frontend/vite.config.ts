import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const installed = (name: string) => existsSync('node_modules/' + name + '/package.json')
const rtl = ['jsdom', '@testing-library/react', '@testing-library/dom'].every(installed)
export default defineConfig({
  plugins: [
    react(),
    tailwind(),
    {
      name: 'local-typography',
      transform(code, id) {
        if (id.endsWith('/src/main.tsx') && installed('@fontsource-variable/plus-jakarta-sans'))
          return "import '@fontsource-variable/plus-jakarta-sans';\n" + code
      },
    },
  ],
  resolve: {
    alias: installed('react-hook-form')
      ? {
        '../services/form': fileURLToPath(new URL('./src/services/form.rhf.js', import.meta.url)),
      }
      : {},
  },
  envDir: false,
  server: {
    host: 'localhost',
    proxy: {
      // The OAuth routes verify the exact localhost origin, including the browser's port.
      '/v1/swiggy': { target: 'http://127.0.0.1:4174', changeOrigin: false },
      '/v1': 'http://127.0.0.1:4174',
      '/health': 'http://127.0.0.1:4174',
      '/socket.io': { target: 'http://127.0.0.1:4174', ws: true },
    },
  },
  preview: { host: 'localhost' },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(id)) return 'motion'
          if (id.includes('node_modules/zod/')) return 'validation'
        },
      },
    },
  },
  test: {
    include: [
      'src/tests/*.test.ts',
      'src/tests/*.test.tsx',
      ...(rtl ? ['src/tests/*.rtl.jsx'] : []),
    ],
  },
})
