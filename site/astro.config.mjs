// @ts-check
import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';
import sanity from '@sanity/astro';
import sitemap from '@astrojs/sitemap';

const env = loadEnv(process.env.NODE_ENV ?? 'development', process.cwd(), '');

export default defineConfig({
  integrations: [
    sanity({
      projectId: env.PUBLIC_SANITY_PROJECT_ID ?? 'lkeuttht',
      dataset: env.PUBLIC_SANITY_DATASET ?? 'trial',
      useCdn: false,
    }),
    sitemap({
      // The sharing workspace is intentionally unlisted and noindexed.
      filter: (page) => !page.includes('/share/'),
    }),
  ],
  site: 'https://vo2bikes.com',
  base: '/'
});
