import { describe, expect, it } from 'vitest'
import {
  analyzeSolarManifestBatch,
  analyzeSolarManifestLink,
  analyzeSolarSystemPreview,
  buildSolarSystemPreviewRequest,
  buildSolarSystemPersistRequest,
  incrementCanonicalSeedU64,
  parseCanonicalSeedU64,
  parseSolarManifestDraft,
  parseSolarSystemPreviewResponse,
  parseSolarSystemPersistReceipt,
  rebaseSolarManifestDraft,
  solarPreviewDownloadName,
  toSolarPreviewComparisonRow,
  upsertSolarManifestDraft,
} from './solarSystemManifest'
import {
  SOLAR_MANIFEST_DRAFT_SCHEMA,
  SOLAR_MANIFEST_SUMMARY_SCHEMA,
  SOLAR_PREVIEW_RESPONSE_SCHEMA,
  SOLAR_PERSIST_RECEIPT_SCHEMA,
  type SolarManifestDraft,
  type SolarManifestReference,
  type SolarSystemManifestSummary,
} from '../types/solarSystemManifest'
import type { WorldRecipeManifestReference } from '../types/worldRecipe'

const gaia: WorldRecipeManifestReference = {
  planet_id: 'gaia',
  content_id: 'gaia-v2',
  recipe_schema: 'ultimate-odycer.world-map-recipe.v2',
  sha256: 'a'.repeat(64),
}

const aqua: SolarManifestReference = {
  planet_id: 'aqua',
  content_id: 'aqua-v1',
  recipe_schema: 'ultimate-odycer.world-map-recipe.v2',
  sha256: 'b'.repeat(64),
}

function summary(overrides: Partial<SolarSystemManifestSummary> = {}): SolarSystemManifestSummary {
  return {
    schema: SOLAR_MANIFEST_SUMMARY_SCHEMA,
    system_id: '42',
    name: 'Sol',
    version: 3,
    render_scale_meters_per_unit: 10_000_000,
    orbits: [{ planet_id: 'gaia' }],
    world_recipes: [],
    ...overrides,
  }
}

function sixPlanets(): SolarManifestReference[] {
  return Array.from({ length: 6 }, (_, index) => ({
    planet_id: `planet-0${index + 1}`,
    content_id: `map-0${index + 1}`,
    recipe_schema: 'ultimate-odycer.world-map-recipe.v2',
    sha256: (index % 2 === 0 ? 'a' : 'b').repeat(64),
  }))
}

describe('analyzeSolarManifestLink', () => {
  it('accepts a complete single-orbit link', () => {
    const result = analyzeSolarManifestLink(summary(), gaia, null)
    expect(result.canLink).toBe(true)
    expect(result.missingPlanetIds).toEqual([])
  })

  it('refuses to invent missing recipes for other orbits', () => {
    const result = analyzeSolarManifestLink(
      summary({ orbits: [{ planet_id: 'gaia' }, { planet_id: 'aqua' }] }),
      gaia,
      null,
    )
    expect(result.canLink).toBe(false)
    expect(result.missingPlanetIds).toEqual(['aqua'])
  })

  it('refuses a receipt for a planet outside the system', () => {
    const result = analyzeSolarManifestLink(summary(), { ...gaia, planet_id: 'mars' }, null)
    expect(result.canLink).toBe(false)
    expect(result.issues[0]).toContain('orbites')
  })

  it('requires an explicit scale for a legacy manifest', () => {
    const legacy = summary({ render_scale_meters_per_unit: null })
    expect(analyzeSolarManifestLink(legacy, gaia, null).canLink).toBe(false)
    expect(analyzeSolarManifestLink(legacy, gaia, 10_000_000).canLink).toBe(true)
  })

  it('allows replacement without changing the active scale', () => {
    const active = summary({ world_recipes: [{ ...gaia, content_id: 'gaia-v1' }] })
    const result = analyzeSolarManifestLink(active, gaia, null)
    expect(result.canLink).toBe(true)
    expect(result.replacesExisting).toBe(true)
  })

  it('does not create a new version when the exact recipe is already active', () => {
    const active = summary({ world_recipes: [gaia] })
    const result = analyzeSolarManifestLink(active, gaia, null)
    expect(result.alreadyLinked).toBe(true)
    expect(result.canLink).toBe(false)
  })
})

describe('solar manifest multi-planet draft', () => {
  it('completes a new two-orbit system without a partial server manifest', () => {
    const system = summary({
      orbits: [{ planet_id: 'gaia' }, { planet_id: 'aqua' }],
      world_recipes: [],
    })
    const result = analyzeSolarManifestBatch(system, [gaia as SolarManifestReference, aqua], null)
    expect(result.canActivate).toBe(true)
    expect(result.missingPlanetIds).toEqual([])
    expect(result.candidateReferences.map((reference) => reference.planet_id)).toEqual(['gaia', 'aqua'])
  })

  it('upserts a newer receipt for the same planet', () => {
    const system = summary()
    const base = rebaseSolarManifestDraft(null, system, 10_000_000)
    const first = upsertSolarManifestDraft(base, gaia as SolarManifestReference, 10_000_000)
    const newer = { ...gaia, content_id: 'gaia-v3', sha256: 'c'.repeat(64) } as SolarManifestReference
    const replaced = upsertSolarManifestDraft(first, newer, 10_000_000)
    expect(replaced.manifest_references).toEqual([newer])
  })

  it('rebases a local draft onto the current optimistic version and drops an already active receipt', () => {
    const oldDraft: SolarManifestDraft = {
      schema: SOLAR_MANIFEST_DRAFT_SCHEMA,
      system_id: '42',
      expected_version: 2,
      render_scale_meters_per_unit: 10_000_000,
      manifest_references: [gaia as SolarManifestReference, aqua],
      updated_at: '2026-08-09T00:00:00.000Z',
    }
    const current = summary({
      version: 4,
      orbits: [{ planet_id: 'gaia' }, { planet_id: 'aqua' }],
      world_recipes: [gaia],
    })
    const rebased = rebaseSolarManifestDraft(oldDraft, current, null)
    expect(rebased.expected_version).toBe(4)
    expect(rebased.manifest_references).toEqual([aqua])
  })

  it('rejects corrupted or duplicate persisted receipts', () => {
    const duplicateDraft: SolarManifestDraft = {
      schema: SOLAR_MANIFEST_DRAFT_SCHEMA,
      system_id: '42',
      expected_version: 3,
      render_scale_meters_per_unit: 10_000_000,
      manifest_references: [gaia as SolarManifestReference, gaia as SolarManifestReference],
      updated_at: '2026-08-09T00:00:00.000Z',
    }
    expect(parseSolarManifestDraft('{broken', '42')).toBeNull()
    expect(parseSolarManifestDraft(JSON.stringify(duplicateDraft), '42')).toBeNull()
  })

  it('treats a fully active system with no local draft as healthy coverage', () => {
    const active = summary({ world_recipes: [gaia] })
    const result = analyzeSolarManifestBatch(active, [], null)
    expect(result.canActivate).toBe(false)
    expect(result.missingPlanetIds).toEqual([])
    expect(result.issues).toEqual([])
  })
})

describe('solar system preview contract', () => {
  it('keeps the maximum u64 seed as exact decimal text', () => {
    expect(parseCanonicalSeedU64('18446744073709551615')).toBe(18446744073709551615n)
    expect(parseCanonicalSeedU64('01')).toBeNull()
    expect(incrementCanonicalSeedU64('18446744073709551615')).toBeNull()
    expect(incrementCanonicalSeedU64('1')).toBe('2')
  })

  it('refuses fewer than six published receipts', () => {
    const result = analyzeSolarSystemPreview(sixPlanets().slice(0, 5), 10_000_000, 'Preview', '1')
    expect(result.canPreview).toBe(false)
    expect(result.issues[0]).toContain('6 a 10')
  })

  it('builds a strict preview request from six valid receipts', () => {
    const request = buildSolarSystemPreviewRequest(
      'Deterministic preview',
      '18446744073709551615',
      sixPlanets(),
      10_000_000,
      'deterministic-preview',
    )
    expect(request).not.toBeNull()
    expect(request?.seed_u64).toBe('18446744073709551615')
    expect(request?.manifest_references).toHaveLength(6)
    expect(request?.schema).toBe('ultimate-odycer.solar-system-preview-request.v1')
  })

  it('rejects a persisted or extra-field preview payload', () => {
    const valid = {
      schema: SOLAR_PREVIEW_RESPONSE_SCHEMA,
      persisted: false,
      seed_u64: '18446744073709551615',
      manifest_json: '{"seed":18446744073709551615}',
      descriptor_sha256: 'a'.repeat(64),
      metrics: {
        planet_count: 6,
        interior_hot: 2,
        overlaps: 1,
        contained: 1,
        exterior_cold: 2,
        min_radial_clearance_ratio: 1.12,
        climate_consistent: 0,
        climate_mismatch: 0,
        climate_unresolved: 6,
      },
    }
    expect(parseSolarSystemPreviewResponse(valid)?.persisted).toBe(false)
    expect(parseSolarSystemPreviewResponse({ ...valid, persisted: true })).toBeNull()
    expect(parseSolarSystemPreviewResponse({ ...valid, unexpected: true })).toBeNull()
    expect(toSolarPreviewComparisonRow(parseSolarSystemPreviewResponse(valid)!).seed_u64).toBe(
      '18446744073709551615',
    )
    expect(solarPreviewDownloadName(parseSolarSystemPreviewResponse(valid)!)).toBe(
      'solar-preview-18446744073709551615-aaaaaaaaaaaa.json',
    )
  })
})

describe('solar system persist contract', () => {
  it('refuses to build a persist request without explicit confirmation', () => {
    const preview = buildSolarSystemPreviewRequest(
      'Deterministic preview',
      '18446744073709551615',
      sixPlanets(),
      10_000_000,
      'deterministic-preview',
    )
    expect(preview).not.toBeNull()
    expect(buildSolarSystemPersistRequest(preview!, 'a'.repeat(64), false)).toBeNull()
    expect(buildSolarSystemPersistRequest(preview!, 'not-a-sha', true)).toBeNull()
    const request = buildSolarSystemPersistRequest(preview!, 'A'.repeat(64), true)
    expect(request?.confirm).toBe(true)
    expect(request?.expected_descriptor_sha256).toBe('a'.repeat(64))
    expect(request?.schema).toBe('ultimate-odycer.solar-system-persist-request.v1')
  })

  it('rejects a preview-shaped or extra-field persist receipt', () => {
    const valid = {
      schema: SOLAR_PERSIST_RECEIPT_SCHEMA,
      persisted: true,
      system_id: '12',
      name: 'Persisted preview',
      version: 1,
      seed_u64: '18446744073709551615',
      descriptor_sha256: 'a'.repeat(64),
    }
    expect(parseSolarSystemPersistReceipt(valid)?.persisted).toBe(true)
    expect(parseSolarSystemPersistReceipt({ ...valid, persisted: false })).toBeNull()
    expect(parseSolarSystemPersistReceipt({ ...valid, system_id: 'system_1' })).toBeNull()
    expect(parseSolarSystemPersistReceipt({ ...valid, unexpected: true })).toBeNull()
  })
})
