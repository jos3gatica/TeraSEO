import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/opr': {
        target: 'https://openpagerank.com',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/opr/, '')
      },
      '/proxy-live': {
        target: 'http://localhost:5173', // dummy, se sobreescribe
        changeOrigin: true,
        router(req) {
          const raw = req.url.replace('/proxy-live/', '')
          return raw.startsWith('http') ? raw : `https://${raw}`
        },
        rewrite: path => {
          const raw = path.replace('/proxy-live/', '')
          try {
            const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`)
            return u.pathname + u.search
          } catch {
            return '/'
          }
        }
      }
    }
  }
})