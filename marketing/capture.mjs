// Takes the real UI captures and real exports that the store images, the site and the video are built from.
// Uses the production build. Pro states are reached by answering the licence request locally (no real key exists).
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { FIXTURE, makeFixtures } from '../e2e/make-fixture.mjs';
import { CAPTURES, PROD, extensionId, findChromium, settle } from './lib.mjs';

mkdirSync(CAPTURES, { recursive: true });
await makeFixtures();

// A second stand-in screenshot (a dark code editor) so the images are not all the same picture.
const CODE = join(CAPTURES, 'source-code.png');
{
  const colors = ['#c792ea', '#82aaff', '#c3e88d', '#f78c6c', '#89ddff', '#7f8aa8'];
  let lines = '';
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = 0; i < 24; i++) {
    const indent = [0, 1, 2, 2, 3, 2, 1, 1, 2, 2, 3, 3, 2, 1, 0, 0, 1, 2, 2, 3, 2, 1, 0, 0][i] * 34;
    if (i === 7 || i === 15) continue;
    let x = 372 + indent;
    lines += `<text x="316" y="${154 + i * 30}" font-size="14" fill="#4b5574" text-anchor="end" font-family="Menlo, monospace">${i + 1}</text>`;
    const parts = 2 + Math.floor(rnd() * 4);
    for (let p = 0; p < parts; p++) {
      const wd = 40 + Math.floor(rnd() * 150);
      lines += `<rect x="${x}" y="${142 + i * 30}" width="${wd}" height="13" rx="6.5" fill="${colors[Math.floor(rnd() * colors.length)]}" opacity="0.92"/>`;
      x += wd + 12;
    }
  }
  const files = ['layout.ts', 'render.ts', 'settings.ts', 'store.ts', 'pro.ts'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="900" font-family="Helvetica Neue, Helvetica, Arial, sans-serif">
  <rect width="1440" height="900" fill="#0f111a"/>
  <rect width="250" height="900" fill="#0b0d14"/>
  <text x="28" y="50" font-size="13" font-weight="700" fill="#6b7594" letter-spacing="1.5">EXPLORER</text>
  ${files.map((f, i) => `${i === 1 ? '<rect x="12" y="' + (70 + i * 36) + '" width="226" height="32" rx="8" fill="#1a1e2e"/>' : ''}<circle cx="34" cy="${86 + i * 36}" r="4" fill="${colors[i]}"/><text x="50" y="${91 + i * 36}" font-size="14.5" fill="${i === 1 ? '#e6e9f5' : '#8a93b0'}">${f}</text>`).join('')}
  <rect x="250" width="1190" height="52" fill="#0b0d14"/>
  <rect x="250" width="170" height="52" fill="#0f111a"/>
  <rect x="250" width="170" height="2" fill="#f97316"/>
  <text x="335" y="32" font-size="14.5" fill="#e6e9f5" text-anchor="middle">render.ts</text>
  <text x="505" y="32" font-size="14.5" fill="#6b7594" text-anchor="middle">layout.ts</text>
  ${lines}
  <rect x="250" y="866" width="1190" height="34" fill="#0b0d14"/>
  <text x="274" y="888" font-size="13" fill="#6b7594">TypeScript</text>
  <text x="1416" y="888" font-size="13" fill="#6b7594" text-anchor="end">Ln 12, Col 8</text>
</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(CODE);
}
await sharp(FIXTURE).toFile(join(CAPTURES, 'source-app.png'));

const userDir = mkdtempSync(join(tmpdir(), 'shotlift-marketing-'));
const context = await chromium.launchPersistentContext(userDir, {
  executablePath: findChromium(),
  headless: false,
  args: ['--headless=new', `--disable-extensions-except=${PROD}`, `--load-extension=${PROD}`],
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  acceptDownloads: true,
});
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
await context.route('https://api.polar.sh/**', (route) =>
  route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: CORS })
    : route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ status: 'granted' }) }),
);

const page = await context.newPage();
const url = `chrome-extension://${extensionId(PROD)}/editor.html`;
await page.goto(url);
await page.waitForSelector('html[data-ready="true"]');

const out = (name) => join(CAPTURES, name);
const range = async (id, value) => {
  await page.evaluate(([id, value]) => {
    const el = document.getElementById(id);
    el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, [id, value]);
};
const load = async (file, size) => {
  await page.setInputFiles('#file', file);
  await page.waitForFunction((s) => document.getElementById('meta').textContent.includes(s), size);
};
async function set({ bg, padding = 8, radius = 16, shadow = 60, frame = true, theme = 'light', ratio = 'auto' }) {
  if (bg) await page.click(`#swatches .swatch[data-bg="${bg}"]`);
  await range('padding', padding);
  await range('radius', radius);
  await range('shadow', shadow);
  await page.setChecked('#frame', true);
  await page.check(`input[name="frame-theme"][value="${theme}"]`);
  await page.setChecked('#frame', frame);
  await page.check(`input[name="ratio"][value="${ratio}"]`);
  await settle(page);
}
async function quiet(scheme = 'light') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.mouse.move(640, 300);
  await page.evaluate(() => {
    document.activeElement?.blur?.();
    document.getElementById('status').textContent = '';
    document.querySelector('.panel-scroll').scrollTop = 0;
  });
  await page.waitForTimeout(450);
}
async function exportTo(name) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
  await file.saveAs(out(name));
}
const shot = async (name, scheme) => {
  await quiet(scheme);
  await page.screenshot({ path: out(name) });
};
const tall = async (fn) => {
  await page.setViewportSize({ width: 1280, height: 1500 });
  await fn();
  await page.setViewportSize({ width: 1280, height: 800 });
};

// ---------- Free tier ----------
await load(FIXTURE, '1440 × 900');
await set({ bg: 'sunrise' });
await shot('editor-light.png', 'light');
await exportTo('export-sunrise.png');
await tall(async () => {
  await quiet('light');
  await page.locator('aside.panel').screenshot({ path: out('panel-free-light.png') });
  await page.locator('#upgrade').screenshot({ path: out('upgrade-light.png') });
  await quiet('dark');
  await page.locator('aside.panel').screenshot({ path: out('panel-free-dark.png') });
  await page.locator('#upgrade').screenshot({ path: out('upgrade-dark.png') });
});

await set({ bg: 'mist', frame: false, padding: 10, radius: 14, shadow: 70 });
await exportTo('export-mist.png');
await set({ bg: 'ink', ratio: '1:1', padding: 7, theme: 'dark' });
await exportTo('export-ink-square.png');
await set({ bg: 'sunrise', ratio: '16:9', padding: 7 });
await exportTo('export-sunrise-wide.png');

await load(CODE, '1440 × 900');
await set({ bg: 'ocean', theme: 'dark' });
await shot('editor-dark.png', 'dark');
await exportTo('export-ocean-code.png');
await set({ bg: 'ocean', theme: 'dark', ratio: '16:9', padding: 7 });
await exportTo('export-ocean-code-wide.png');

// Sequence for the "controls" story: the same screenshot, plain, then with each option added.
await load(FIXTURE, '1440 × 900');
await set({ bg: 'ink', padding: 0, radius: 0, shadow: 0, frame: false });

// ---------- Pro (licence answered locally) ----------
await page.emulateMedia({ colorScheme: 'light' });
await page.fill('#license-key', 'SHOT-MARKETING-CAPTURE');
await page.click('#license-submit');
await page.waitForFunction(() => document.getElementById('upgrade').dataset.state === 'active');

await set({ bg: 'sunrise', padding: 0, radius: 0, shadow: 0, frame: false });
await exportTo('step-0-plain.png');
await set({ bg: 'sunrise', padding: 8, radius: 0, shadow: 0, frame: false });
await exportTo('step-1-background.png');
await set({ bg: 'sunrise', padding: 8, radius: 16, shadow: 0, frame: false });
await exportTo('step-2-corners.png');
await set({ bg: 'sunrise', padding: 8, radius: 16, shadow: 60, frame: false });
await exportTo('step-3-shadow.png');
await set({ bg: 'sunrise', padding: 8, radius: 16, shadow: 60, frame: true });
await exportTo('step-4-frame.png');

for (const bg of ['aurora', 'grape', 'dusk', 'peach', 'lagoon', 'candy']) {
  await set({ bg });
  await exportTo(`export-pro-${bg}.png`);
}
const preset = async (name) => {
  await page.fill('#preset-name', name);
  await page.click('#preset-form button');
};
await set({ bg: 'dusk', padding: 6, radius: 14, shadow: 70 });
await preset('Blog post');
await set({ bg: 'peach', padding: 10, frame: false });
await preset('Docs');
await set({ bg: 'midnight', ratio: '16:9', padding: 7, theme: 'dark' });
await preset('Social card');
await set({ bg: 'aurora' });
await page.evaluate(() => (document.getElementById('license-message').textContent = ''));
await shot('editor-pro-light.png', 'light');
await shot('editor-pro-dark.png', 'dark');
await tall(async () => {
  await quiet('light');
  await page.locator('aside.panel').screenshot({ path: out('panel-pro-light.png') });
  await quiet('dark');
  await page.locator('aside.panel').screenshot({ path: out('panel-pro-dark.png') });
});

// Empty state (the editor before an image is loaded)
await page.emulateMedia({ colorScheme: 'light' });
await page.click('#deactivate');
await page.click('#remove');
await shot('editor-empty-light.png', 'light');

await context.close();
rmSync(userDir, { recursive: true, force: true });
console.log('captures written to', CAPTURES);
