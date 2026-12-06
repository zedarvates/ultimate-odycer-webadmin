import { describe, expect, it } from 'vitest'
import { addRegionTargets, questGivers, questReferences, type QuestCatalog } from './questReferences'

describe('références d’une chaîne de quêtes', () => {
  it('conserve le type numérique du donneur et refuse les slugs, fractions et dépassements', () => {
    const doc = { quests: [{ quest_id: 'mv_01', start_npc_id: 900 }, { quest_id: 'mv_02', start_npc_id: 901 }] }
    const [giver] = questGivers(doc)
    for (const bad of ['', '-1', 'sylvane', '2.5', '4294967296']) expect(giver!.change(bad)).toBe(false)
    expect(doc.quests[0]!.start_npc_id).toBe(900)
    expect(giver!.change('902')).toBe(true)
    expect(doc.quests.map(q => q.start_npc_id)).toEqual([902, 901])
  })
  it('remplace la cible du seul objectif choisi et conserve les données du PNJ et de la récompense', () => {
    const quest = { quest_id: 'mv_01', start_npc_id: 900, objectives: [
      { id: 'ask', objective_type: 'talk_to_npc', target_npc: 'sylvane' },
      { id: 'inspect', objective_type: 'interact', target_id: 'balise_first', quantity_required: 1 },
    ], rewards: { items: [{ item_id: 'minor_health_potion', quantity: 3 }] } }
    const copy = structuredClone({ quests: [quest] })
    const rows = questReferences(copy)
    expect(rows.map(r => r.category)).toEqual(['npcs', 'region:interactable', 'item'])
    rows[1]!.change('balise_second')
    expect(copy.quests[0]).toEqual({ ...quest, objectives: [quest.objectives[0], { ...quest.objectives[1], target_id: 'balise_second' }] })
  })
  it('différencie une cible de synchronisation d’un point de défense', () => {
    const catalog: QuestCatalog = {}
    addRegionTargets(catalog, { targets: [{ id: 'arche', kind: 'synchronisation' }, { id: 'coeur', kind: 'defence_point' }] })
    expect(catalog['region:synchronisation']).toEqual(['arche'])
    expect(catalog['region:defence_point']).toEqual(['coeur'])
    expect(() => addRegionTargets(catalog, {})).toThrow()
  })
})
