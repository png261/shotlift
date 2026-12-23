// Renders marketing/store.html into the exact-size store images (24-bit PNG, no alpha) and the site's og.png.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { ROOT, findChromium } from './lib.mjs';

const TARGETS = {
  'screenshot-1-result': ['store/screenshot-1-result.png', 1280, 800],
  'screenshot-2-editor-light': ['store/screenshot-2-editor-light.png', 1280, 800],
  'screenshot-3-options': ['store/screenshot-3-options.png', 1280, 800],
  'screenshot-4-editor-dark': ['store/screenshot-4-editor-dark.png', 1280, 800],
  'screenshot-5-pro': ['store/screenshot-5-pro.png', 1280, 800],
  'promo-small-440x280': ['store/promo-small-440x280.png', 440, 280],
  'promo-marquee-1400x560': ['store/promo-marquee-1400x560.png', 1400, 560],
  og: ['docs/assets/og.png', 1200, 630],
};

mkdirSync(join(ROOT, 'docs', 'assets'), { recursive: true });
const browser = await chromium.launch({ executablePath: findChromium(), args: ['--headless=new'] });
const page = await browser.newPage({ viewport: { width: 1480, height: 900 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(join(ROOT, 'marketing', 'store.html')).href);
await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
for (const [id, [file, width, height]] of Object.entries(TARGETS)) {
  const buffer = await page.locator('#' + id).screenshot({ type: 'png' });
  const out = join(ROOT, file);
  await sharp(buffer).flatten({ background: '#ffffff' }).removeAlpha().toColourspace('srgb').png({ compressionLevel: 9 }).toFile(out);
  const meta = await sharp(out).metadata();
  const ok = meta.width === width && meta.height === height && meta.channels === 3 && !meta.hasAlpha;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${file} ${meta.width}x${meta.height} channels=${meta.channels} alpha=${meta.hasAlpha}`);
  if (!ok) process.exitCode = 1;
}
await browser.close();
