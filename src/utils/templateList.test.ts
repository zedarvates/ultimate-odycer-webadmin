import { describe, expect, it } from 'vitest'
import { resolveTemplateList } from './templateList'

describe('resolveTemplateList', () => {
  it('keeps an empty server catalogue empty', () => {
    expect(resolveTemplateList({ templates: [] })).toEqual({ ids: [], unavailable: false })
  })

  it('keeps real ids from the server', () => {
    expect(resolveTemplateList({ templates: ['goblin', 'kelpie'] })).toEqual({
      ids: ['goblin', 'kelpie'],
      unavailable: false,
    })
  })

  it('marks a missing payload as unavailable instead of inventing ids', () => {
    expect(resolveTemplateList(null)).toEqual({ ids: [], unavailable: true })
    expect(resolveTemplateList({})).toEqual({ ids: [], unavailable: true })
  })
})
