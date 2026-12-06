import { beforeEach, describe, expect, it, vi } from 'vitest'
import apiService from './api'

const transport = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(),
  interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
}))
vi.mock('axios', () => ({ default: { create: () => transport } }))
beforeEach(() => { vi.resetAllMocks() })

const nativeEntry = { id: 42, rank: 1, name: 'Senda', value: 0, class: null, level: 0 }

describe('ranking API contracts', () => {
  it.each([
    { name: 'categories after HTTP 403', read: () => apiService.getRankingCategories(), failure: new Error('HTTP 403') },
    { name: 'categories after a network failure', read: () => apiService.getRankingCategories(), failure: new Error('Network unavailable') },
    { name: 'list after HTTP 503', read: () => apiService.getRankingList('level'), failure: new Error('HTTP 503') },
    { name: 'list after a network failure', read: () => apiService.getRankingList('gold'), failure: new Error('Network unavailable') },
  ])('propagates $name without creating a fallback ranking', async ({ read, failure }) => {
    transport.get.mockRejectedValueOnce(failure)
    await expect(read()).rejects.toBe(failure)
  })

  it('reads the native category endpoint without advertising browser-made categories', async () => {
    const categories = [{ id: 'level', name: 'Niveau' }, { id: 'gold', name: 'Richesse' }]
    transport.get.mockResolvedValueOnce({ data: categories })
    expect(await apiService.getRankingCategories()).toEqual(categories)
    expect(transport.get).toHaveBeenCalledWith('/ranking/categories')
  })

  it('preserves native identity, rank and a zero score without promoting the static category label to character class', async () => {
    transport.get.mockResolvedValueOnce({ data: [{ ...nativeEntry, class: 'Marchand' }] })
    const [entry] = await apiService.getRankingList('gold', 25)
    expect(transport.get).toHaveBeenCalledWith('/ranking/gold?limit=25')
    expect(entry).toEqual({ id: 42, rank: 1, name: 'Senda', value: 0, level: 0 })
    expect(entry.class).toBeUndefined()
  })

  it('accepts a confirmed empty list from the native array contract', async () => {
    transport.get.mockResolvedValueOnce({ data: [] })
    await expect(apiService.getRankingList('level')).resolves.toEqual([])
    expect(transport.get).toHaveBeenCalledWith('/ranking/level?limit=50')
  })

  it.each([
    { name: 'HTML', data: '<html>application shell</html>' },
    { name: 'an unrelated envelope', data: { categories: [] } },
    { name: 'missing category identity', data: [{ name: 'Niveau' }] },
    { name: 'duplicate categories', data: [{ id: 'gold', name: 'Or' }, { id: 'gold', name: 'Richesse' }] },
  ])('rejects categories with $name', async ({ data }) => {
    transport.get.mockResolvedValueOnce({ data })
    await expect(apiService.getRankingCategories()).rejects.toThrow()
  })

  it.each([
    { name: 'HTML', data: '<html>application shell</html>' },
    { name: 'the native unimplemented category placeholder', data: { category: 'achievements', page: 1, limit: 50, total_count: 0, entries: [] } },
    { name: 'legacy invented fields', data: [{ rank: 1, character_name: 'AetherKnight', score: 9980 }] },
    { name: 'a numeric string score', data: [{ ...nativeEntry, value: '10' }] },
    { name: 'an unsafe rounded score', data: [{ ...nativeEntry, value: Number.MAX_SAFE_INTEGER + 1 }] },
    { name: 'negative metadata', data: [{ ...nativeEntry, level: -1 }] },
    { name: 'duplicate player identities', data: [nativeEntry, { ...nativeEntry, rank: 2 }] },
    { name: 'duplicate ranks', data: [nativeEntry, { ...nativeEntry, id: 43 }] },
  ])('rejects rankings with $name instead of treating them as an observed podium', async ({ data }) => {
    transport.get.mockResolvedValueOnce({ data })
    await expect(apiService.getRankingList('level')).rejects.toThrow()
  })

  it.each(['', '../stats', 'stats', 'recalculate'])('rejects category %j before issuing a request', async category => {
    await expect(apiService.getRankingList(category)).rejects.toThrow()
    expect(transport.get).not.toHaveBeenCalled()
  })

  it.each([0, 101, 1.5])('rejects limit %s before issuing a request', async limit => {
    await expect(apiService.getRankingList('level', limit)).rejects.toThrow()
    expect(transport.get).not.toHaveBeenCalled()
  })

  it('rejects a response exceeding the requested window', async () => {
    transport.get.mockResolvedValueOnce({ data: [nativeEntry, { ...nativeEntry, id: 43, rank: 2 }] })
    await expect(apiService.getRankingList('level', 1)).rejects.toThrow()
  })
})
