export type CosmicBodyType = 'planet' | 'mega_planet' | 'satellite'

export interface CosmicOrbit {
  body_id: string
  distance_au: number
  period_days: number
}

export interface CosmicSystemSnapshot {
  id: string
  name: string
  sha256: string
  orbits: CosmicOrbit[]
}

export interface CosmicMembership {
  body_type: CosmicBodyType
  body_id: string
  system_id: string
  distance_au: number
  period_days: number
}

export interface CosmicConflict {
  kind: string
  body_id: string
}

export interface CosmicBodyRef {
  body_type: CosmicBodyType
  body_id: string
}

export interface OrbitMembershipResponse {
  schema: 'ultimate-odycer.cosmic-orbit-memberships.v1'
  systems: CosmicSystemSnapshot[]
  memberships: CosmicMembership[]
  conflicts: CosmicConflict[]
  unassigned: CosmicBodyRef[]
}

export interface OrbitReassignRequest {
  schema: 'ultimate-odycer.cosmic-orbit-reassign.v1'
  confirm: true
  body_type: CosmicBodyType
  body_id: string
  expected_source_system_id: string | null
  expected_source_sha256: string | null
  target_system_id: string
  expected_target_sha256: string
  distance_au: number
  period_days: number
}

export interface OrbitReassignReceipt {
  schema: 'ultimate-odycer.cosmic-orbit-reassign-result.v1'
  transaction_id: string | null
  changed: boolean
  changed_system_ids: string[]
  final_hashes: Array<{ system_id: string; sha256: string }>
}
