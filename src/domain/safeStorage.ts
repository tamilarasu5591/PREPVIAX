/**
 * Versioned safe localStorage wrapper with schema validation and corrupted-payload quarantine.
 * Never crashes the app on malformed JSON or quota errors.
 */
export interface StorageResult<T> {
  value: T;
  recoveredFromCorruption: boolean;
}

function pruneQuarantineKeys(prefix: string, keep = 3): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(prefix)) keys.push(k);
    }
    keys.sort();
    while (keys.length > keep) {
      const oldest = keys.shift();
      if (oldest) window.localStorage.removeItem(oldest);
    }
  } catch {
    // ignore storage errors
  }
}

export function readSafeStorage<T>(
  key: string,
  schemaVersion: number,
  validate: (v: unknown) => v is T,
  fallback: T
): StorageResult<T> {
  const qPrefix = `${key}.quarantine.`;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return { value: fallback, recoveredFromCorruption: false };
    const parsed = JSON.parse(raw) as { v?: number; data?: unknown };
    if (parsed && parsed.v === schemaVersion && validate(parsed.data)) {
      return { value: parsed.data, recoveredFromCorruption: false };
    }
    // Quarantine corrupted or mismatched payload
    window.localStorage.setItem(`${qPrefix}${Date.now()}`, raw);
    pruneQuarantineKeys(qPrefix, 3);
    window.localStorage.removeItem(key);
    return { value: fallback, recoveredFromCorruption: true };
  } catch {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        window.localStorage.setItem(`${qPrefix}${Date.now()}`, raw);
        pruneQuarantineKeys(qPrefix, 3);
      }
      window.localStorage.removeItem(key);
    } catch {
      // Ignore secondary storage errors (e.g. private browsing)
    }
    return { value: fallback, recoveredFromCorruption: true };
  }
}

export function writeSafeStorage<T>(key: string, schemaVersion: number, data: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify({ v: schemaVersion, data }));
    return true;
  } catch {
    return false;
  }
}
