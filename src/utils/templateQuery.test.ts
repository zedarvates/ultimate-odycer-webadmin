import { describe, expect, it } from 'vitest'
import { cosmicTemplateType, registryFamilyForLocalType, templateTypeFromSearch } from './templateQuery'

describe('templateTypeFromSearch', () => {
  const allowed = ['creatures', 'planets', 'mega_planets', 'satellites', 'solar_systems']

  it('selects an allowed type from the URL', () => {
    expect(templateTypeFromSearch('?type=satellites', allowed, 'creatures')).toBe('satellites')
  })

  it('falls back when the URL requests an unknown type', () => {
    expect(templateTypeFromSearch('?type=../../secrets', allowed, 'creatures')).toBe('creatures')
  })

  it('falls back when no type is provided', () => {
    expect(templateTypeFromSearch('', allowed, 'creatures')).toBe('creatures')
  })
})

describe('cosmicTemplateType', () => {
  it('maps every cosmic UI type to its canonical template folder', () => {
    expect(cosmicTemplateType('Planet')).toBe('planets')
    expect(cosmicTemplateType('Mega Planet')).toBe('mega_planets')
    expect(cosmicTemplateType('Satellite')).toBe('satellites')
    expect(cosmicTemplateType('Solar System')).toBe('solar_systems')
  })
})

describe('registryFamilyForLocalType', () => {
  it('maps singular local folders to public registry families', () => {
    expect(registryFamilyForLocalType('ability')).toBe('abilities')
    expect(registryFamilyForLocalType('class')).toBe('classes')
    expect(registryFamilyForLocalType('creatures')).toBe('creatures')
  })
})
