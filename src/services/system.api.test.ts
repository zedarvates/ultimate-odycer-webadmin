import { beforeEach, describe, expect, it, vi } from 'vitest'
import apiService from './api'

const transport = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(),
  interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
}))
vi.mock('axios', () => ({ default: { create: () => transport } }))
beforeEach(() => { vi.resetAllMocks() })

const resources = [
  ['getSystemChampions', 'champions'], ['getSystemParagons', 'paragons'],
  ['getSystemFactions', 'factions'], ['getSystemBods', 'bods'],
  ['getSystemPeerless', 'peerless'], ['getSystemVirtues', 'virtues'],
  ['getSystemHardware', 'hardware'], ['getSystemClusterHardware', 'cluster-hardware'],
] as const

describe('system API truthfulness', () => {
  it.each(resources)('%s uses the canonical authenticated transport and propagates failures', async (method, resource) => {
    const failure = Object.assign(new Error('Collector unavailable'), { response: { status: 501 } })
    transport.get.mockRejectedValueOnce(failure)
    await expect(apiService[method]()).rejects.toBe(failure)
    expect(transport.get).toHaveBeenCalledExactlyOnceWith(`/system/${resource}`)
  })

  it.each([401, 403, 404, 500, 501, 0])('never creates a guild balance or financial audit after failure %s', async status => {
    const failure = Object.assign(new Error('Read unavailable'), { response: status ? { status } : undefined })
    transport.get.mockRejectedValue(failure)
    await expect(apiService.getGuildBank(42)).rejects.toBe(failure)
    await expect(apiService.getGuildBankAuditLogs(42)).rejects.toBe(failure)
    expect(transport.post).not.toHaveBeenCalled()
  })

  it('preserves a confirmed empty financial audit', async () => {
    transport.get.mockResolvedValueOnce({ data: [] })
    await expect(apiService.getGuildBankAuditLogs(42)).resolves.toEqual([])
  })

  it('accepts a measured empty list and rejects an unproven or mismatched system payload', async () => {
    const snapshot = { source: 'runtime_collectors', collector: 'champions', measured_at_ms: 1793090000000, data: [] }
    transport.get.mockResolvedValueOnce({ data: snapshot })
    await expect(apiService.getSystemChampions()).resolves.toEqual(snapshot)
    for (const data of [[], { ...snapshot, collector: 'bods' }, { ...snapshot, source: 'demo' }, '<html>SPA fallback</html>']) {
      transport.get.mockResolvedValueOnce({ data })
      await expect(apiService.getSystemChampions()).rejects.toThrow(/contrat|mesure/i)
    }
  })
})
