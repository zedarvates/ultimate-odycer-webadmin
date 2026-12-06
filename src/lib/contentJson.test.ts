import { describe, expect, it } from 'vitest'
import text from '../../tests/fixtures/data_studio/item_content_contract.json?raw'
import { parseContentJson, stringifyContentJson, replaceContentField } from './contentJson'
const corpus = JSON.parse(text) as { json_roundtrips: string[]; invalid_json: string[] }

describe('content JSON without numeric loss', () => {
  for (const [i, raw] of corpus.json_roundtrips.entries()) it(`roundtrips document ${i}`, () => {
    expect(stringifyContentJson(parseContentJson(raw))).toBe(raw)
  })
  for (const [i, raw] of corpus.invalid_json.entries()) it(`rejects ambiguous or invalid JSON ${i}`, () => {
    expect(() => parseContentJson(raw)).toThrow()
  })
  it('changes a field without touching unknown values or the game identity', () => {
    const original = parseContentJson(corpus.json_roundtrips[0])
    const changed = replaceContentField(original, ['name'], 'Après')
    expect(stringifyContentJson(changed)).toBe(corpus.json_roundtrips[0].replace('Avant', 'Après'))
    expect(stringifyContentJson(original)).toBe(corpus.json_roundtrips[0])
  })
  it('creates a missing object path and preserves siblings', () => {
    expect(stringifyContentJson(replaceContentField(parseContentJson('{"extra":null}'), ['base_stats', 'value'], { kind: 'number', raw: '9007199254740993' })))
      .toBe('{"extra":null,"base_stats":{"value":9007199254740993}}')
    expect(() => replaceContentField(parseContentJson('{"base_stats":null}'), ['base_stats', 'value'], 'x')).toThrow()
  })
  it('does not interpret prototype names as JavaScript object properties', () => {
    const changed = replaceContentField(parseContentJson('{}'), ['__proto__', 'polluted'], true)
    expect(stringifyContentJson(changed)).toBe('{"__proto__":{"polluted":true}}')
    expect(Object.hasOwn({}, 'polluted')).toBe(false)
  })
  it('enforces depth and UTF-8 byte budgets', () => {
    expect(() => parseContentJson('['.repeat(65) + '0' + ']'.repeat(65))).toThrow()
    expect(() => parseContentJson('"' + 'é'.repeat(32768) + '"')).toThrow()
  })
  it('refuses unsafe number tokens constructed outside the parser', () => {
    expect(() => stringifyContentJson({ kind: 'number', raw: '1,"injected":true' })).toThrow()
    expect(() => replaceContentField(parseContentJson('{}'), [], null)).toThrow()
  })
})
