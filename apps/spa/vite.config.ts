import react from '@vitejs/plugin-react'
import { defaultClientConditions, defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  resolve: { conditions: ['@drop-tracker/source', ...defaultClientConditions] },
  server: {
    host: '127.0.0.1',
    port: Number(process.env.SPA_PORT ?? 5173),
    strictPort: true,
    // The browser sees one origin, as it will in production (ARCH-1).
    proxy: { '/api': process.env.INTERNAL_API_URL ?? 'http://127.0.0.1:8080' },
  },
})
