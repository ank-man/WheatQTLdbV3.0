import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// For GitHub Pages project sites, set base to '/<repo-name>/'.
// Override at build time with: VITE_BASE=/your-repo/ npm run build
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE ?? '/',
  // Cache-busting tag for public/data fetches (src/lib/dataUrl.ts): the commit
  // on CI, the build time locally.
  define: {
    __DATA_VERSION__: JSON.stringify((process.env.GITHUB_SHA ?? Date.now().toString(36)).slice(0, 10)),
  },
})
