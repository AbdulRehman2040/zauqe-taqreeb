// Shared headless browser launcher for tests and screenshots.
// Uses CHROME_PATH if set, otherwise the @sparticuz/chromium build (dev dependency).
import { chromium as pw } from 'playwright-core';

export async function launch() {
  let executablePath = process.env.CHROME_PATH;
  let args = [];
  if (!executablePath) {
    const { default: chromium } = await import('@sparticuz/chromium');
    executablePath = await chromium.executablePath();
    args = chromium.args;
  }
  return pw.launch({ executablePath, args, headless: true });
}
