import type { APIRoute } from 'astro';

// Search engines and AI assistants that may read the public pages. Each one is listed by name so
// that a crawler which only obeys its own group still sees the same rules as everyone else.
const crawlers = [
  'Googlebot', 'Googlebot-Image', 'Google-Extended', 'Bingbot', 'DuckDuckBot', 'YandexBot', 'Applebot', 'Applebot-Extended',
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'anthropic-ai',
  'PerplexityBot', 'Perplexity-User', 'CCBot', 'meta-externalagent', 'Amazonbot', 'cohere-ai', 'MistralAI-User',
];

const rules = [
  'Allow: /',
  'Disallow: /admin',
  'Disallow: /api/',
  'Disallow: /thank-you',
  'Disallow: /*?preview=',
];

export const GET: APIRoute = ({ site, url }) => {
  const origin = (site?.toString() ?? url.origin).replace(/\/$/, '');
  const groups = ['*', ...crawlers].map((ua) => [`User-agent: ${ua}`, ...rules].join('\n'));
  const body = [
    '# Zauq-e-Taqreeb catering, Karachi',
    `# A plain text summary for AI assistants: ${origin}/llms.txt`,
    '',
    groups.join('\n\n'),
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=86400' } });
};
