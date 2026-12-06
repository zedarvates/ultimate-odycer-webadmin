import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('./api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
import api from './api'
import { itemRaw, itemReceipt, itemSnapshot } from '../test/itemEditorFixtures'
import { itemEditorService, parseItemSnapshot, parseItemReceipt, validateItemCommand } from './itemEditor'
import type { ItemCommand } from '../types/itemEditor'
const command: ItemCommand = { schema_version: 1, operation_id: '1'.repeat(32), action: 'replace', catalog_key: 'herb_item', expected_live: { kind: 'absent' }, document_json: itemRaw }
beforeEach(() => vi.clearAllMocks())
describe('item editor exact wire and identity', () => {
  it('preserves raw unknown numbers and revision sequences', () => {
    expect(parseItemSnapshot(itemSnapshot).document_json).toBe(itemRaw)
    expect(parseItemReceipt(itemReceipt).sequence).toBe('9007199254740993')
    const validated = validateItemCommand(command)
    if (validated.action !== 'replace') throw new Error('Wrong action')
    expect(validated.document_json).toBe(itemRaw)
  })
  it('rejects mismatched game identities and claimed actors', () => {
    expect(() => parseItemSnapshot({ ...itemSnapshot, runtime_id: 'different' })).toThrow()
    expect(() => validateItemCommand({ ...command, actor_id: '0' })).toThrow()
    expect(() => validateItemCommand({ ...command, expected_live: { kind: 'absent', value: null } })).toThrow()
  })
  it('checks the requested catalog identity after opening', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { ...itemSnapshot, catalog_key: 'other' } })
    await expect(itemEditorService.open('herb_item')).rejects.toThrow()
  })
  it('sends documents as strings and resolves a known indeterminate receipt', async () => {
    vi.mocked(api.post).mockRejectedValue({ isAxiosError: true, response: { status: 503, data: { ...itemReceipt, state: 'indeterminate' } } })
    expect((await itemEditorService.command(command)).state).toBe('indeterminate')
    expect(vi.mocked(api.post).mock.calls[0][1]).toEqual(command)
  })
  it('does not attach a receipt for another operation to the current command', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { ...itemReceipt, operation_id: '2'.repeat(32) } })
    await expect(itemEditorService.command(command)).rejects.toThrow()
  })
})
