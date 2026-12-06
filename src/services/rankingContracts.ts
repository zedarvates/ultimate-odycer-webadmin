import type { RankingCategory, RankingEntry } from '../types/api'

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || 'error' in value) {
    throw new Error('Réponse de classement incompatible avec ce module.')
  }
  return value as Record<string, unknown>
}
function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}
function unsigned(value: unknown, minimum = 0): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum
}
function uint32(value: unknown, minimum = 0): value is number {
  return unsigned(value, minimum) && value <= 0xffff_ffff
}

export function requireRankingCategory(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/.test(value) ||
      ['categories', 'stats', 'recalculate'].includes(value)) {
    throw new Error('Identifiant de catégorie de classement invalide.')
  }
  return value
}

export function requireRankingLimit(value: unknown): number {
  if (!unsigned(value, 1) || value > 100) {
    throw new Error('La limite du classement doit être un entier entre 1 et 100.')
  }
  return value
}

export function readRankingCategories(value: unknown): RankingCategory[] {
  if (!Array.isArray(value)) throw new Error('Catégories de classement incompatibles avec ce module.')
  const identities = new Set<string>()
  return value.map(raw => {
    const item = record(raw)
    const id = requireRankingCategory(item.id)
    if (!text(item.name) || identities.has(id)) throw new Error('Catégorie de classement invalide ou dupliquée.')
    identities.add(id)
    return { id, name: item.name, ...(typeof item.description === 'string' ? { description: item.description } : {}) }
  })
}

export function readRankings(value: unknown, limit: number): RankingEntry[] {
  // Native level/gold handlers return arrays. The empty envelope returned by
  // unsupported categories is scaffolding, not a confirmed empty leaderboard.
  if (!Array.isArray(value) || value.length > limit) {
    throw new Error('Lecture du classement indisponible : réponse serveur incompatible.')
  }
  const identities = new Set<number>()
  const ranks = new Set<number>()
  return value.map(raw => {
    const item = record(raw)
    if (!uint32(item.id, 1) || !uint32(item.rank, 1) || item.rank > limit ||
        !text(item.name) || !unsigned(item.value) ||
        identities.has(item.id) || ranks.has(item.rank) ||
        (item.class != null && !text(item.class)) ||
        (item.level != null && !uint32(item.level))) {
      throw new Error('Entrée de classement invalide ou dupliquée.')
    }
    identities.add(item.id)
    ranks.add(item.rank)
    // ranking.zig supplies a fixed label per category, not the character's class.
    // Leave class unavailable until the endpoint reads authoritative class data.
    return {
      id: item.id, rank: item.rank, name: item.name, value: item.value,
      ...(uint32(item.level) ? { level: item.level } : {}),
    }
  })
}
