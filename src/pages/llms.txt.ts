import type { APIRoute } from 'astro';
import { getPublicData } from '../lib/server/content';
import { buildLlmsText } from '../lib/server/llms';

export const GET: APIRoute = async ({ site, url }) => {
  const origin = (site?.toString() ?? url.origin).replace(/\/$/, '');
  const body = buildLlmsText(await getPublicData(), origin, false);
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=3600', 'X-Robots-Tag': 'noindex' } });
};
