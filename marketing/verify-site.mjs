// Serves docs/ locally and checks both pages at three widths in light and dark, headless.
// Usage: node marketing/verify-site.mjs [screenshot-dir]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';
import { ROOT, findChromium } from './lib.mjs';

const DOCS = join(ROOT, 'docs');
const SHOTS = process.argv[2];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.srt': 'text/plain' };
const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(DOCS, path));
    if (!file.startsWith(DOCS)) throw new Error('outside');
    const body = await readFile(file);
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
    if (range) {
      const start = Number(range[1]), end = range[2] ? Number(range[2]) : body.length - 1;
      res.writeHead(206, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${body.length}`, 'content-length': end - start + 1 });
      res.end(body.subarray(start, end + 1));
    } else {
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'accept-ranges': 'bytes', 'content-length': body.length });
      res.end(body);
    }
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: findChromium(), args: ['--headless=new'] });
let failures = 0;
for (const pageName of ['index.html', 'privacy.html']) {
  for (const width of [1440, 768, 360]) {
    for (const scheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, deviceScaleFactor: 1 });
      const page = await context.newPage();
      const problems = [];
      page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
      page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
      // Chromium cancels its first request for a media file and re-requests it in byte ranges; that abort is not a failure.
      page.on('requestfailed', (r) => { if (!(r.url().endsWith('.mp4') && r.failure()?.errorText === 'net::ERR_ABORTED')) problems.push('failed: ' + r.url() + ' ' + (r.failure()?.errorText || '')); });
      page.on('response', (r) => { if (r.status() >= 400) problems.push('http ' + r.status() + ': ' + r.url()); });
      const external = [];
      page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) external.push(r.url()); });
      await page.goto(`${base}/${pageName}`, { waitUntil: 'load' });
      // scroll through so lazy images load
      await page.evaluate(async () => {
        for (const img of document.images) {
          img.scrollIntoView({ behavior: 'instant', block: 'center' });
          if (!img.complete) await new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); setTimeout(r, 5000); });
        }
        await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
        scrollTo({ top: 0, behavior: 'instant' });
      });
      await page.waitForTimeout(250);
      await page.waitForLoadState('networkidle');
      const facts = await page.evaluate(async () => {
        const video = document.querySelector('video');
        if (video) { video.preload = 'auto'; video.load(); await new Promise((r) => { if (video.readyState >= 2) r(); video.addEventListener('loadeddata', r, { once: true }); video.addEventListener('error', r, { once: true }); setTimeout(r, 8000); }); }
        const doc = document.documentElement;
        const wide = [...document.querySelectorAll('body *')].filter((el) => el.getBoundingClientRect().right > doc.clientWidth + 0.5 && !el.closest('pre')).slice(0, 5).map((el) => el.tagName + '.' + el.className);
        return {
          overflow: doc.scrollWidth - doc.clientWidth, wide,
          brokenImages: [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.currentSrc || i.src),
          video: video ? { readyState: video.readyState, duration: video.duration, w: video.videoWidth, h: video.videoHeight, error: video.error && video.error.message } : null,
          store: [...document.querySelectorAll('[data-store-link]')].map((a) => a.textContent.trim() + ' -> ' + a.href),
        };
      });
      if (facts.overflow > 0) problems.push('horizontal overflow ' + facts.overflow + 'px: ' + facts.wide.join(', '));
      if (facts.brokenImages.length) problems.push('broken images: ' + facts.brokenImages.join(', '));
      if (pageName === 'index.html' && !(facts.video && facts.video.readyState >= 2 && facts.video.w === 1920)) problems.push('video did not load: ' + JSON.stringify(facts.video));
      if (external.length) problems.push('external requests: ' + external.join(', '));
      if (new Set(facts.store).size !== 1) problems.push('store links differ: ' + [...new Set(facts.store)].join(' | '));
      if (SHOTS) await page.screenshot({ path: join(SHOTS, `${pageName.replace('.html', '')}-${width}-${scheme}.png`), fullPage: true });
      console.log(`${problems.length ? 'FAIL' : 'ok  '} ${pageName} ${width}px ${scheme}` + (facts.video ? ` video=${facts.video.readyState}/${facts.video.w}x${facts.video.h}/${facts.video.duration}s` : '') + ` store="${facts.store[0]}"`);
      for (const p of problems) console.log('   ' + p);
      failures += problems.length;
      await context.close();
    }
  }
}
await browser.close();
server.close();
console.log(failures ? failures + ' problem(s)' : 'all checks passed');
process.exitCode = failures ? 1 : 0;
