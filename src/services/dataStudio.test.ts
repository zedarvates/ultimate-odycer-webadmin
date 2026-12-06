import corpusText from '../../tests/fixtures/data_studio/contract.json?raw'
import { describe, expect, it, vi } from 'vitest'
vi.mock('./api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
import { parseCell, parseCatalog, parsePage, validateReadRequest } from './dataStudio'

const corpus = JSON.parse(corpusText)
const request = { schema_version: 1, resource_id: 'players:accounts', limit: 50, cursor: null, filters: [] }
describe('data studio contract', () => {
  for (const [i, entry] of corpus.cells.entries()) it(`preserves or rejects cell ${i}`, () => {
    if (entry.valid) expect(parseCell(entry.cell)).toEqual(entry.cell)
    else expect(() => parseCell(entry.cell)).toThrow()
  })
  it('keeps uint64 and nested JSON exact', () => {
    expect(parseCell({ type: 'uint64', value: '18446744073709551615' }).value).toBe('18446744073709551615')
    expect(parseCell({ type: 'json', value: '{"k":18446744073709551615}' }).value).toBe('{"k":18446744073709551615}')
  })
  it('bounds UTF8 bytes and rejects unsafe keys and request additions', () => {
    expect(() => parseCell({ type: 'text', value: 'é'.repeat(32769) })).toThrow()
    expect(() => validateReadRequest({ ...request, sql: 'select 1' })).toThrow()
    expect(() => validateReadRequest({ ...request, limit: 101 })).toThrow()
    expect(() => validateReadRequest({ ...request, filters: Array(17).fill({ field: 'id', op: 'eq', value: { type: 'int64', value: '7' } }) })).toThrow()
  })
  it('rejects fabricated write capabilities and malformed pages', () => {
    expect(() => parseCatalog({ schema_version: 1, resources: [{ writable: true }] })).toThrow()
    expect(() => parsePage({ schema_version: 1, resource_id: 'x', rows: [] })).toThrow()
  })
})
