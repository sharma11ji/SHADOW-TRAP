const RAW_API_URL =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL
    ? String(import.meta.env.VITE_API_URL).trim()
    : '';

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

/**
 * Returns the configured backend API base URL (without trailing slash).
 * When VITE_API_URL is empty, returns '' so requests fall back to the same origin.
 */
export function getApiBase(): string {
  if (!RAW_API_URL) return '';
  return normalizeBaseUrl(RAW_API_URL);
}

/**
 * Returns the WebSocket endpoint URL for multiplayer connections.
 * Converts https:// -> wss:// and http:// -> ws:// and appends /ws.
 * Falls back to the current page origin when VITE_API_URL is empty.
 */
export function getWsUrl(): string {
  const base = getApiBase();
  if (base) {
    if (/^https:\/\//i.test(base)) {
      return `${base.replace(/^https:\/\//i, 'wss://')}/ws`;
    }
    if (/^http:\/\//i.test(base)) {
      return `${base.replace(/^http:\/\//i, 'ws://')}/ws`;
    }
    if (/^wss?:\/\//i.test(base)) {
      return `${base}/ws`;
    }
    return `wss://${base}/ws`;
  }
  if (typeof window === 'undefined') {
    return 'ws://localhost:3000/ws';
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}
