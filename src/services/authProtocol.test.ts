import { describe, expect, it } from 'vitest'
import { MFA_MAX_AGE_MS, normalizedSecondFactor, readMfaChallenge, readSessionResponse, readTokenUser } from './authProtocol'

function token(role: string, exp = Math.floor(Date.now() / 1000) + 3600, sub = 42) {
  const encode = (value: unknown) => btoa(JSON.stringify(value)).replaceAll('=', '').replaceAll('+', '-').replaceAll('/', '_')
  return `${encode({ alg: 'none' })}.${encode({ sub, username: 'operator', role, exp })}.fixture-only`
}
describe('authentication response boundaries', () => {
  it('never promotes a pending token to an authenticated user', () => {
    const pending = token('mfa_pending')
    expect(readTokenUser(pending)).toBeNull()
    expect(() => readSessionResponse({ token: pending })).toThrow()
  })
  it('accepts a coherent challenge and bounds its browser lifetime', () => {
    const value = { mfa_required: true, token: token('mfa_pending'), user: { id: 42, username: 'operator', role: 'mfa_pending' } }
    const start = Date.now()
    expect(readMfaChallenge(value)).toMatchObject({ id: 42, username: 'operator', token: value.token })
    expect(readMfaChallenge(value).expiresAt).toBeLessThanOrEqual(start + MFA_MAX_AGE_MS + 20)
  })
  it.each(['admin', 'player', 'unknown'])('does not accept %s as the temporary role', role => {
    expect(() => readMfaChallenge({ mfa_required: true, token: token(role), user: { id: 42, username: 'operator', role } })).toThrow()
  })
  it('rejects expired, mismatched or identity-free challenges', () => {
    for (const value of [
      { mfa_required: true, token: token('mfa_pending') },
      { mfa_required: true, token: token('mfa_pending'), user: { id: 99, username: 'operator', role: 'mfa_pending' } },
      { mfa_required: true, token: token('mfa_pending', Math.floor(Date.now() / 1000) - 1), user: { id: 42, username: 'operator', role: 'mfa_pending' } },
    ]) expect(() => readMfaChallenge(value)).toThrow()
  })
  it('requires the final server identity and keeps the selected account bound', () => {
    const response = { token: token('admin'), user: { id: 42, username: 'operator', role: 'admin' } }
    expect(readSessionResponse(response, true, { id: 42, username: 'operator' }).user.role).toBe('admin')
    expect(() => readSessionResponse(response, true, { id: 99, username: 'operator' })).toThrow()
    expect(() => readSessionResponse({ ...response, user: undefined }, true)).toThrow()
    expect(() => readSessionResponse({ ...response, user: { ...response.user, role: 'viewer' } }, true)).toThrow()
    expect(() => readSessionResponse({ ...response, mfa_required: true }, true)).toThrow()
  })
  it.each(['true', 'false', 1, null])('does not treat malformed MFA flag %j as successful authentication', mfa_required => {
    expect(() => readSessionResponse({ token: token('admin'), user: { id: 42, username: 'operator', role: 'admin' }, mfa_required }, true)).toThrow()
  })
  it('rejects an explicitly unsuccessful challenge even if its identity is coherent', () => {
    expect(() => readMfaChallenge({ success: false, mfa_required: true, token: token('mfa_pending'), user: { id: 42, username: 'operator', role: 'mfa_pending' } })).toThrow()
  })
  it.each(['001234', 'OD-A0B1-C2D3', ' od-a0b1-c2d3 '])('accepts supported second-factor input %s', code => {
    expect(normalizedSecondFactor(code)).toBe(code.trim().toUpperCase())
  })
  it.each(['12345', '1234567', 'abcdef', 'OD-GGGG-XXXX', ''])('refuses unsupported input %s locally', code => {
    expect(() => normalizedSecondFactor(code)).toThrow()
  })
})
