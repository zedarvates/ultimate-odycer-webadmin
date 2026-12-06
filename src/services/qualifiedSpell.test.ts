import { expect, it, vi } from 'vitest'

const transport = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } } }))
vi.mock('axios', async load => {
  const real = await load<typeof import('axios')>()
  return { ...real, default: { ...real.default, create: () => transport } }
})
import { apiService } from './api'

it('uses the family in the storage key and preserves the internal spell id', async () => {
  const spell = { id: 'fireball', name: 'Boule de feu' }
  transport.get.mockResolvedValue({ data: { template: spell, id: 'mage/fireball' } })
  transport.put.mockResolvedValue({ data: {} })
  await apiService.getTemplate('spells', 'mage/fireball')
  await apiService.updateTemplate('spells', 'sorcerer/fireball', JSON.stringify(spell))
  expect(transport.get).toHaveBeenCalledWith('/templates/spells/get/mage/fireball')
  expect(transport.put).toHaveBeenCalledWith('/templates/spells/update/sorcerer/fireball', spell)
})

it('crée un sort dans la famille choisie et conserve le contrat historique des identifiants simples', async () => {
  transport.post.mockResolvedValue({ data: {} })
  await apiService.createTemplate('spells', 'mage/fireball', '{"name":"Essai"}')
  expect(transport.post).toHaveBeenCalledWith('/templates/spells/create/mage/fireball', {id:'fireball', name:'Essai'})
  await apiService.createTemplate('npcs', 'gardien', '{"id":"ancien"}')
  expect(transport.post).toHaveBeenCalledWith('/templates/npcs/create', {id:'gardien'})
})
