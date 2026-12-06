type RecordValue = Record<string, unknown>
export type QuestCatalog = Record<string, string[]>
export interface QuestReference { label: string; category: string; value: string; change: (id: string) => void }

function record(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const objectiveCatalogs: Record<string, [string, string]> = {
  talk_to_npc: ['npcs', 'target_npc'],
  kill_monster: ['monsters', 'monster_id'], defeat_monster: ['monsters', 'monster_id'],
  collect_item: ['item', 'item_id'],
  interact: ['region:interactable', 'target_id'], escort: ['region:escort_route', 'target_id'],
  synchronize: ['region:synchronisation', 'target_id'], defend: ['region:defence_point', 'target_id'],
  explore: ['region:discovery_site', 'target_id'], deliver: ['region:delivery_point', 'target_id'],
}

// Zig reads start_npc_id as a u32. NPC template slugs are a separate namespace.
export function questGivers(document: unknown) {
  if (!record(document)) return []
  return (Array.isArray(document.quests) ? document.quests : [document]).flatMap(quest => {
    if (!record(quest) || !Object.hasOwn(quest, 'start_npc_id')) return []
    return [{
      label: String(quest.quest_id ?? quest.id ?? quest.name ?? 'Quête'),
      value: String(quest.start_npc_id ?? ''),
      change(raw: string) {
        const id = Number(raw)
        if (!/^\d+$/.test(raw) || !Number.isSafeInteger(id) || id < 0 || id > 0xffffffff) return false
        quest.start_npc_id = id
        return true
      },
    }]
  })
}

// Setters modify the parsed working copy only. Unknown fields and other objectives survive editing.
export function questReferences(document: unknown): QuestReference[] {
  if (!record(document)) return []
  const rows: QuestReference[] = []
  function add(owner: RecordValue, field: string, category: string, label: string) {
    const value = owner[field]
    if (value !== undefined && typeof value !== 'string') return
    rows.push({ label, category, value: value ?? '', change: id => { owner[field] = id } })
  }
  for (const quest of Array.isArray(document.quests) ? document.quests : [document]) {
    if (!record(quest)) continue
    const name = String(quest.quest_id ?? quest.id ?? quest.name ?? 'Quête')
    for (const [index, objective] of (Array.isArray(quest.objectives) ? quest.objectives : []).entries()) {
      if (!record(objective) || typeof objective.objective_type !== 'string' || !Object.hasOwn(objectiveCatalogs, objective.objective_type)) continue
      const [category, field] = objectiveCatalogs[objective.objective_type]!
      add(objective, field, category, name + ' · ' + String(objective.id ?? index + 1))
    }
    const rewards = quest.rewards
    if (record(rewards) && Array.isArray(rewards.items)) {
      rewards.items.forEach((item, index) => {
        if (record(item)) add(item, 'item_id', 'item', name + ' · récompense ' + (index + 1))
      })
    }
  }
  return rows
}

export function addRegionTargets(catalog: QuestCatalog, document: unknown) {
  if (!record(document) || !Array.isArray(document.targets)) throw Error('Liste des cibles de région indisponible')
  for (const target of document.targets) {
    if (!record(target) || typeof target.kind !== 'string' || typeof target.id !== 'string') throw Error('Cible de région invalide')
    const key = 'region:' + target.kind
    ;(catalog[key] ??= []).push(target.id)
  }
}
