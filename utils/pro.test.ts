import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { verifyLicenseKey } from './license-provider';
import { RECHECK_AFTER_MS, activateLicense, canActivate, deactivate, getProState, refreshLicense } from './pro';
import { PRO_CONFIG, isProConfigured } from './pro-config';

// Unit tests run outside a development build, so they see what a production build sees.
let data: Record<string, unknown> = {};
(globalThis as Record<string, unknown>).browser = {
  storage: {
    sync: {
      get: async (key: string) => (key in data ? { [key]: data[key] } : {}),
      set: async (items: Record<string, unknown>) => void Object.assign(data, items),
      remove: async (key: string) => void delete data[key],
    },
  },
};

type Call = { url: string; init: RequestInit };
let calls: Call[] = [];
const realFetch = globalThis.fetch;
function mockFetch(handler: (call: Call) => Response | Promise<Response>) {
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    const call = { url: String(url), init };
    calls.push(call);
    return handler(call);
  }) as unknown as typeof fetch;
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const granted = () => json(200, { status: 'granted' });
const notFound = () => json(404, { error: 'ResourceNotFound' });
const offline = () => {
  throw new TypeError('Failed to fetch');
};

beforeEach(() => {
  data = {};
  calls = [];
  mockFetch(() => {
    throw new Error('unexpected fetch');
  });
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

describe('configuration', () => {
  test('Polar is configured and holds no secret', () => {
    expect(isProConfigured()).toBe(true);
    expect(canActivate()).toBe(true);
    expect(PRO_CONFIG.priceLabel).toBe('$9 once');
    expect(PRO_CONFIG.checkoutUrl).toStartWith('https://buy.polar.sh/polar_cl_');
    expect(PRO_CONFIG.polar.validateUrl).toBe('https://api.polar.sh/v1/customer-portal/license-keys/validate');
    expect(JSON.stringify(PRO_CONFIG)).not.toMatch(/polar_(oat|pat|at)_|bearer|secret|token/i);
  });
});

describe('verifyLicenseKey', () => {
  test('sends only the key and the public ids, without credentials', async () => {
    mockFetch(granted);
    expect(await verifyLicenseKey('SHOT-1234')).toEqual({ ok: true });
    expect(calls).toHaveLength(1);
    const { url, init } = calls[0]!;
    expect(url).toBe(PRO_CONFIG.polar.validateUrl);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(init.credentials).toBe('omit');
    expect(JSON.parse(String(init.body))).toEqual({
      key: 'SHOT-1234',
      organization_id: PRO_CONFIG.polar.organizationId,
      benefit_id: PRO_CONFIG.polar.benefitId,
    });
  });
  test('404 is invalid', async () => {
    mockFetch(notFound);
    expect(await verifyLicenseKey('SHOT-NOPE')).toEqual({ ok: false, error: 'invalid' });
  });
  test('200 with a status other than granted is invalid', async () => {
    for (const status of ['revoked', 'disabled', undefined]) {
      mockFetch(() => json(200, { status }));
      expect(await verifyLicenseKey('SHOT-OLD')).toEqual({ ok: false, error: 'invalid' });
    }
  });
  test('a network error is "could not check"', async () => {
    mockFetch(offline);
    expect(await verifyLicenseKey('SHOT-1234')).toEqual({ ok: false, error: 'network' });
  });
  test('5xx, 422 and 429 are "could not check", not invalid', async () => {
    for (const status of [500, 502, 503, 422, 429, 401]) {
      mockFetch(() => json(status, { detail: 'x' }));
      expect(await verifyLicenseKey('SHOT-1234')).toEqual({ ok: false, error: 'network' });
    }
  });
  test('an unreadable 200 body is "could not check"', async () => {
    mockFetch(() => new Response('<html>', { status: 200 }));
    expect(await verifyLicenseKey('SHOT-1234')).toEqual({ ok: false, error: 'network' });
  });
  test('times out and aborts the request', async () => {
    let aborted = false;
    mockFetch(
      ({ init }) =>
        new Promise<Response>((_, reject) => {
          init.signal!.addEventListener('abort', () => {
            aborted = true;
            reject(new DOMException('aborted', 'AbortError'));
          });
        }),
    );
    const started = Date.now();
    expect(await verifyLicenseKey('SHOT-SLOW', 30)).toEqual({ ok: false, error: 'network' });
    expect(aborted).toBe(true);
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe('activateLicense', () => {
  test('a valid key is stored with only key, valid and checkedAt', async () => {
    mockFetch(granted);
    const before = Date.now();
    expect(await activateLicense('  SHOT-1234  ')).toEqual({ ok: true });
    const stored = data.license as Record<string, unknown>;
    expect(Object.keys(stored).sort()).toEqual(['checkedAt', 'key', 'valid']);
    expect(stored.key).toBe('SHOT-1234');
    expect(stored.valid).toBe(true);
    expect(stored.checkedAt as number).toBeGreaterThanOrEqual(before);
    expect(await getProState()).toEqual({ pro: true });
  });
  test('an invalid key stores nothing', async () => {
    mockFetch(notFound);
    expect(await activateLicense('SHOT-NOPE')).toEqual({ ok: false, error: 'invalid' });
    expect(data).toEqual({});
    expect(await getProState()).toEqual({ pro: false });
  });
  test('a failed check stores nothing', async () => {
    mockFetch(offline);
    expect(await activateLicense('SHOT-1234')).toEqual({ ok: false, error: 'network' });
    expect(data).toEqual({});
  });
  test('an empty key is refused without a request', async () => {
    expect(await activateLicense('   ')).toEqual({ ok: false, error: 'empty' });
    expect(calls).toHaveLength(0);
  });
  test('the development key is an ordinary key outside development builds', async () => {
    mockFetch(notFound);
    expect(await activateLicense('DEV-PRO')).toEqual({ ok: false, error: 'invalid' });
    expect(calls).toHaveLength(1);
    expect(await getProState()).toEqual({ pro: false });
  });
  test('deactivate removes the stored licence', async () => {
    data.license = { key: 'SHOT-1234', valid: true, checkedAt: Date.now() };
    await deactivate();
    expect(data).toEqual({});
    expect(await getProState()).toEqual({ pro: false });
  });
});

describe('getProState', () => {
  test('only a stored, validated key counts', async () => {
    expect(await getProState()).toEqual({ pro: false });
    data.license = { key: 'K', valid: false };
    expect(await getProState()).toEqual({ pro: false });
    data.license = { key: '', valid: true };
    expect(await getProState()).toEqual({ pro: false });
    data.license = 'yes';
    expect(await getProState()).toEqual({ pro: false });
    data.license = { key: 'K', valid: true, checkedAt: 1 };
    expect(await getProState()).toEqual({ pro: true });
  });
});

describe('refreshLicense', () => {
  const now = 1_800_000_000_000;
  const stale = now - RECHECK_AFTER_MS - 1;

  test('nothing stored: no request', async () => {
    expect(await refreshLicense(now)).toEqual({ pro: false, changed: false });
    expect(calls).toHaveLength(0);
  });
  test('a fresh licence is not checked again', async () => {
    data.license = { key: 'SHOT-1234', valid: true, checkedAt: now - 60_000 };
    expect(await refreshLicense(now)).toEqual({ pro: true, changed: false });
    expect(calls).toHaveLength(0);
  });
  test('a stale licence that is still valid gets a new checkedAt', async () => {
    mockFetch(granted);
    data.license = { key: 'SHOT-1234', valid: true, checkedAt: stale };
    expect(await refreshLicense(now)).toEqual({ pro: true, changed: false });
    expect(calls).toHaveLength(1);
    expect(data.license).toEqual({ key: 'SHOT-1234', valid: true, checkedAt: now });
  });
  test('a stale licence that is now invalid is removed', async () => {
    mockFetch(notFound);
    data.license = { key: 'SHOT-REVOKED', valid: true, checkedAt: stale };
    expect(await refreshLicense(now)).toEqual({ pro: false, changed: true });
    expect(data).toEqual({});
    expect(await getProState()).toEqual({ pro: false });
  });
  test('offline keeps the current state and the old checkedAt', async () => {
    mockFetch(offline);
    data.license = { key: 'SHOT-1234', valid: true, checkedAt: stale };
    expect(await refreshLicense(now)).toEqual({ pro: true, changed: false });
    expect(data.license).toEqual({ key: 'SHOT-1234', valid: true, checkedAt: stale });
    mockFetch(() => json(503, {}));
    expect(await refreshLicense(now)).toEqual({ pro: true, changed: false });
    expect(await getProState()).toEqual({ pro: true });
  });
  test('a hand-written flag without checkedAt is checked and removed', async () => {
    mockFetch(notFound);
    data.license = { key: 'FAKE', valid: true };
    expect(await getProState()).toEqual({ pro: true });
    expect(await refreshLicense(now)).toEqual({ pro: false, changed: true });
    expect(calls).toHaveLength(1);
    expect(data).toEqual({});
  });
  test('a checkedAt in the future is not trusted', async () => {
    mockFetch(notFound);
    data.license = { key: 'FAKE', valid: true, checkedAt: now + 10 * RECHECK_AFTER_MS };
    expect(await refreshLicense(now)).toEqual({ pro: false, changed: true });
  });
  test('a malformed entry is tidied away without a request', async () => {
    data.license = { key: 'K', valid: 'yes' };
    expect(await refreshLicense(now)).toEqual({ pro: false, changed: false });
    expect(data).toEqual({});
    expect(calls).toHaveLength(0);
  });
});
