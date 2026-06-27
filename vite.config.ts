import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// Served from https://<user>.github.io/stl-stamp-maker/ in production (project
// Pages site), but from / during local dev.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/stl-stamp-maker/' : '/',
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
}))
