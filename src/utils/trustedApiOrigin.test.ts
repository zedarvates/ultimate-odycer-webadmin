import { describe, expect, it } from 'vitest'
import { isTrustedApiRequest } from './trustedApiOrigin'

const pageOrigin = 'https://studio.example.test'

describe('isTrustedApiRequest', () => {
  it('allows relative requests on the immutable deployment API', () => {
    expect(isTrustedApiRequest('/auth/login', '/api', '/api', pageOrigin)).toBe(true)
  })

  it('allows the explicitly configured cross-origin API', () => {
    expect(
      isTrustedApiRequest(
        '/server/status',
        'https://api.example.test/api',
        'https://api.example.test/api',
        pageOrigin,
      ),
    ).toBe(true)
  })

  it('rejects a base URL redirected to another origin', () => {
    expect(
      isTrustedApiRequest('/players', 'https://attacker.example/api', '/api', pageOrigin),
    ).toBe(false)
  })

  it('rejects an absolute request URL on another origin', () => {
    expect(
      isTrustedApiRequest('https://attacker.example/collect', '/api', '/api', pageOrigin),
    ).toBe(false)
  })
})
