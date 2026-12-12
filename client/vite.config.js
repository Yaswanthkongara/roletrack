import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const apiProxy = {
  // The API compares the browser's Origin and Host on writes.
  '/api': { target: 'http://127.0.0.1:5000', changeOrigin: false },
}

export default defineConfig({
  plugins: [react()],
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
})
