import type { APIRoute } from 'astro';
import communesRaw from '../data/communes-ne.json';
import type { CommuneEntry } from '../lib/taxEngine';

const SITE_ORIGIN = 'https://stop-impots-ne.ch';

export const GET: APIRoute = () => {
  const communes = communesRaw as CommuneEntry[];
  const paths = [
    { path: '/', priority: '1.0', changefreq: 'monthly' },
    { path: '/methodologie', priority: '0.8', changefreq: 'monthly' },
    ...communes.map((c) => ({
      path: `/commune/${c.slug}`,
      priority: '0.9',
      changefreq: 'monthly',
    })),
  ];

  const urlsXml = paths
    .map(
      (entry) => `  <url>
    <loc>${SITE_ORIGIN}${entry.path}</loc>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`,
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlsXml}
</urlset>
`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
