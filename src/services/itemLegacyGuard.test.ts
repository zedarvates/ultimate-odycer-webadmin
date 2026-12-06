import { beforeEach, describe, expect, it, vi } from 'vitest'
const transport = vi.hoisted(() => ({ post: vi.fn(), put: vi.fn(), delete: vi.fn(), get: vi.fn(),
  interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } } }))
vi.mock('axios', async original => {
  const real = await original<typeof import('axios')>()
  return { ...real, default: { ...real.default, create: () => transport } }
})
import { apiService } from './api'
import { itemRaw } from '../test/itemEditorFixtures'
beforeEach(() => { transport.post.mockReset(); transport.put.mockReset(); transport.delete.mockReset() })
describe('legacy item client preserves the conditional editor boundary', () => {
  it('refuses unconditional item mutations before a numeric JSON roundtrip', async () => {
    const post = transport.post.mockResolvedValue({ data: {} })
    const put = transport.put.mockResolvedValue({ data: {} })
    const remove = transport.delete.mockResolvedValue({ data: {} })
    const mutations = [
      () => apiService.createTemplate('item', 'herb_item', itemRaw),
      () => apiService.updateTemplate('item', 'herb_item', itemRaw),
      () => apiService.deleteTemplate('item', 'herb_item'),
      () => apiService.saveDraft('item', 'herb_item', itemRaw),
      () => apiService.publishDraft('item', 'herb_item'),
      () => apiService.curateTemplate('item', 'herb_item', true),
      () => apiService.restoreTemplateVersion('item', 'herb_item', 42),
    ]
    for (const run of mutations) await expect(run()).rejects.toThrow('Atelier')
    expect(post).not.toHaveBeenCalled(); expect(put).not.toHaveBeenCalled(); expect(remove).not.toHaveBeenCalled()
  })
  it('retains the registry item import identity after a lost response', async () => {
    const post = transport.post.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({ data: { template_type: 'item', id: 'herb', draft_id: 'd'.repeat(32), draft_revision: 'a'.repeat(64) } })
    const hit = { file: 'item/herb.json', sha256: 'f'.repeat(64), name: 'herb', version: '1', ref: 'a'.repeat(40), family: 'item' }
    await expect(apiService.importRegistryTemplateDraft(hit)).rejects.toThrow()
    await apiService.importRegistryTemplateDraft(hit)
    const first = post.mock.calls[0][1] as Record<string, unknown>, second = post.mock.calls[1][1] as Record<string, unknown>
    expect(typeof first.operation_id).toBe('string'); expect(first.operation_id).toBe(second.operation_id)
    expect(first.draft_id).toBe(second.draft_id); expect(first.expected_live).toEqual({ kind: 'absent' })
  })
})
