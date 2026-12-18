const FAILED_ATTEMPTS_KEY = 'grama.auth.failures.v1';

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_MS = 60_000;

interface FailureRecord {
  count: number;
  lockedUntil: number | null;
}

const memoryFallback = new Map<string, string>();

function readStorageItem(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(key);
    }
  } catch {
    // Fall back to in-memory tracking when sessionStorage is unavailable.
  }
  return memoryFallback.get(key) ?? null;
}

function writeStorageItem(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(key, value);
      return;
    }
  } catch {
    // Fall back to in-memory tracking when sessionStorage is unavailable.
  }
  memoryFallback.set(key, value);
}

function removeStorageItem(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(key);
      return;
    }
  } catch {
    // Fall back to in-memory tracking.
  }
  memoryFallback.delete(key);
}

/**
 * Computes a deterministic salted digest in pure JS so passcode hashing works on both HTTP LAN and HTTPS contexts.
 */
export function hashLocalPasscode(raw: string): string {
  const normalized = raw.trim();
  const salted = `grama-joyeria::v1::${normalized}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;

  for (let i = 0; i < salted.length; i += 1) {
    const code = salted.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i + 1) << 3);
    h2 = Math.imul(h2, 0x85ebca6b);
  }

  h1 ^= h2 >>> 13;
  h1 = Math.imul(h1, 0xc2b2ae35);
  h2 ^= h1 >>> 15;
  h2 = Math.imul(h2, 0x27d4eb2f);

  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function readFailureRecord(): FailureRecord {
  const raw = readStorageItem(FAILED_ATTEMPTS_KEY);
  if (!raw) return { count: 0, lockedUntil: null };
  try {
    const parsed = JSON.parse(raw) as Partial<FailureRecord>;
    return {
      count: typeof parsed.count === 'number' ? parsed.count : 0,
      lockedUntil: typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : null,
    };
  } catch {
    return { count: 0, lockedUntil: null };
  }
}

function writeFailureRecord(record: FailureRecord): void {
  writeStorageItem(FAILED_ATTEMPTS_KEY, JSON.stringify(record));
}

/**
 * Returns remaining lockout duration in whole seconds, or 0 when login attempts are allowed.
 */
export function getLoginLockoutRemainingSeconds(nowMs = Date.now()): number {
  const record = readFailureRecord();
  if (!record.lockedUntil) return 0;

  const remainingMs = record.lockedUntil - nowMs;
  if (remainingMs <= 0) {
    writeFailureRecord({ count: 0, lockedUntil: null });
    return 0;
  }

  return Math.ceil(remainingMs / 1000);
}

/**
 * Records a failed sign-in attempt and engages a temporary lockout after exceeding MAX_LOGIN_ATTEMPTS.
 */
export function recordLoginFailure(nowMs = Date.now()): {
  attemptsRemaining: number;
  lockoutSeconds: number;
} {
  const current = readFailureRecord();
  if (current.lockedUntil && current.lockedUntil > nowMs) {
    return {
      attemptsRemaining: 0,
      lockoutSeconds: Math.ceil((current.lockedUntil - nowMs) / 1000),
    };
  }

  const baseCount = current.lockedUntil && current.lockedUntil <= nowMs ? 0 : current.count;
  const nextCount = baseCount + 1;

  if (nextCount >= MAX_LOGIN_ATTEMPTS) {
    const lockedUntil = nowMs + LOGIN_LOCKOUT_MS;
    writeFailureRecord({ count: nextCount, lockedUntil });
    return {
      attemptsRemaining: 0,
      lockoutSeconds: Math.ceil(LOGIN_LOCKOUT_MS / 1000),
    };
  }

  writeFailureRecord({ count: nextCount, lockedUntil: null });
  return {
    attemptsRemaining: MAX_LOGIN_ATTEMPTS - nextCount,
    lockoutSeconds: 0,
  };
}

/**
 * Resets failed sign-in counters after a successful authentication.
 */
export function clearLoginAttempts(): void {
  removeStorageItem(FAILED_ATTEMPTS_KEY);
}

/**
 * Maps provider-level authentication errors to safe, non-leaky Spanish messages.
 */
export function formatSafeAuthError(error: unknown): string {
  const raw = error instanceof Error ? error.message : '';
  const lower = raw.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Correo o contraseña incorrectos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'El correo de acceso todavía no fue confirmado.';
  }
  if (lower.includes('too many requests') || lower.includes('rate limit')) {
    return 'Demasiados intentos en poco tiempo. Esperá un momento antes de reintentar.';
  }

  return raw || 'No pudimos validar tus credenciales.';
}
