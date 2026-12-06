import { afterEach, describe, expect, it, vi } from 'vitest';
import { isTokenExpired } from './jwt';

const makeToken = (exp: number) => {
  const encode = (value: unknown) =>
    window
      .btoa(JSON.stringify(value))
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

  return `${encode({ alg: 'none' })}.${encode({ sub: 1, username: 'admin', role: 'admin', exp })}.signature`;
};

describe('isTokenExpired', () => {
  afterEach(() => vi.useRealTimers());

  it('treats a token expiring at the current second as expired', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-09T12:00:00Z'));

    expect(isTokenExpired(makeToken(Math.floor(Date.now() / 1000)))).toBe(true);
  });

  it('rejects malformed tokens', () => {
    expect(isTokenExpired('not-a-jwt')).toBe(true);
  });
});
