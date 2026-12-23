import { verifyLicenseKey, type LicenseResult } from './license-provider';
import { isProConfigured } from './pro-config';

const KEY = 'license';

/** A stored licence is checked with the provider again once it is older than this. */
export const RECHECK_AFTER_MS = 24 * 60 * 60 * 1000;

interface StoredLicense {
  key: string;
  valid: boolean;
  /** When the key was last confirmed by the provider (ms since epoch). */
  checkedAt?: number;
}

/** Whether a licence could be entered at all in this build. */
export function canActivate(): boolean {
  return isProConfigured() || import.meta.env.DEV === true;
}

async function readLicense(): Promise<StoredLicense | null> {
  const stored = (await browser.storage.sync.get(KEY))[KEY] as Partial<StoredLicense> | undefined;
  if (!stored || typeof stored !== 'object') return null;
  if (stored.valid !== true || typeof stored.key !== 'string' || stored.key === '') return null;
  return {
    key: stored.key,
    valid: true,
    ...(typeof stored.checkedAt === 'number' && Number.isFinite(stored.checkedAt) ? { checkedAt: stored.checkedAt } : {}),
  };
}

/** Development builds only: the test key is never sent to the provider. */
const isDevKey = (key: string) => import.meta.env.DEV === true && key === 'DEV-PRO';

export async function getProState(): Promise<{ pro: boolean }> {
  if (!canActivate()) return { pro: false };
  try {
    return { pro: (await readLicense()) !== null };
  } catch {
    return { pro: false };
  }
}

export async function activateLicense(key: string): Promise<LicenseResult> {
  const trimmed = key.trim();
  if (!trimmed) return { ok: false, error: 'empty' };

  const result: LicenseResult = isDevKey(trimmed)
    ? { ok: true }
    : await verifyLicenseKey(trimmed).catch(() => ({ ok: false, error: 'network' }));
  if (!result.ok) return { ok: false, error: result.error ?? 'invalid' };

  const stored: StoredLicense = { key: trimmed, valid: true, checkedAt: Date.now() };
  await browser.storage.sync.set({ [KEY]: stored });
  return { ok: true };
}

export async function deactivate(): Promise<void> {
  await browser.storage.sync.remove(KEY);
}

/**
 * Re-validates the stored licence when it was last checked more than a day ago, or never.
 * A key the provider rejects is removed. If the provider cannot be reached the current state is kept,
 * so paying users keep Pro while offline.
 */
export async function refreshLicense(now = Date.now()): Promise<{ pro: boolean; changed: boolean }> {
  let raw: unknown;
  try {
    raw = (await browser.storage.sync.get(KEY))[KEY];
  } catch {
    return { pro: false, changed: false };
  }
  if (raw === undefined) return { pro: false, changed: false };

  const license = await readLicense().catch(() => null);
  if (!license) {
    // Malformed entry: it never granted Pro, so just tidy it away.
    await deactivate().catch(() => {});
    return { pro: false, changed: false };
  }
  if (isDevKey(license.key)) return { pro: true, changed: false };

  const age = license.checkedAt === undefined ? Infinity : now - license.checkedAt;
  if (age >= 0 && age < RECHECK_AFTER_MS) return { pro: true, changed: false };

  const result = await verifyLicenseKey(license.key).catch(() => ({ ok: false, error: 'network' }) as LicenseResult);
  if (result.ok) {
    const stored: StoredLicense = { key: license.key, valid: true, checkedAt: now };
    await browser.storage.sync.set({ [KEY]: stored }).catch(() => {});
    return { pro: true, changed: false };
  }
  if (result.error === 'invalid') {
    await deactivate();
    return { pro: false, changed: true };
  }
  return { pro: true, changed: false };
}
