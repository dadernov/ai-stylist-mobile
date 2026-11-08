import type { APIRoute } from 'astro';

/** Indexing is off by default (test address); set SITE_INDEX=1 at build time to allow it. */
export const GET: APIRoute = ({ site }) => {
  const index = process.env.SITE_INDEX === '1';
  const body = index
    ? `User-agent: *\nAllow: /\n\nSitemap: ${new URL('/sitemap-index.xml', site).href}\n`
    : `User-agent: *\nDisallow: /\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
