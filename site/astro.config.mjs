import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// The sitemap only exists when the site may be indexed (SITE_INDEX=1); otherwise robots.txt disallows all.
const index = process.env.SITE_INDEX === '1';

export default defineConfig({
  site: process.env.SITE_URL || 'https://trylook.ru',
  output: 'static',
  trailingSlash: 'ignore',
  // The design tokens live beside the app: ../design/tokens.ts.
  vite: { server: { fs: { allow: ['..'] } } },
  integrations: index ? [sitemap({ filter: (page) => !page.endsWith('/404') && !page.endsWith('/404/') })] : [],
});
