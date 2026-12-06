import type { WorldRecipeManifestReference } from './worldRecipe'

export const SOLAR_MANIFEST_SUMMARY_SCHEMA = 'ultimate-odycer.solar-system-manifest-summary.v1'
export const SOLAR_MANIFEST_LINK_SCHEMA = 'ultimate-odycer.solar-system-world-recipe-link.v1'
export const SOLAR_MANIFEST_BATCH_LINK_SCHEMA =
  'ultimate-odycer.solar-system-world-recipe-batch-link.v1'
export const SOLAR_MANIFEST_LINK_RECEIPT_SCHEMA =
  'ultimate-odycer.solar-system-world-recipe-link-receipt.v1'
export const SOLAR_MANIFEST_DRAFT_SCHEMA = 'ultimate-odycer.solar-system-world-recipe-draft.v1'
export const SOLAR_PREVIEW_REQUEST_SCHEMA = 'ultimate-odycer.solar-system-preview-request.v1'
export const SOLAR_PREVIEW_RESPONSE_SCHEMA = 'ultimate-odycer.solar-system-preview.v1'
export const SOLAR_PERSIST_REQUEST_SCHEMA = 'ultimate-odycer.solar-system-persist-request.v1'
export const SOLAR_PERSIST_RECEIPT_SCHEMA = 'ultimate-odycer.solar-system-persist-receipt.v1'
export const SOLAR_PREVIEW_LIBRARY_SCHEMA = 'ultimate-odycer.solar-system-preview-library.v1'
export const SOLAR_PREVIEW_MIN_PLANETS = 6
export const SOLAR_PREVIEW_MAX_PLANETS = 10

export type SolarManifestReference = WorldRecipeManifestReference & { planet_id: string }

export interface SolarSystemListItem {
  id: string
  name: string
  version: number
}

export interface SolarSystemListResponse {
  systems: SolarSystemListItem[]
  total: number
}

export interface SolarSystemManifestSummary {
  schema: typeof SOLAR_MANIFEST_SUMMARY_SCHEMA
  system_id: string
  name: string
  version: number
  render_scale_meters_per_unit: number | null
  orbits: Array<{ planet_id: string }>
  world_recipes: WorldRecipeManifestReference[]
}

export interface SolarManifestLinkRequest {
  schema: typeof SOLAR_MANIFEST_LINK_SCHEMA
  expected_version: number
  manifest_reference: SolarManifestReference
  render_scale_meters_per_unit?: number
}

export interface SolarManifestBatchLinkRequest {
  schema: typeof SOLAR_MANIFEST_BATCH_LINK_SCHEMA
  expected_version: number
  manifest_references: SolarManifestReference[]
  render_scale_meters_per_unit?: number
}

export interface SolarManifestLinkReceipt {
  schema: typeof SOLAR_MANIFEST_LINK_RECEIPT_SCHEMA
  status: 'linked' | 'already_linked'
  system_id: string
  version: number
  planet_id: string
  content_id: string
  linked_planet_ids?: string[]
  descriptor_sha256: string
}

export interface SolarManifestDraft {
  schema: typeof SOLAR_MANIFEST_DRAFT_SCHEMA
  system_id: string
  expected_version: number
  render_scale_meters_per_unit: number | null
  manifest_references: SolarManifestReference[]
  updated_at: string
}

export interface SolarManifestBatchReadiness {
  canActivate: boolean
  alreadyActive: boolean
  changedPlanetIds: string[]
  missingPlanetIds: string[]
  issues: string[]
  effectiveRenderScale: number | null
  candidateReferences: SolarManifestReference[]
}

export interface SolarManifestLinkReadiness {
  canLink: boolean
  alreadyLinked: boolean
  replacesExisting: boolean
  missingPlanetIds: string[]
  issues: string[]
  effectiveRenderScale: number | null
}

export interface SolarSystemPreviewRequest {
  schema: typeof SOLAR_PREVIEW_REQUEST_SCHEMA
  name: string
  system_id?: string
  seed_u64: string
  manifest_references: SolarManifestReference[]
  render_scale_meters_per_unit: number
  epoch_s: number
}

export interface SolarSystemPreviewMetrics {
  planet_count: number
  interior_hot: number
  overlaps: number
  contained: number
  exterior_cold: number
  min_radial_clearance_ratio: number
  climate_consistent: number
  climate_mismatch: number
  climate_unresolved: number
}

export interface SolarSystemPreviewResponse {
  schema: typeof SOLAR_PREVIEW_RESPONSE_SCHEMA
  persisted: false
  seed_u64: string
  manifest_json: string
  descriptor_sha256: string
  metrics: SolarSystemPreviewMetrics
}

export interface SolarPreviewLibraryEntry {
  planet_id: string
  content_id: string
  recipe_schema: string
  sha256: string
  updated_at: string
}

export interface SolarPreviewLibrary {
  schema: typeof SOLAR_PREVIEW_LIBRARY_SCHEMA
  entries: SolarPreviewLibraryEntry[]
  updated_at: string
}

export interface SolarPreviewReadiness {
  canPreview: boolean
  issues: string[]
  planetCount: number
  effectiveRenderScale: number | null
  candidateReferences: SolarManifestReference[]
}

export interface SolarPreviewComparisonRow {
  seed_u64: string
  descriptor_sha256: string
  planet_count: number
  interior_hot: number
  overlaps: number
  contained: number
  exterior_cold: number
  min_radial_clearance_ratio: number
  climate_consistent: number
  climate_mismatch: number
  climate_unresolved: number
  persisted: false
}

export interface SolarSystemPersistRequest {
  schema: typeof SOLAR_PERSIST_REQUEST_SCHEMA
  confirm: true
  expected_descriptor_sha256: string
  preview: SolarSystemPreviewRequest
}

export interface SolarSystemPersistReceipt {
  schema: typeof SOLAR_PERSIST_RECEIPT_SCHEMA
  persisted: true
  system_id: string
  name: string
  version: number
  seed_u64: string
  descriptor_sha256: string
}
