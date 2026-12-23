// Headless browser tests for ShotLift. Run "pnpm build && pnpm build:dev" first, then "pnpm e2e".
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { FIXTURE, FIXTURE_SMALL, makeFixtures } from './make-fixture.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROD = join(root, '.output', 'chrome-mv3');
const DEV = join(root, '.output', 'chrome-mv3-dev');
const RAW = join(root, 'store', 'raw');
const TMP = join(root, 'e2e', '.tmp');

function findChromium() {
  const base = join(homedir(), 'Library/Caches/ms-playwright/chromium-1259/chrome-mac-arm64');
  const app = readdirSync(base).find((name) => name.endsWith('.app'));
  const macos = join(base, app, 'Contents', 'MacOS');
  return join(macos, readdirSync(macos)[0]);
}

/** Chrome's id for an unpacked extension: sha256 of its path, first 32 hex digits mapped to a-p. */
function extensionId(path) {
  const hex = createHash('sha256').update(path).digest('hex').slice(0, 32);
  return [...hex].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

let passed = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) {
    passed++;
    console.log(`  ok    ${name}`);
  } else {
    failures.push(name);
    console.log(`  FAIL  ${name}${detail ? ` (${detail})` : ''}`);
  }
}

async function launch(extPath) {
  const userDir = mkdtempSync(join(tmpdir(), 'shotlift-e2e-'));
  const context = await chromium.launchPersistentContext(userDir, {
    executablePath: findChromium(),
    headless: false,
    args: ['--headless=new', `--disable-extensions-except=${extPath}`, `--load-extension=${extPath}`],
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    acceptDownloads: true,
  });
  const base = `chrome-extension://${extensionId(extPath)}`;
  const polar = await mockPolar(context);
  return { context, base, userDir, polar };
}

const POLAR = 'https://api.polar.sh/**';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

/**
 * Stands in for Polar's licence endpoint so the tests need neither the network nor a real key.
 * Keys starting with SHOT-VALID are "granted", every other key is a 404. mode 'offline' fails the request.
 */
async function mockPolar(context) {
  const polar = { mode: 'mock', requests: [] };
  const handler = async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    polar.requests.push({ url: request.url(), method: request.method(), headers: request.headers(), body: request.postDataJSON() });
    if (polar.mode === 'offline') return route.abort('internetdisconnected');
    const valid = String(request.postDataJSON()?.key ?? '').startsWith('SHOT-VALID');
    return route.fulfill({
      status: valid ? 200 : 404,
      headers: CORS,
      contentType: 'application/json',
      body: JSON.stringify(valid ? { status: 'granted' } : { error: 'ResourceNotFound' }),
    });
  };
  await context.route(POLAR, handler);
  polar.unroute = () => context.unroute(POLAR, handler);
  polar.route = () => context.route(POLAR, handler);
  return polar;
}

async function reload(page) {
  await page.reload();
  await page.waitForSelector('html[data-ready="true"][data-license="checked"]');
}

async function openEditor(context, base, query = '') {
  const page = await context.newPage();
  await page.goto(`${base}/editor.html${query}`);
  await page.waitForSelector('html[data-ready="true"]');
  return page;
}

const settle = (page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

async function setRange(page, id, value) {
  await page.evaluate(
    ([id, value]) => {
      const el = document.getElementById(id);
      el.value = String(value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    },
    [id, value],
  );
  await settle(page);
}

const canvasSize = (page) => page.evaluate(() => [document.getElementById('canvas').width, document.getElementById('canvas').height]);
const lockedCount = (page) => page.locator('#swatches .swatch.locked').count();
const pressed = (page) =>
  page.evaluate(() => document.querySelector('#swatches .swatch[aria-pressed="true"]')?.dataset.bg ?? null);
const statusText = (page) => page.locator('#status').textContent();

async function download(page, to) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
  await file.saveAs(to);
  return { name: file.suggestedFilename(), meta: await sharp(to).metadata() };
}

/** Counts pixels in a region that differ from the given colour. */
async function countOff(file, region, [r, g, b]) {
  const { data, info } = await sharp(file).extract(region).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let off = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) > 12) off++;
  }
  return off;
}

async function shots(page, name) {
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.mouse.move(640, 60);
    await page.waitForTimeout(450);
    await page.screenshot({ path: join(RAW, `${name}-${scheme}.png`) });
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

const sendFile = (page, type, path) =>
  page.evaluate(
    ([type, b64]) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const dt = new DataTransfer();
      dt.items.add(new File([bytes], 'image.png', { type: 'image/png' }));
      const init = { bubbles: true, cancelable: true };
      const event =
        type === 'paste'
          ? new ClipboardEvent('paste', { ...init, clipboardData: dt })
          : new DragEvent('drop', { ...init, dataTransfer: dt });
      document.body.dispatchEvent(event);
    },
    [type, readFileSync(path).toString('base64')],
  );

const INK = [15, 23, 42];

async function production() {
  console.log('\nProduction build');
  const manifest = JSON.parse(readFileSync(join(PROD, 'manifest.json'), 'utf8'));
  check('manifest asks only for activeTab and storage', JSON.stringify(manifest.permissions) === '["activeTab","storage"]', JSON.stringify(manifest.permissions));
  check('manifest has no host permissions, popup or content scripts', !manifest.host_permissions && !manifest.optional_permissions && !manifest.content_scripts && !manifest.action.default_popup);
  check('shortcut is Alt+Shift+S on the toolbar action', manifest.commands._execute_action.suggested_key.default === 'Alt+Shift+S');

  const { context, base, userDir, polar } = await launch(PROD);
  try {
    // --- Empty state
    let page = await openEditor(context, base);
    check('empty state is shown when there is no image', await page.locator('#empty').isVisible());
    check('empty state invites dropping or pasting', (await page.locator('#empty-title').textContent()) === 'Drop or paste an image');
    check('export buttons are disabled without an image', (await page.locator('#copy').isDisabled()) && (await page.locator('#download').isDisabled()));
    check('capture notice is hidden by default', await page.locator('#empty-notice').isHidden());
    await shots(page, '01-empty');

    // --- Locked Pro
    check('4 free and 12 locked backgrounds', (await page.locator('#swatches .swatch').count()) === 16 && (await lockedCount(page)) === 12);
    const checkout = await page.locator('#checkout').evaluate((a) => ({ text: a.textContent, href: a.href, target: a.target, rel: a.rel, visible: !a.hidden }));
    check('upgrade area offers "Get Pro · $9 once"', checkout.visible && checkout.text === 'Get Pro · $9 once', JSON.stringify(checkout));
    check('the link opens the Polar checkout in a new tab with rel=noopener', checkout.href === 'https://buy.polar.sh/polar_cl_RKIGhBA4TylaavmnYJU3tjqJqOVynLtZ8WW0d2HpUCd' && checkout.target === '_blank' && checkout.rel.split(' ').includes('noopener'), JSON.stringify(checkout));
    check('licence key field and Activate button are shown', (await page.locator('#license-key').isVisible()) && (await page.locator('#license-submit').isVisible()) && (await page.locator('#deactivate').isHidden()));
    check('the form says the key is checked with Polar', (await page.locator('#license-form .hint-text').textContent()).includes('checked with Polar, the payment provider'));
    check('no licence request is made just by opening the editor', polar.requests.length === 0);
    check('Pro badges are visible', (await page.locator('[data-pro-badge]:visible').count()) === 2);
    check('custom gradient and preset controls are disabled', (await page.locator('#custom-from').isDisabled()) && (await page.locator('#preset-name').isDisabled()));

    // --- File input
    await page.setInputFiles('#file-empty', FIXTURE);
    await page.waitForSelector('#preview:not([hidden])');
    check('file input loads an image', (await page.locator('#meta').textContent()).includes('1440 × 900'));
    check('export buttons are enabled with an image', (await page.locator('#copy').isEnabled()) && (await page.locator('#download').isEnabled()));
    check('default layout: 8% padding on a 1440 × 900 image', (await canvasSize(page)).join('x') === '1670x1130', (await canvasSize(page)).join('x'));

    // --- Controls
    await page.click('#swatches .swatch[data-bg="aurora"]');
    check('a locked background cannot be selected', (await pressed(page)) === 'sunrise');
    check('clicking a locked background says it is a Pro feature', (await statusText(page)) === 'This is a Pro feature');
    await page.click('#custom-apply');
    check('the custom gradient cannot be selected', (await pressed(page)) === 'sunrise');

    await page.click('#swatches .swatch[data-bg="ink"]');
    check('a free background can be selected', (await pressed(page)) === 'ink');
    await setRange(page, 'padding', 10);
    check('padding slider resizes the canvas', (await canvasSize(page)).join('x') === '1728x1188', (await canvasSize(page)).join('x'));
    check('padding value is shown', (await page.locator('#padding-out').textContent()) === '10%');
    await page.check('input[name="ratio"][value="1:1"]');
    await settle(page);
    check('1:1 ratio makes a square canvas', (await canvasSize(page)).join('x') === '1728x1728', (await canvasSize(page)).join('x'));
    await page.check('input[name="ratio"][value="16:9"]');
    await settle(page);
    check('16:9 ratio', (await canvasSize(page)).join('x') === '2112x1188', (await canvasSize(page)).join('x'));
    await page.check('input[name="ratio"][value="4:3"]');
    await settle(page);
    check('4:3 ratio', (await canvasSize(page)).join('x') === '1728x1296', (await canvasSize(page)).join('x'));
    await page.check('input[name="ratio"][value="auto"]');
    check('frame colour is disabled until the frame is on', await page.evaluate(() => document.getElementById('frame-theme').disabled));
    await page.check('#frame');
    await settle(page);
    check('browser frame adds a 43 px bar', (await canvasSize(page)).join('x') === '1728x1231', (await canvasSize(page)).join('x'));
    await page.check('input[name="frame-theme"][value="dark"]');
    await page.uncheck('#frame');
    await setRange(page, 'radius', 0);
    await setRange(page, 'shadow', 0);

    // --- Download with watermark
    mkdirSync(TMP, { recursive: true });
    const freePng = join(RAW, 'export-free-plain.png');
    const dl = await download(page, freePng);
    check('download is a PNG at native resolution', dl.meta.format === 'png' && dl.meta.width === 1728 && dl.meta.height === 1188, `${dl.meta.width}x${dl.meta.height}`);
    check('download file name', /^shotlift-\d{8}-\d{6}\.png$/.test(dl.name), dl.name);
    check('screenshot pixels are untouched at 1:1', (await countOff(freePng, { left: 144, top: 144, width: 20, height: 20 }, [246, 247, 251])) === 0);
    check('free export has a watermark in the bottom-right corner', (await countOff(freePng, { left: 1428, top: 1108, width: 300, height: 80 }, INK)) > 200);
    check('nothing else is drawn in the padding', (await countOff(freePng, { left: 0, top: 0, width: 1728, height: 140 }, INK)) === 0);

    // --- Copy image (real clipboard; the user's clipboard text is saved and restored)
    let saved = null;
    try {
      saved = execFileSync('pbpaste', { encoding: 'utf8' });
    } catch {}
    try {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
      await page.bringToFront();
      await page.click('#copy');
      await page.waitForFunction(() => document.getElementById('status').textContent !== 'Downloaded');
      check('Copy image reports success', (await statusText(page)) === 'Copied', await statusText(page));
      const clip = await page
        .evaluate(async () => {
          const items = await navigator.clipboard.read();
          const blob = await items[0].getType('image/png');
          const bitmap = await createImageBitmap(blob);
          return `${bitmap.width}x${bitmap.height}`;
        })
        .catch((e) => `unreadable: ${e.message}`);
      check('clipboard holds the PNG at export size', clip === '1728x1188', clip);
    } finally {
      if (saved !== null) execFileSync('pbcopy', { input: saved });
    }

    // --- Persistence
    await page.check('#frame');
    await setRange(page, 'radius', 16);
    await setRange(page, 'shadow', 60);
    await page.waitForTimeout(700);
    await page.reload();
    await page.waitForSelector('html[data-ready="true"]');
    const restored = await page.evaluate(() => ({
      padding: document.getElementById('padding').value,
      radius: document.getElementById('radius').value,
      shadow: document.getElementById('shadow').value,
      frame: document.getElementById('frame').checked,
      theme: document.querySelector('input[name="frame-theme"]:checked').value,
      bg: document.querySelector('#swatches .swatch[aria-pressed="true"]').dataset.bg,
    }));
    check('settings persist across reloads', JSON.stringify(restored) === JSON.stringify({ padding: '10', radius: '16', shadow: '60', frame: true, theme: 'dark', bg: 'ink' }), JSON.stringify(restored));
    check('the image is restored from IndexedDB after a reload', (await page.locator('#preview').isVisible()) && (await page.locator('#meta').textContent()).includes('1440 × 900'));
    const synced = await page.evaluate(() => chrome.storage.sync.get(null));
    check('only settings are written to storage.sync', JSON.stringify(Object.keys(synced)) === '["settings"]', JSON.stringify(Object.keys(synced)));

    // --- Paste and drop
    await sendFile(page, 'paste', FIXTURE_SMALL);
    await page.waitForFunction(() => document.getElementById('meta').textContent.includes('600 × 400'));
    check('a pasted image replaces the screenshot', true);
    await page.setInputFiles('#file', FIXTURE);
    await page.waitForFunction(() => document.getElementById('meta').textContent.includes('1440 × 900'));
    check('"Open image" in the top bar loads a file', true);
    await sendFile(page, 'drop', FIXTURE_SMALL);
    await page.waitForFunction(() => document.getElementById('meta').textContent.includes('600 × 400'));
    check('a dropped image replaces the screenshot', true);
    await page.evaluate(() => {
      const dt = new DataTransfer();
      dt.items.add(new File(['hello'], 'note.txt', { type: 'text/plain' }));
      document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    });
    await page.waitForFunction(() => document.getElementById('status').textContent === 'Drop an image file');
    check('a dropped non-image is refused with a message', (await page.locator('#meta').textContent()).includes('600 × 400'));

    // --- Store screenshots of the free editor
    await page.setInputFiles('#file', FIXTURE);
    await page.waitForFunction(() => document.getElementById('meta').textContent.includes('1440 × 900'));
    await page.click('#swatches .swatch[data-bg="sunrise"]');
    await page.check('input[name="frame-theme"][value="light"]');
    await setRange(page, 'padding', 8);
    await page.waitForTimeout(3400);
    await shots(page, '02-editor-free');
    await page.locator('#upgrade').scrollIntoViewIfNeeded();
    await shots(page, '05-pro-locked');
    await download(page, join(RAW, 'export-free.png'));

    // --- Licence (Polar's endpoint is replaced by request routing here)
    const license = () => page.evaluate(async () => (await chrome.storage.sync.get('license')).license ?? null);
    const message = () => page.locator('#license-message').textContent();
    const activate = async (key, kind) => {
      await page.fill('#license-key', key);
      await page.click('#license-submit');
      await page.waitForFunction((kind) => document.getElementById('license-message').dataset.kind === kind, kind, { timeout: 20000 });
    };
    const INVALID = 'That licence key is not valid. Check it and try again.';
    polar.requests.length = 0;

    await activate('SHOT-WRONG-0000', 'error');
    check('a 404 key shows the invalid-key message', (await message()) === INVALID, await message());
    check('...and Pro stays locked with nothing stored', (await lockedCount(page)) === 12 && (await license()) === null);
    const sent = polar.requests[0];
    check('the request is a POST to the validate endpoint', polar.requests.length === 1 && sent.method === 'POST' && sent.url === 'https://api.polar.sh/v1/customer-portal/license-keys/validate', JSON.stringify(sent));
    check('the body holds only the key and the public ids', JSON.stringify(sent.body) === JSON.stringify({ key: 'SHOT-WRONG-0000', organization_id: '841db1f4-7f97-4282-8a31-067c508eedc2', benefit_id: '881c505d-4099-4d15-8749-2aeb9bb99c33' }), JSON.stringify(sent.body));
    check('no token or cookie is sent', !('authorization' in sent.headers) && !('cookie' in sent.headers));
    await shots(page, '06-licence-invalid');

    polar.mode = 'offline';
    await page.evaluate(() => (document.getElementById('license-message').dataset.kind = ''));
    await activate('SHOT-VALID-1111', 'error');
    check('a failed request shows "could not reach the licence server"', (await message()).startsWith('Could not reach the licence server'), await message());
    check('...and Pro stays locked', (await lockedCount(page)) === 12 && (await license()) === null);

    polar.mode = 'mock';
    await activate('SHOT-VALID-1111', 'ok');
    check('a valid key unlocks Pro', (await lockedCount(page)) === 0 && (await page.locator('#upgrade').getAttribute('data-state')) === 'active');
    check('activation is confirmed inline', (await message()) === 'Licence activated.' && (await page.locator('#upgrade-text').textContent()).startsWith('Pro is active'));
    check('the form and checkout link give way to "Remove licence"', (await page.locator('#license-form').isHidden()) && (await page.locator('#checkout').isHidden()) && (await page.locator('#deactivate').isVisible()));
    const stored = await license();
    check('only key, valid and checkedAt are stored', JSON.stringify(Object.keys(stored).sort()) === '["checkedAt","key","valid"]' && stored.key === 'SHOT-VALID-1111' && stored.valid === true && Math.abs(Date.now() - stored.checkedAt) < 60000, JSON.stringify(stored));

    await page.evaluate(() => {
      const el = document.getElementById('custom-to');
      el.value = '#0f172a';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle(page);
    check('Pro: the custom gradient can be used', (await page.locator('#custom-apply').getAttribute('aria-pressed')) === 'true');
    await page.click('#swatches .swatch[data-bg="ink"]');
    await page.uncheck('#frame');
    await setRange(page, 'padding', 10);
    await setRange(page, 'radius', 0);
    await setRange(page, 'shadow', 0);
    const proPlain = join(TMP, 'pro-plain.png');
    await download(page, proPlain);
    check('Pro: the export has no watermark', (await countOff(proPlain, { left: 1428, top: 1108, width: 300, height: 80 }, INK)) === 0);
    await page.fill('#preset-name', 'Plain');
    await page.click('#preset-form button');
    check('Pro: a preset can be saved', (await page.locator('#presets .preset').count()) === 1);
    await page.click('#swatches .swatch[data-bg="aurora"]');
    check('Pro: a Pro background can be selected', (await pressed(page)) === 'aurora');
    await page.check('#frame');
    await setRange(page, 'padding', 8);
    await setRange(page, 'radius', 16);
    await setRange(page, 'shadow', 60);
    await page.waitForTimeout(700);

    let before = polar.requests.length;
    await reload(page);
    check('Pro survives a reload', (await lockedCount(page)) === 0 && (await pressed(page)) === 'aurora' && (await page.locator('#presets .preset').count()) === 1);
    check('a licence checked less than a day ago is not sent again', polar.requests.length === before);
    await page.locator('#upgrade').scrollIntoViewIfNeeded();
    await page.waitForTimeout(3400);
    await shots(page, '07-pro-active');

    await page.evaluate(() => chrome.storage.sync.set({ license: { key: 'SHOT-VALID-1111', valid: true, checkedAt: 1 } }));
    polar.mode = 'offline';
    before = polar.requests.length;
    await reload(page);
    check('a stale licence is re-checked on load', polar.requests.length === before + 1);
    check('...and Pro is kept when the licence server cannot be reached', (await lockedCount(page)) === 0 && (await license()).checkedAt === 1);
    polar.mode = 'mock';
    await reload(page);
    check('...and gets a new check time once it is confirmed', (await lockedCount(page)) === 0 && (await license()).checkedAt > 1);

    await page.click('#deactivate');
    await page.waitForFunction(() => document.getElementById('upgrade').dataset.state === 'locked');
    check('"Remove licence" locks Pro again', (await lockedCount(page)) === 12 && (await pressed(page)) === 'sunrise' && (await license()) === null && (await page.locator('#license-form').isVisible()));
    check('...and presets are hidden, not shown as usable', (await page.locator('#presets .preset').count()) === 0 && (await page.locator('#preset-name').isDisabled()));

    await page.evaluate(() => chrome.storage.sync.set({ license: { key: 'HANDMADE', valid: true } }));
    await reload(page);
    check('a hand-written licence flag is removed after load', (await lockedCount(page)) === 12 && (await license()) === null && (await page.locator('#upgrade').getAttribute('data-state')) === 'locked');
    check('...with an explanation', (await message()).includes('no longer valid'), await message());

    // One real request to Polar with an obviously fake key: proves the endpoint, CORS and request shape.
    await polar.unroute();
    await page.evaluate(() => (document.getElementById('license-message').dataset.kind = ''));
    await activate('SHOT-E2E-NOT-A-REAL-KEY', 'error');
    check('REAL Polar request: a fake key is reported as invalid', (await message()) === INVALID, await message());
    check('...and nothing is stored', (await license()) === null && (await lockedCount(page)) === 12);
    await polar.route();
    await page.evaluate(() => chrome.storage.sync.remove('presets'));

    // --- Remove
    await page.click('#remove');
    check('Remove returns to the empty state', await page.locator('#empty').isVisible());
    await page.waitForTimeout(300);
    await page.reload();
    await page.waitForSelector('html[data-ready="true"]');
    check('the removed image is gone from IndexedDB', await page.locator('#empty').isVisible());

    // --- DEV-only fixture must not exist in production
    await page.goto(`${base}/editor.html?fixture=1`);
    await page.waitForSelector('html[data-ready="true"]');
    check('?fixture=1 does nothing in the production build', await page.locator('#empty').isVisible());

    // --- Capture failed
    await page.goto(`${base}/editor.html?capture=failed`);
    await page.waitForSelector('html[data-ready="true"]');
    check('a failed capture explains itself', (await page.locator('#empty-notice').isVisible()) && (await page.locator('#empty-notice').textContent()).includes('cannot be captured'));
    await shots(page, '03-capture-failed');

    // --- Toolbar click handler, driven from the service worker (no real click, so no activeTab grant)
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const target = await context.newPage();
    await target.goto('data:text/html,<title>target</title><h1>target</h1>');
    await target.bringToFront();
    const dispatched = await worker
      .evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        if (!chrome.action.onClicked.dispatch) return 'no dispatch';
        chrome.action.onClicked.dispatch(tab);
        return { id: tab.id, index: tab.index };
      })
      .catch((e) => String(e));
    if (typeof dispatched === 'object') {
      const opened = await context.waitForEvent('page', { timeout: 5000 }).catch(() => null);
      await opened?.waitForSelector('html[data-ready="true"]');
      check('toolbar handler opens the editor when capture is refused', !!opened && opened.url().endsWith('/editor.html?capture=failed'), opened?.url());
      check('...and the editor shows the empty state with the notice', !!opened && (await opened.locator('#empty-notice').isVisible()));
      const pages = context.pages();
      check('...in a tab next to the current one', !!opened && pages.indexOf(opened) >= 0 && (await worker.evaluate(async (from) => {
        const tabs = await chrome.tabs.query({});
        const editor = tabs.find((t) => t.openerTabId === from.id);
        return !!editor && editor.index === from.index + 1;
      }, dispatched)));
    } else {
      console.log(`  skip  toolbar handler could not be dispatched from the service worker: ${dispatched}`);
    }
  } finally {
    await context.close();
    rmSync(userDir, { recursive: true, force: true });
  }
}

async function development() {
  console.log('\nDevelopment build (DEV-only paths: ?fixture=1 and the test licence key)');
  const { context, base, userDir } = await launch(DEV);
  try {
    const page = await openEditor(context, base, '?fixture=1');
    check('?fixture=1 loads the generated test image', (await page.locator('#preview').isVisible()) && (await page.locator('#meta').textContent()).includes('1280 × 800'));
    check('Pro starts locked in development too', (await lockedCount(page)) === 12);
    check('the licence form is available in development', await page.locator('#license-form').isVisible());

    await page.fill('#license-key', 'WRONG-KEY');
    await page.click('#license-form button');
    await page.waitForFunction(() => document.getElementById('license-message').dataset.kind === 'error');
    check('an unknown key is rejected (mocked Polar 404)', (await page.locator('#license-message').textContent()).startsWith('That licence key is not valid') && (await lockedCount(page)) === 12);

    await page.fill('#license-key', 'DEV-PRO');
    await page.click('#license-form button');
    await page.waitForFunction(() => document.getElementById('upgrade').dataset.state === 'active');
    check('the development key unlocks Pro', (await lockedCount(page)) === 0 && (await page.locator('#upgrade-text').textContent()).startsWith('Pro is active'));
    check('Pro badges disappear', (await page.locator('[data-pro-badge]:visible').count()) === 0);
    const stored = await page.evaluate(() => chrome.storage.sync.get('license'));
    check('the development key is stored like any licence', stored.license.key === 'DEV-PRO' && stored.license.valid === true && typeof stored.license.checkedAt === 'number', JSON.stringify(stored));

    await page.click('#swatches .swatch[data-bg="aurora"]');
    check('a Pro background can be selected', (await pressed(page)) === 'aurora');

    // Custom gradient
    await page.evaluate(() => {
      const el = document.getElementById('custom-to');
      el.value = '#0f172a';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle(page);
    check('changing a custom colour applies the custom gradient', (await page.locator('#custom-apply').getAttribute('aria-pressed')) === 'true' && (await pressed(page)) === null);

    // No watermark
    await page.setInputFiles('#file', FIXTURE);
    await page.waitForFunction(() => document.getElementById('meta').textContent.includes('1440 × 900'));
    await page.click('#swatches .swatch[data-bg="ink"]');
    await setRange(page, 'padding', 10);
    await setRange(page, 'radius', 0);
    await setRange(page, 'shadow', 0);
    const proPng = join(RAW, 'export-pro-plain.png');
    const dl = await download(page, proPng);
    check('Pro export has the same size', dl.meta.width === 1728 && dl.meta.height === 1188);
    check('Pro export has no watermark', (await countOff(proPng, { left: 1428, top: 1108, width: 300, height: 80 }, INK)) === 0);

    // Saved presets
    await page.click('#swatches .swatch[data-bg="dusk"]');
    await setRange(page, 'padding', 6);
    await setRange(page, 'radius', 14);
    await setRange(page, 'shadow', 70);
    await page.check('#frame');
    await page.fill('#preset-name', 'Blog post');
    await page.click('#preset-form button');
    check('a preset is saved', (await page.locator('#presets .preset').count()) === 1 && (await page.locator('.preset-name').textContent()) === 'Blog post');
    await page.click('#swatches .swatch[data-bg="mist"]');
    await setRange(page, 'padding', 15);
    await page.uncheck('#frame');
    await page.click('.preset-apply');
    await settle(page);
    const applied = await page.evaluate(() => ({
      padding: document.getElementById('padding').value,
      frame: document.getElementById('frame').checked,
      bg: document.querySelector('#swatches .swatch[aria-pressed="true"]').dataset.bg,
    }));
    check('applying a preset restores its settings', JSON.stringify(applied) === '{"padding":"6","frame":true,"bg":"dusk"}', JSON.stringify(applied));
    await page.fill('#preset-name', 'Docs');
    await page.click('#swatches .swatch[data-bg="peach"]');
    await page.click('#preset-form button');
    await page.click('.preset-apply');
    await page.waitForTimeout(3400);
    await shots(page, '04-editor-pro');
    await download(page, join(RAW, 'export-pro.png'));

    await page.waitForTimeout(700);
    await page.reload();
    await page.waitForSelector('html[data-ready="true"]');
    check('presets and Pro survive a reload', (await page.locator('#presets .preset').count()) === 2 && (await lockedCount(page)) === 0 && (await pressed(page)) === 'dusk');
    await page.click('.preset-remove');
    check('a preset can be deleted', (await page.locator('#presets .preset').count()) === 1 && (await page.locator('.preset-name').textContent()) === 'Docs');

    // Deactivate
    await page.click('#deactivate');
    await page.waitForFunction(() => document.getElementById('upgrade').dataset.state === 'locked');
    check('removing the licence locks Pro again and falls back to a free background', (await lockedCount(page)) === 12 && (await pressed(page)) === 'sunrise' && (await page.locator('#presets .preset').count()) === 0);
    const after = await page.evaluate(() => chrome.storage.sync.get('license'));
    check('the stored licence is removed', JSON.stringify(after) === '{}');
  } finally {
    await context.close();
    rmSync(userDir, { recursive: true, force: true });
  }
}

for (const dir of [PROD, DEV]) {
  if (!existsSync(join(dir, 'manifest.json'))) {
    console.error(`Missing build: ${dir}. Run "pnpm build && pnpm build:dev" first.`);
    process.exit(2);
  }
}
mkdirSync(RAW, { recursive: true });
await makeFixtures();
await production();
await development();
rmSync(TMP, { recursive: true, force: true });

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
