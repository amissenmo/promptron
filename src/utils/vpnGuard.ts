export type RegionDetectionSource = 'cloudflare' | 'header' | 'unknown';

export interface NetworkRegionStatus {
  countryCode: string | null;
  isRestrictedRegion: boolean;
  detectionSource: RegionDetectionSource;
}

export type VpnGateState = 'restricted' | 'safe' | 'unverified';

/**
 * ISO 3166-1 alpha-2 country codes facing strict account-ban policies from major
 * Western AI providers (OpenAI, Google Gemini, Anthropic Claude, xAI Grok).
 */
export const RESTRICTED_REGION_CODES = ['IR', 'CU', 'KP', 'SY'] as const;

const RESTRICTED_SET = new Set<string>(RESTRICTED_REGION_CODES);

/**
 * Cloudflare / proxy pseudo-country codes that do not represent a real country
 * (XX = unknown, T1 = Tor exit node, A1 = anonymous proxy, A2 = satellite).
 */
const UNKNOWN_PSEUDO_CODES = new Set<string>(['XX', 'T1', 'A1', 'A2']);

/**
 * Session-only storage key for Anti-Ban Shield bypass.
 * Intentionally bound strictly to `sessionStorage` (never `localStorage`) so
 * protection always re-arms on every new browser session/tab.
 */
export const VPN_SHIELD_SESSION_BYPASS_KEY =
  'promptron_vpn_shield_session_bypass_v1';

export const DEFAULT_REGION_CHECK_TIMEOUT_MS = 2000;

function extractHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  targetName: string
): string | null {
  const lowerTarget = targetName.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lowerTarget) {
      if (Array.isArray(value)) {
        return value[0] ? String(value[0]) : null;
      }
      if (typeof value === 'string') {
        return value;
      }
    }
  }
  return null;
}

function normalizeIsoCountryCode(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cleaned)) return null;
  if (UNKNOWN_PSEUDO_CODES.has(cleaned)) return null;
  return cleaned;
}

/**
 * Pure, dependency-free region detector inspecting Cloudflare / proxy headers.
 * Used by `GET /api/network/region` in `server.ts` and deterministic unit tests.
 */
export function detectRegionFromHeaders(
  headers: Record<string, string | string[] | undefined>
): NetworkRegionStatus {
  const cfCountry = normalizeIsoCountryCode(
    extractHeaderValue(headers, 'cf-ipcountry')
  );
  if (cfCountry) {
    return {
      countryCode: cfCountry,
      isRestrictedRegion: RESTRICTED_SET.has(cfCountry),
      detectionSource: 'cloudflare',
    };
  }

  const fallbackCountry = normalizeIsoCountryCode(
    extractHeaderValue(headers, 'x-vercel-ip-country') ||
      extractHeaderValue(headers, 'x-country-code')
  );
  if (fallbackCountry) {
    return {
      countryCode: fallbackCountry,
      isRestrictedRegion: RESTRICTED_SET.has(fallbackCountry),
      detectionSource: 'header',
    };
  }

  return {
    countryCode: null,
    isRestrictedRegion: false,
    detectionSource: 'unknown',
  };
}

/**
 * Maps a `NetworkRegionStatus` response into one of the 3 Anti-Ban Safety Gate UI states:
 * - `'restricted'` (Case 1): Restricted country detected (`IR`, `CU`, `KP`, `SY`) -> lock launch by default
 * - `'safe'`       (Case 2): Non-restricted country verified -> green protected status
 * - `'unverified'` (Case 3): Header unavailable (local/preview) -> amber manual VPN checklist
 */
export function classifyVpnGateState(
  status: NetworkRegionStatus | null | undefined
): VpnGateState {
  if (!status) return 'unverified';
  if (status.isRestrictedRegion) return 'restricted';
  if (status.detectionSource !== 'unknown' && status.countryCode) {
    return 'safe';
  }
  return 'unverified';
}

/**
 * Non-blocking, timeout-bounded (`2000ms`) client fetch to `GET /api/network/region`.
 * Guarantees zero impact on core platform accessibility whether VPN is ON or OFF.
 */
export async function fetchNetworkRegionStatus(options?: {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<NetworkRegionStatus> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_REGION_CHECK_TIMEOUT_MS;
  const fetchFn = options?.fetchImpl ?? (typeof fetch === 'function' ? fetch : null);

  if (!fetchFn) {
    return {
      countryCode: null,
      isRestrictedRegion: false,
      detectionSource: 'unknown',
    };
  }

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => {
    controller?.abort();
  }, timeoutMs);

  try {
    const res = await fetchFn('/api/network/region', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
      },
      signal: controller?.signal,
    });
    if (!res.ok) {
      return {
        countryCode: null,
        isRestrictedRegion: false,
        detectionSource: 'unknown',
      };
    }
    const data = (await res.json()) as Partial<NetworkRegionStatus>;
    const normalizedCode = normalizeIsoCountryCode(
      typeof data.countryCode === 'string' ? data.countryCode : null
    );
    const detectionSource: RegionDetectionSource =
      data.detectionSource === 'cloudflare' ||
      data.detectionSource === 'header' ||
      data.detectionSource === 'unknown'
        ? data.detectionSource
        : 'unknown';

    return {
      countryCode: normalizedCode,
      isRestrictedRegion:
        typeof data.isRestrictedRegion === 'boolean'
          ? data.isRestrictedRegion
          : Boolean(normalizedCode && RESTRICTED_SET.has(normalizedCode)),
      detectionSource: normalizedCode ? detectionSource : 'unknown',
    };
  } catch {
    return {
      countryCode: null,
      isRestrictedRegion: false,
      detectionSource: 'unknown',
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface SessionStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveSessionStorage(
  customStorage?: SessionStorageLike | null
): SessionStorageLike | null {
  if (customStorage !== undefined) return customStorage;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // ignore private-browsing storage restrictions
  }
  return null;
}

export function isVpnShieldSessionBypassEnabled(
  storage?: SessionStorageLike | null
): boolean {
  const s = resolveSessionStorage(storage);
  if (!s) return false;
  try {
    return s.getItem(VPN_SHIELD_SESSION_BYPASS_KEY) === '1';
  } catch {
    return false;
  }
}

export function setVpnShieldSessionBypass(
  enabled: boolean,
  storage?: SessionStorageLike | null
): void {
  const s = resolveSessionStorage(storage);
  if (!s) return;
  try {
    if (enabled) {
      s.setItem(VPN_SHIELD_SESSION_BYPASS_KEY, '1');
    } else {
      s.removeItem(VPN_SHIELD_SESSION_BYPASS_KEY);
    }
  } catch {
    // ignore storage errors
  }
}
