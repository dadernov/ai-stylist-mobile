import { defineConfig } from 'astro/config';

export default defineConfig({
  site: process.env.SITE_URL || 'https://trylook.ru',
  output: 'static',
  trailingSlash: 'ignore',
});
