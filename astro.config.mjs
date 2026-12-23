import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// SITE_URL is set per deployment (production vs. dev preview).
export default defineConfig({
  output: 'static',
  site: process.env.SITE_URL ?? 'https://meddybenayed.com',
  integrations: [sitemap()],
});
