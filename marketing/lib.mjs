// Shared helpers for the marketing scripts: launch headless Chromium with the built extension loaded.
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PROD = join(ROOT, '.output', 'chrome-mv3');
export const CAPTURES = join(ROOT, 'marketing', 'captures');

export function findChromium() {
  const base = join(homedir(), 'Library/Caches/ms-playwright/chromium-1259/chrome-mac-arm64');
  const app = readdirSync(base).find((name) => name.endsWith('.app'));
  const macos = join(base, app, 'Contents', 'MacOS');
  return join(macos, readdirSync(macos)[0]);
}

/** Chrome's id for an unpacked extension: sha256 of its path, first 32 hex digits mapped to a-p. */
export function extensionId(path) {
  const hex = createHash('sha256').update(path).digest('hex').slice(0, 32);
  return [...hex].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

export const settle = (page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
