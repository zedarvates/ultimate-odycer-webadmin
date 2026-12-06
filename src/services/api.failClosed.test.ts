import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AxiosError, AxiosHeaders } from 'axios'
import apiService from './api'
import { readWebAdminRateLimit } from '../utils/webAdminRateLimit'
import { webAdminSessionScope } from '../utils/webAdminSessionScope'

const axiosInstance = vi.hoisted(() => Object.assign(vi.fn(), {
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
  interceptors: {
    request: { use: vi.fn() },
    response: { use: vi.fn() },
  },
}))

vi.mock('axios', async importOriginal => {
  const actual = await importOriginal<typeof import('axios')>()
  return { ...actual, default: { ...actual.default, create: vi.fn(() => axiosInstance) } }
})

const responseError = axiosInstance.interceptors.response.use.mock.calls[0]?.[1] as (error: AxiosError) => Promise<unknown>

function bearer(username: string, lifetime = 3600) {
  const claims = { sub: '7', username, role: 'admin', exp: Math.floor(Date.now() / 1000) + lifetime }
  return 'e30.' + btoa(JSON.stringify(claims)).replace(/=/g, '') + '.test-signature'
}

function unauthorized(token: string, method: 'get' | 'post') {
  const config = { url: '/update/status', method, headers: new AxiosHeaders({ Authorization: 'Bearer ' + token }) }
  return new AxiosError('Unauthorized', undefined, config, undefined, {
    status: 401, statusText: 'Unauthorized', headers: {}, config, data: {},
  })
}

const refreshLimited = { isAxiosError: true, response: { status: 429, headers: { 'retry-after': '5' } } }

describe('ApiService session renewal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
  })

  it('coalesces a throttled renewal and leaves both denied requests unsent', async () => {
    const token = bearer('operator')
    apiService.setAuthToken(token)
    axiosInstance.post.mockRejectedValueOnce(refreshLimited)
    const listener = vi.fn()
    const unsubscribe = apiService.onRefreshRateLimit(listener)
    try {
      const now = Date.now()
      const read = unauthorized(token, 'get')
      const write = unauthorized(token, 'post')
      await Promise.all([
        expect(responseError(read)).rejects.toBe(refreshLimited),
        expect(responseError(write)).rejects.toBe(refreshLimited),
      ])
      expect(axiosInstance.post).toHaveBeenCalledTimes(1)
      expect(axiosInstance).not.toHaveBeenCalled()
      expect(apiService.getAuthToken()).toBe(token)
      expect(listener).toHaveBeenCalledTimes(1)
      const deadline = readWebAdminRateLimit(webAdminSessionScope())
      expect(deadline).toBeGreaterThanOrEqual(now + 5000)

      const later = unauthorized(token, 'get')
      await expect(responseError(later)).rejects.toBe(later)
      expect(axiosInstance.post).toHaveBeenCalledTimes(1)
      expect(readWebAdminRateLimit(webAdminSessionScope())).toBe(deadline)
    } finally {
      unsubscribe()
    }
  })

  it('does not pause a replacement session when an earlier renewal is throttled', async () => {
    const token = bearer('operator')
    const replacement = bearer('new-operator')
    let rejectRenewal!: (error: unknown) => void
    const pending = new Promise<never>((_, reject) => { rejectRenewal = reject })
    apiService.setAuthToken(token)
    axiosInstance.post.mockReturnValueOnce(pending)
    const listener = vi.fn()
    const unsubscribe = apiService.onRefreshRateLimit(listener)
    try {
      const rejection = expect(responseError(unauthorized(token, 'get'))).rejects.toBe(refreshLimited)
      apiService.setAuthToken(replacement)
      rejectRenewal(refreshLimited)
      await rejection

      expect(apiService.getAuthToken()).toBe(replacement)
      expect(readWebAdminRateLimit(webAdminSessionScope())).toBeNull()
      expect(listener).not.toHaveBeenCalled()
    } finally {
      unsubscribe()
    }
  })

  it('still retries an unauthorized read once after successful renewal', async () => {
    const token = bearer('operator')
    const renewed = bearer('operator', 7200)
    apiService.setAuthToken(token)
    axiosInstance.post.mockResolvedValueOnce({ data: { token: renewed } })
    axiosInstance.mockResolvedValueOnce({ data: { success: true } })

    await expect(responseError(unauthorized(token, 'get'))).resolves.toEqual({ data: { success: true } })
    expect(axiosInstance.post).toHaveBeenCalledTimes(1)
    expect(axiosInstance).toHaveBeenCalledTimes(1)
    expect(axiosInstance.mock.calls[0][0].headers.get('Authorization')).toBe('Bearer ' + renewed)
    expect(apiService.getAuthToken()).toBe(renewed)
  })
})

describe('ApiService fail-closed data reads', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it.each([
    ['tickets', () => apiService.getTickets()],
    ['shop items', () => apiService.getShopItems()],
    ['notification channels', () => apiService.getNotificationChannels()],
    ['notification events', () => apiService.getNotificationEvents()],
    ['game rules', () => apiService.getGameRules()],
  ])('propagates the server failure for %s', async (_label, request) => {
    const failure = new Error('Backend unavailable')
    axiosInstance.get.mockRejectedValueOnce(failure)

    await expect(request()).rejects.toBe(failure)
  })

  it('rejects the economy configuration shape instead of treating it as live combat and progression rules', async () => {
    axiosInstance.get.mockResolvedValueOnce({ data: { tax_rate: 0.05, welcome_gems: 100 } })

    await expect(apiService.getGameRules()).rejects.toThrow('contrat des règles du jeu')
  })

  it('does not expose the removed fake VIP mutation', () => {
    expect(apiService).not.toHaveProperty('updatePlayerVip')
  })
})

