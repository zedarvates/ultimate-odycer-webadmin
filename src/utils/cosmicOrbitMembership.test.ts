import { describe, expect, it } from 'vitest'
import {
  buildOrbitReassignRequest,
  orbitStateForBody,
  validateOrbitForm,
} from './cosmicOrbitMembership'
import type { OrbitMembershipResponse } from '../types/cosmicOrbits'
import { consolidateOrbitMembership } from '../components/dynamic-worlds/CosmicHierarchyEditor'

const response: OrbitMembershipResponse = {
  schema: 'ultimate-odycer.cosmic-orbit-memberships.v1',
  systems: [
    {
      id: 'sol',
      name: 'Sol',
      sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      orbits: [
        { body_id: 'terra', distance_au: 1, period_days: 365.25 },
      ],
    },
    {
      id: 'kepler',
      name: 'Kepler',
      sha256: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      orbits: [],
    },
  ],
  memberships: [
    {
      body_type: 'planet',
      body_id: 'terra',
      system_id: 'sol',
      distance_au: 1,
      period_days: 365.25,
    },
  ],
  conflicts: [
    { kind: 'multiple_membership', body_id: 'eris' },
  ],
  unassigned: [
    { body_type: 'planet', body_id: 'mars' },
  ],
}

describe('cosmic orbit membership', () => {
  it('derives the assigned planet source and form values from the latest response', () => {
    expect(orbitStateForBody(response, 'terra')).toEqual({
      kind: 'assigned',
      body_type: 'planet',
      body_id: 'terra',
      source_system_id: 'sol',
      source_sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      distance_au: 1,
      period_days: 365.25,
    })
  })

  it('derives an unassigned planet without inventing a source', () => {
    expect(orbitStateForBody(response, 'mars')).toEqual({
      kind: 'unassigned',
      body_type: 'planet',
      body_id: 'mars',
      source_system_id: null,
      source_sha256: null,
      distance_au: null,
      period_days: null,
    })
  })

  it('classifies conflicted planets before using any membership', () => {
    expect(orbitStateForBody(response, 'eris')).toEqual({
      kind: 'conflicted',
      body_type: null,
      body_id: 'eris',
      source_system_id: null,
      source_sha256: null,
      distance_au: null,
      period_days: null,
    })
  })

  it('builds a confirmed reassignment with hashes sourced only from the latest response', () => {
    expect(buildOrbitReassignRequest(response, {
      body_id: 'terra',
      target_system_id: 'kepler',
      distance_au: 2.5,
      period_days: 900,
    })).toEqual({
      schema: 'ultimate-odycer.cosmic-orbit-reassign.v1',
      confirm: true,
      body_type: 'planet',
      body_id: 'terra',
      expected_source_system_id: 'sol',
      expected_source_sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      target_system_id: 'kepler',
      expected_target_sha256: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      distance_au: 2.5,
      period_days: 900,
    })
  })

  it('rejects zero, negative, NaN, and infinite UI orbit values', () => {
    expect(validateOrbitForm({ body_id: 'terra', target_system_id: 'kepler', distance_au: 0, period_days: 0 })).toEqual([
      'La distance orbitale doit être un nombre fini strictement positif.',
      'La période orbitale doit être un nombre fini strictement positif.',
    ])
    expect(validateOrbitForm({ body_id: 'terra', target_system_id: 'kepler', distance_au: Number.NaN, period_days: Number.POSITIVE_INFINITY })).toEqual([
      'La distance orbitale doit être un nombre fini strictement positif.',
      'La période orbitale doit être un nombre fini strictement positif.',
    ])
    expect(validateOrbitForm({ body_id: 'terra', target_system_id: 'kepler', distance_au: -1, period_days: -365 })).toEqual([
      'La distance orbitale doit être un nombre fini strictement positif.',
      'La période orbitale doit être un nombre fini strictement positif.',
    ])
  })

  it.each([
    ['Planet', 'terra'],
    ['Mega Planet', 'mega'],
    ['Satellite', 'moon'],
  ] as const)('consolidates API membership for %s rows', (type, bodyId) => {
    const typedResponse: OrbitMembershipResponse = {
      ...response,
      memberships: [{ body_type: type === 'Planet' ? 'planet' : type === 'Mega Planet' ? 'mega_planet' : 'satellite', body_id: bodyId, system_id: 'sol', distance_au: 4.5, period_days: 800 }],
    }
    expect(consolidateOrbitMembership({
      id: bodyId,
      name: bodyId,
      type,
      parentName: 'legacy parent',
      orbitRadius: 0,
      conflicts: [],
      gravity: 1,
      dominantFaction: 'none',
      alignmentActive: false,
    }, typedResponse)).toMatchObject({ parentName: 'Sol', orbitRadius: 4.5 })
  })

  it('keeps a 409 reassignment conflict refresh-only', () => {
    expect(() => buildOrbitReassignRequest(response, {
      body_id: 'eris',
      target_system_id: 'kepler',
      distance_au: 2.5,
      period_days: 900,
    })).toThrow('Le catalogue cosmique a changé. Rechargez les appartenances orbitales avant de réessayer.')
  })
})
