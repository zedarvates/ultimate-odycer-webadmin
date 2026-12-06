import { describe, expect, it } from 'vitest'
import { contentChanges } from './itemContentDiff'
describe('item changes preserve JSON values', () => {
  it('distinguishes absence, null, empty text and exact numbers', () => {
    const changes = contentChanges('{"n":9007199254740993,"a":null,"s":""}', '{"n":18446744073709551615,"b":null,"s":"x"}')
    expect(changes).toEqual([
      { path: '/n', before_json: '9007199254740993', after_json: '18446744073709551615' },
      { path: '/a', before_json: 'null', after_json: null },
      { path: '/s', before_json: '""', after_json: '"x"' },
      { path: '/b', before_json: null, after_json: 'null' },
    ])
  })
})
