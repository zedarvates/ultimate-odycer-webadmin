import { beforeEach, describe, expect, it, vi } from 'vitest'
import apiService from './api'

const transport = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(),
  interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
}))
vi.mock('axios', () => ({ default: { create: () => transport } }))
beforeEach(() => { vi.resetAllMocks() })

describe('monitoring and investigation response contracts', () => {
  it('propagates unavailable logs rather than declaring a healthy cluster', async () => {
    const failure = new Error('HTTP 503')
    transport.get.mockRejectedValueOnce(failure)
    await expect(apiService.getLogs()).rejects.toBe(failure)
  })

  it('reads the native history endpoint and reports only the observed window', async () => {
    transport.get.mockResolvedValueOnce({ data: { logs: [
      { timestamp: 1791676800, level: 'err', message: 'database refused' },
      { timestamp: 1791676860, level: 'warn', message: 'queue pending' },
    ] } })
    const page = await apiService.getLogs({ level: 'error', limit: 50 })
    expect(page.total).toBe(1)
    expect(page.logs).toEqual([{ id: expect.any(String), timestamp: '2026-10-11T00:00:00.000Z', level: 'error', message: 'database refused', source: 'server' }])
    expect(transport.get).toHaveBeenCalledWith('/server/logs')
  })

  it.each(['<html>dashboard</html>', { logs: [{ message: 'no source time', level: 'info' }] }])('rejects malformed successful history responses', async data => {
    transport.get.mockResolvedValueOnce({ data })
    await expect(apiService.getLogs()).rejects.toThrow()
  })

  it('keeps duplicate log rows addressable and applies pagination within the actual window', async () => {
    transport.get.mockResolvedValueOnce({ data: { logs: [
      { timestamp: '2026-10-11T00:00:00Z', level: 'info', message: 'same' },
      { timestamp: '2026-10-11T00:00:00Z', level: 'info', message: 'same' },
    ], total: 999 } })
    const page = await apiService.getLogs({ limit: 1, offset: 1 })
    expect(page.total).toBe(2)
    expect(page.logs).toHaveLength(1)
    expect(page.logs[0].message).toBe('same')
  })

  it('maps the native player identity without fabricating online state', async () => {
    transport.get.mockResolvedValueOnce({ data: { id: 2, name: 'Native account', level: 1 } })
    const player = await apiService.getPlayer(2)
    expect(player.username).toBe('Native account')
    expect(player.is_online).toBeUndefined()
  })

  it('rejects a player response belonging to another requested account', async () => {
    transport.get.mockResolvedValueOnce({ data: { id: 3, username: 'Other account', level: 1 } })
    await expect(apiService.getPlayer(2)).rejects.toThrow()
  })

  it.each([
    { user_id: 3, deletion_status: 'none' },
    { user_id: 2, deletion_status: 'pending' },
    { user_id: 2, deletion_status: 'unknown' },
  ])('rejects GDPR identity mismatches and incomplete or unknown statuses', async data => {
    transport.get.mockResolvedValueOnce({ data })
    await expect(apiService.getGdprStatus(2)).rejects.toThrow()
  })

  it('retains a genuine absent GDPR request for the selected identity', async () => {
    transport.get.mockResolvedValueOnce({ data: { user_id: 2, deletion_status: 'none' } })
    await expect(apiService.getGdprStatus(2)).resolves.toMatchObject({ user_id: 2, deletion_status: 'none' })
  })

  it.each([
    { sanctions: null },
    { sanctions: [{ id: 1, timestamp: '2026-10-11T00:00:00Z', action: 'unknown', details: 'not a sanction' }] },
    { sanctions: [{ id: 1, timestamp: 'invalid', action: 'ban', details: 'bad timestamp' }] },
  ])('rejects incompatible sanction records before calculating an index', async data => {
    transport.get.mockResolvedValueOnce({ data })
    await expect(apiService.getPlayerSanctions(2)).rejects.toThrow()
  })

  it('does not manufacture sanctions when the authoritative record is empty', async () => {
    transport.get.mockResolvedValueOnce({ data: { sanctions: [] } })
    await expect(apiService.getPlayerSanctions(2)).resolves.toEqual({ sanctions: [] })
  })

  it('uses the native audit actor filter and retains the actor identity in its result', async () => {
    transport.post.mockResolvedValueOnce({ data: { logs: [{ id: 1, timestamp: '2026-10-11T00:00:00Z', event_type: 'login', user_id: '2', description: 'Connected', ip_address: null }], total: 1 } })
    const page = await apiService.getAuditLogs({ userId: '2', limit: 100 })
    expect(transport.post).toHaveBeenCalledWith('/audit/search_logs', { user_id: '2', limit: 100 })
    expect(page.logs[0].user_id).toBe('2')
  })

  it('rejects audit records for another account instead of displaying them in its timeline', async () => {
    transport.post.mockResolvedValueOnce({ data: { logs: [{ id: 1, timestamp: '2026-10-11T00:00:00Z', event_type: 'login', user_id: '9', description: 'Other account' }], total: 1 } })
    await expect(apiService.getAuditLogs({ userId: '2' })).rejects.toThrow()
  })

  it('rejects an HTML audit success instead of treating it as an empty timeline', async () => {
    transport.post.mockResolvedValueOnce({ data: '<html>wrong endpoint</html>' })
    await expect(apiService.getAuditLogs({})).rejects.toThrow()
  })
})
