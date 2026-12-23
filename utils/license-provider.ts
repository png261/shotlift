import { PRO_CONFIG } from './pro-config';

export interface LicenseResult {
  ok: boolean;
  /** 'invalid': the key is wrong or revoked. 'network': the check could not be completed. */
  error?: string;
}

export const LICENSE_TIMEOUT_MS = 8000;

/**
 * The only place that talks to the licence server (Polar).
 * Sends the licence key, and nothing else about the user, to Polar's public validation endpoint.
 * 200 with status "granted" is valid, 404 is invalid or revoked, anything else means "could not check".
 */
export async function verifyLicenseKey(key: string, timeoutMs = LICENSE_TIMEOUT_MS): Promise<LicenseResult> {
  const { organizationId, benefitId, validateUrl } = PRO_CONFIG.polar;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(validateUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, organization_id: organizationId, benefit_id: benefitId }),
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (response.status === 404) return { ok: false, error: 'invalid' };
    if (response.status !== 200) return { ok: false, error: 'network' };
    const data = (await response.json()) as { status?: unknown } | null;
    if (!data || typeof data !== 'object') return { ok: false, error: 'network' };
    return data.status === 'granted' ? { ok: true } : { ok: false, error: 'invalid' };
  } catch {
    return { ok: false, error: 'network' };
  } finally {
    clearTimeout(timer);
  }
}
