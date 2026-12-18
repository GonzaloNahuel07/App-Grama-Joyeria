import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_LOGIN_ATTEMPTS,
  clearLoginAttempts,
  formatSafeAuthError,
  getLoginLockoutRemainingSeconds,
  hashLocalPasscode,
  recordLoginFailure,
} from './localAuthSecurity';

describe('localAuthSecurity', () => {
  beforeEach(() => {
    clearLoginAttempts();
  });

  it('hashes trimmed passcodes deterministically without returning plaintext', () => {
    const hashA = hashLocalPasscode('Grama2026!');
    const hashB = hashLocalPasscode('  Grama2026!  ');
    const hashOther = hashLocalPasscode('OtraClave99');

    expect(hashA).toBe(hashB);
    expect(hashA).not.toBe('Grama2026!');
    expect(hashA).not.toBe(hashOther);
  });

  it('locks authentication temporarily after MAX_LOGIN_ATTEMPTS failed tries and resets after expiry', () => {
    const t0 = 1_000_000;
    for (let i = 1; i < MAX_LOGIN_ATTEMPTS; i += 1) {
      const state = recordLoginFailure(t0 + i * 100);
      expect(state.lockoutSeconds).toBe(0);
      expect(state.attemptsRemaining).toBe(MAX_LOGIN_ATTEMPTS - i);
    }

    const locked = recordLoginFailure(t0 + 1000);
    expect(locked.attemptsRemaining).toBe(0);
    expect(locked.lockoutSeconds).toBe(60);
    expect(getLoginLockoutRemainingSeconds(t0 + 31_000)).toBe(30);
    expect(getLoginLockoutRemainingSeconds(t0 + 62_000)).toBe(0);
  });

  it('clears failure counters on success and sanitizes Supabase invalid credentials error', () => {
    recordLoginFailure(1000);
    clearLoginAttempts();
    expect(getLoginLockoutRemainingSeconds(2000)).toBe(0);

    expect(formatSafeAuthError(new Error('Invalid login credentials'))).toBe(
      'Correo o contraseña incorrectos.',
    );
  });
});
