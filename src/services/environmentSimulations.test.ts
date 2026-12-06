import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from './api'
import { environmentSimulations, parseEnvironmentCatalog, parseEnvironmentConfig, parseEnvironmentList } from './environmentSimulations'
import { environmentCatalogFixture as catalog, environmentConfigFixture as config,
  environmentListFixture as list, environmentOptionsFixture as options } from '../test/environmentSimulationsFixtures'

vi.mock('./api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
const requestId = '1'.repeat(32)
beforeEach(() => { vi.resetAllMocks() })

describe('Environmental administration client contract', () => {
  it('preserves uint64 strings and rejects lossy numeric identifiers', () => {
    expect(parseEnvironmentCatalog(catalog).players[0].id).toBe('9007199254740993')
    expect(parseEnvironmentList(list).entries[0].id).toBe('9007199254740993')
    expect(() => parseEnvironmentList({ ...list, entries: [{ ...list.entries[0], id: 9007199254740992 }] })).toThrow()
    expect(() => parseEnvironmentConfig({ ...config, revision: '18446744073709551616' })).toThrow()
    expect(() => parseEnvironmentConfig({ ...config, revision: '07' })).toThrow()
  })
  it('requires explicit readiness and refuses physical capability in visual-only v1', () => {
    expect(() => parseEnvironmentCatalog({ ...catalog, visual_ready: undefined })).toThrow()
    expect(() => parseEnvironmentCatalog({ ...catalog, physical_ready: true })).toThrow()
    expect(() => parseEnvironmentCatalog({ ...catalog, schema_version: 2 })).toThrow()
  })
  it('refuses unknown fields, duplicate zones and configurations outside safety caps', () => {
    expect(() => parseEnvironmentConfig({ ...config, options: { ...options, physical_enabled: true } })).toThrow()
    expect(() => parseEnvironmentConfig({ ...config, options: { ...options, ttl_seconds: 3601 } })).toThrow()
    expect(() => parseEnvironmentConfig({ ...config, applied_revision: '8' })).toThrow()
    expect(() => parseEnvironmentCatalog({ ...catalog, zones: [catalog.zones[0], catalog.zones[0]] })).toThrow()
    expect(() => parseEnvironmentList({ ...list, entries: Array(33).fill(list.entries[0]) })).toThrow()
  })
  it('loads real API paths and never supplies readiness defaults on an error', async () => {
    vi.mocked(api.get).mockImplementation(async url => ({ data: url.endsWith('/catalog') ? catalog : url.endsWith('/config') ? config : list }))
    const loaded = await environmentSimulations.load()
    expect(loaded.catalog.visual_ready).toBe(true)
    expect(api.get).toHaveBeenCalledWith('/admin/environment-simulations/list?limit=32')
    vi.mocked(api.get).mockRejectedValue(new Error('404'))
    await expect(environmentSimulations.load()).rejects.toThrow('404')
  })
  it('sends expected revision and stable request id for saved configuration', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { state: 'queued', request_id: requestId } })
    const payload = { request_id: requestId, expected_revision: '7', options }
    expect((await environmentSimulations.save(payload)).state).toBe('queued')
    expect(api.post).toHaveBeenCalledWith('/admin/environment-simulations/config', payload, { _retry: true })
  })
  it('refuses invalid outgoing payloads without any network mutation', async () => {
    await expect(environmentSimulations.save({ request_id: requestId, expected_revision: '7', options: { ...options, ttl_seconds: 0 } })).rejects.toThrow()
    await expect(environmentSimulations.command({ request_id: requestId, boot_id: '10', simulation_id: '1', expected_generation: '2', expected_revision: '4', action: 'destroy' } as never)).rejects.toThrow()
    expect(api.post).not.toHaveBeenCalled()
  })
  it('uses server-assigned group or character references and visual mode only', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { state: 'queued', request_id: requestId } })
    const payload = { request_id: requestId, expected_revision: '7', boot_id: '10', world: 0, zone: 7,
      partition: '0', content_hash: 'a'.repeat(64), mode: 'visual' as const,
      audience: { kind: 'player' as const, character_id: '9007199254740993' }, admission: 'frozen_at_t' as const,
      ttl_seconds: 300, priority: 0 }
    await environmentSimulations.start(payload)
    expect(api.post).toHaveBeenCalledWith('/admin/environment-simulations/start', payload, { _retry: true })
    await expect(environmentSimulations.start({ ...payload, mode: 'physical' } as never)).rejects.toThrow()
  })
  it('checks exact request identity and rejects inconsistent successful responses', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { state: 'applied', request_id: '2'.repeat(32), generation: '3', revision: '5' } })
    await expect(environmentSimulations.save({ request_id: requestId, expected_revision: '7', options })).rejects.toThrow()
    vi.mocked(api.get).mockResolvedValue({ data: { state: 'applied', request_id: requestId } })
    await expect(environmentSimulations.status(requestId)).rejects.toThrow()
  })
  it('polls read-only status and uses a bounded keyset cursor', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { state: 'refused', request_id: requestId, code: 'RevisionConflict' } })
    expect((await environmentSimulations.status(requestId)).state).toBe('refused')
    expect(api.get).toHaveBeenCalledWith(`/admin/environment-simulations/requests/${requestId}`)
    vi.mocked(api.get).mockResolvedValue({ data: list })
    await environmentSimulations.list('9007199254740993')
    expect(api.get).toHaveBeenLastCalledWith('/admin/environment-simulations/list?after_id=9007199254740993&limit=32')
    expect(api.post).not.toHaveBeenCalled()
  })
  it('does not automatically replay a layer command through another refreshed identity', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { state: 'queued', request_id: requestId } })
    const payload = { request_id: requestId, boot_id: '10', simulation_id: '1', expected_generation: '2', expected_revision: '4', action: 'pause' as const }
    await environmentSimulations.command(payload)
    expect(api.post).toHaveBeenCalledWith('/admin/environment-simulations/command', payload, { _retry: true })
  })
})
