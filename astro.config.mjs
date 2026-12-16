// @ts-check
import { defineConfig } from 'astro/config';

// SITE_URL:  the domain, for example https://nagweeb.github.io
// BASE_PATH: '/robs-tires-baltimore' for the preview, '/' on a domain of its own
// .github/workflows/deploy.yml sets both, plus INDEXABLE (see src/lib/site.ts)
export default defineConfig({
  site: process.env.SITE_URL || 'https://nagweeb.github.io',
  base: process.env.BASE_PATH || '/robs-tires-baltimore',
  trailingSlash: 'always',
  output: 'static',
  build: { inlineStylesheets: 'always' },
  // an empty PostCSS config keeps Vite from picking one up in a parent folder
  vite: { css: { postcss: { plugins: [] } }, build: { chunkSizeWarningLimit: 900 } },
});