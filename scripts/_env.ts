import fs from 'node:fs';
// Load .env for command-line scripts (Astro loads it for the app itself).
for (const f of ['.env', '.env.local']) {
  if (fs.existsSync(f)) {
    try { process.loadEnvFile(f); } catch (err) { console.warn(`Could not read ${f}:`, (err as Error).message); }
  }
}
