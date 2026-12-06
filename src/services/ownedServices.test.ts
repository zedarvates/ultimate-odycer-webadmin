import { beforeEach, describe, expect, it, vi } from 'vitest'
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('./api', () => ({ apiService: api }))
import { getOwnedServices, parseServices, submitOwnedService } from './ownedServices'
const instance = 'a'.repeat(32), request_id = 'b'.repeat(32)
const intent = { instance, request_id, service: 'login' as const, action: 'restart' as const, staff_id: 5, confirmed: true as const }
const state = () => ({ available: true, instance, closing: false, services: ['game', 'login', 'webadmin'].map(id => ({ id, state: 'running', generation: 1 })), jobs: [] })
beforeEach(() => vi.clearAllMocks())
describe('owned service API boundaries', () => {
  it('uses the protected same-origin API and reports an absent host', async () => {
    api.get.mockResolvedValue({ data: { available: false, reason: 'Unowned' } })
    expect(await getOwnedServices()).toEqual({ available: false, reason: 'Unowned' })
    expect(api.get).toHaveBeenCalledWith('/server/services')
  })
  it('rejects partial or ambiguous service scopes instead of enabling controls', () => {
    expect(parseServices(state()).available).toBe(true)
    expect(() => parseServices({ ...state(), instance: 'other' })).toThrow()
    const duplicate = state(); duplicate.services[2].id = 'game'
    expect(() => parseServices(duplicate)).toThrow()
    expect(() => parseServices({ ...state(), closing: 'false' })).toThrow()
  })
  it('sends only the scoped intent, without actor identity, PID, executable or arbitrary command', async () => {
    api.post.mockResolvedValue({ data: { success: true, job: { ...intent, actor_id: 5, status: 'queued' } } })
    expect((await submitOwnedService(intent)).status).toBe('queued')
    expect(api.post).toHaveBeenCalledWith('/server/service-action', { instance, request_id, service: 'login', action: 'restart', confirmed: true })
  })
  it.each([{ actor_id: 6 }, { request_id: 'c'.repeat(32) }, { service: 'game' }, { action: 'stop' }, { status: 'invented' }])('rejects an unrelated or invalid command receipt %j', mismatch => {
    api.post.mockResolvedValue({ data: { success: true, job: { ...intent, actor_id: 5, status: 'queued', ...mismatch } } })
    return expect(submitOwnedService(intent)).rejects.toThrow()
  })
})
