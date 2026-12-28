/**
 * Shared pure safety & identity utilities used on both client and server.
 */

export function isSafeExternalUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function safeExternalHref(raw?: string | null): string | undefined {
  return isSafeExternalUrl(raw) ? raw!.trim() : undefined;
}

export function safeMailtoHref(email?: string | null): string | undefined {
  if (!email || typeof email !== 'string') return undefined;
  const trimmed = email.trim();
  if (!trimmed || /[\u0000-\u001F\u007F\s<>]/.test(trimmed)) return undefined;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return undefined;
  return `mailto:${trimmed}`;
}

export function isSafeYoutubeVideoId(videoId?: string | null): boolean {
  if (!videoId || typeof videoId !== 'string') return false;
  return /^[a-zA-Z0-9_-]{6,20}$/.test(videoId.trim());
}

export function isAllowedCorsOrigin(
  origin: string | undefined,
  reqHost: string | undefined,
  allowedAppUrl: string | undefined
): boolean {
  if (!origin || typeof origin !== 'string') return false;
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }
  if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') return false;

  if (parsedOrigin.origin === 'http://localhost:3000' || parsedOrigin.origin === 'http://127.0.0.1:3000') {
    return true;
  }

  if (allowedAppUrl) {
    try {
      if (parsedOrigin.origin === new URL(allowedAppUrl).origin) return true;
    } catch {
      // ignore malformed APP_URL
    }
  }

  if (reqHost) {
    const normalizedHost = reqHost.split(',')[0].trim().toLowerCase();
    if (normalizedHost && parsedOrigin.host.toLowerCase() === normalizedHost) {
      return true;
    }
  }

  return false;
}

export function createUniqueId(prefix: string): string {
  const randomPart =
    typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${randomPart}`;
}
