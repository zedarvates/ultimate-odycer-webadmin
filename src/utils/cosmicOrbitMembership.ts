import type {
  CosmicBodyType,
  OrbitMembershipResponse,
  OrbitReassignRequest,
} from '../types/cosmicOrbits'

export interface OrbitFormInput {
  body_id: string
  target_system_id: string
  distance_au: number
  period_days: number
}

export interface BodyOrbitState {
  kind: 'assigned' | 'unassigned' | 'conflicted' | 'unknown'
  body_type: CosmicBodyType | null
  body_id: string
  source_system_id: string | null
  source_sha256: string | null
  distance_au: number | null
  period_days: number | null
}

export const ORBIT_REASSIGN_CONFLICT_MESSAGE = 'Le catalogue cosmique a changé. Rechargez les appartenances orbitales avant de réessayer.'

function emptyState(kind: 'conflicted' | 'unknown', bodyId: string): BodyOrbitState {
  return {
    kind,
    body_type: null,
    body_id: bodyId,
    source_system_id: null,
    source_sha256: null,
    distance_au: null,
    period_days: null,
  }
}

export function orbitStateForBody(response: OrbitMembershipResponse, bodyId: string): BodyOrbitState {
  if (response.conflicts.some((conflict) => conflict.body_id === bodyId)) return emptyState('conflicted', bodyId)

  const membership = response.memberships.find((candidate) => candidate.body_id === bodyId)
  if (membership) {
    const source = response.systems.find((system) => system.id === membership.system_id)
    if (!source) return emptyState('conflicted', bodyId)
    return {
      kind: 'assigned',
      body_type: membership.body_type,
      body_id: bodyId,
      source_system_id: source.id,
      source_sha256: source.sha256,
      distance_au: membership.distance_au,
      period_days: membership.period_days,
    }
  }

  const unassigned = response.unassigned.find((candidate) => candidate.body_id === bodyId)
  if (!unassigned) return emptyState('unknown', bodyId)
  return {
    kind: 'unassigned',
    body_type: unassigned.body_type,
    body_id: bodyId,
    source_system_id: null,
    source_sha256: null,
    distance_au: null,
    period_days: null,
  }
}

export function validateOrbitForm(input: OrbitFormInput): string[] {
  const errors: string[] = []
  if (!Number.isFinite(input.distance_au) || input.distance_au <= 0) {
    errors.push('La distance orbitale doit être un nombre fini strictement positif.')
  }
  if (!Number.isFinite(input.period_days) || input.period_days <= 0) {
    errors.push('La période orbitale doit être un nombre fini strictement positif.')
  }
  return errors
}

export function buildOrbitReassignRequest(response: OrbitMembershipResponse, input: OrbitFormInput): OrbitReassignRequest {
  const errors = validateOrbitForm(input)
  if (errors.length > 0) throw new Error(errors.join(' '))

  const state = orbitStateForBody(response, input.body_id)
  if (state.kind === 'conflicted') throw new Error(ORBIT_REASSIGN_CONFLICT_MESSAGE)
  if (state.kind === 'unknown' || !state.body_type) throw new Error('Le corps cosmique n’existe pas dans la réponse la plus récente.')

  const target = response.systems.find((system) => system.id === input.target_system_id)
  if (!target) throw new Error('Le système cible n’existe pas dans la réponse la plus récente.')

  return {
    schema: 'ultimate-odycer.cosmic-orbit-reassign.v1',
    confirm: true,
    body_type: state.body_type,
    body_id: state.body_id,
    expected_source_system_id: state.source_system_id,
    expected_source_sha256: state.source_sha256,
    target_system_id: target.id,
    expected_target_sha256: target.sha256,
    distance_au: input.distance_au,
    period_days: input.period_days,
  }
}
