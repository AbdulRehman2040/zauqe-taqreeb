// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';

const useNode = process.env.ASTRO_ADAPTER === 'node';

export default defineConfig({
  site: process.env.PUBLIC_SITE_URL || 'https://zauqetaqreeb.com',
  output: 'server',
  adapter: useNode ? node({ mode: 'standalone' }) : vercel(),
  integrations: [react()],
  trailingSlash: 'ignore',
  // Same-origin checks for every POST, PUT, PATCH and DELETE to /api run in src/middleware.ts, which also
  // accepts the www and apex hosts and preview deployments. Astro's own check compares against `site` only.
  security: { checkOrigin: false },
  vite: {
    plugins: [tailwindcss()],
    ssr: { external: ['mongoose', 'nodemailer', 'cloudinary', 'bcryptjs', 'pdf-lib'] },
  },
});
