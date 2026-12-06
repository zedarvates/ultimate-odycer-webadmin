import { apiService } from './api'
import type { WorldRecipeManifestReference } from '../types/worldRecipe'
import {
  SOLAR_MANIFEST_BATCH_LINK_SCHEMA,
  SOLAR_MANIFEST_DRAFT_SCHEMA,
  SOLAR_MANIFEST_LINK_SCHEMA,
  SOLAR_PREVIEW_LIBRARY_SCHEMA,
  SOLAR_PREVIEW_MAX_PLANETS,
  SOLAR_PREVIEW_MIN_PLANETS,
  SOLAR_PREVIEW_REQUEST_SCHEMA,
  SOLAR_PREVIEW_RESPONSE_SCHEMA,
  SOLAR_PERSIST_RECEIPT_SCHEMA,
  SOLAR_PERSIST_REQUEST_SCHEMA,
  type SolarManifestBatchReadiness,
  type SolarManifestDraft,
  type SolarManifestLinkReadiness,
  type SolarManifestLinkReceipt,
  type SolarManifestReference,
  type SolarPreviewComparisonRow,
  type SolarPreviewLibrary,
  type SolarPreviewLibraryEntry,
  type SolarPreviewReadiness,
  type SolarSystemListResponse,
  type SolarSystemManifestSummary,
  type SolarSystemPreviewRequest,
  type SolarSystemPreviewResponse,
  type SolarSystemPersistReceipt,
  type SolarSystemPersistRequest,
} from '../types/solarSystemManifest'

const WORLD_MAP_RECIPE_SCHEMA = 'ultimate-odycer.world-map-recipe.v2'
const DRAFT_STORAGE_PREFIX = 'ultimate-odycer.solar-manifest-draft.v1:'
const MAX_REFERENCES = 4096
const PREVIEW_LIBRARY_STORAGE_KEY = 'ultimate-odycer.solar-system-preview-library.v1'
const MAX_U64 = (1n << 64n) - 1n
const SAFE_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/
const CANONICAL_U64_PATTERN = /^(0|[1-9][0-9]*)$/

function sameReference(
  left: WorldRecipeManifestReference | undefined,
  right: WorldRecipeManifestReference,
): boolean {
  return Boolean(
    left &&
      left.planet_id === right.planet_id &&
      left.content_id === right.content_id &&
      left.recipe_schema === right.recipe_schema &&
      left.sha256.toLowerCase() === right.sha256.toLowerCase(),
  )
}

function isManifestReference(value: unknown): value is SolarManifestReference {
  if (typeof value !== 'object' || value === null) return false
  const reference = value as Record<string, unknown>
  return (
    typeof reference.planet_id === 'string' &&
    /^[A-Za-z0-9_-]{1,128}$/.test(reference.planet_id) &&
    typeof reference.content_id === 'string' &&
    /^[A-Za-z0-9_-]{1,128}$/.test(reference.content_id) &&
    reference.recipe_schema === WORLD_MAP_RECIPE_SCHEMA &&
    typeof reference.sha256 === 'string' &&
    /^[a-fA-F0-9]{64}$/.test(reference.sha256)
  )
}

export function parseCanonicalSeedU64(value: string): bigint | null {
  if (!CANONICAL_U64_PATTERN.test(value)) return null
  try {
    const parsed = BigInt(value)
    if (parsed < 0n || parsed > MAX_U64) return null
    if (parsed.toString(10) !== value) return null
    return parsed
  } catch {
    return null
  }
}

export function incrementCanonicalSeedU64(value: string): string | null {
  const parsed = parseCanonicalSeedU64(value)
  if (parsed === null || parsed === MAX_U64) return null
  return (parsed + 1n).toString(10)
}

function isSafePreviewName(value: string): boolean {
  const trimmed = value.trim()
  return trimmed.length > 0 && trimmed.length <= 64 && trimmed === value
}

function isSafeOptionalSystemId(value: string | undefined): boolean {
  return value === undefined || SAFE_ID_PATTERN.test(value)
}

export function analyzeSolarSystemPreview(
  references: SolarManifestReference[],
  proposedRenderScale: number | null,
  name: string,
  seedU64: string,
  systemId?: string,
): SolarPreviewReadiness {
  const issues: string[] = []
  if (!isSafePreviewName(name)) {
    issues.push('Le nom du systeme doit faire 1 a 64 caracteres, sans padding.')
  }
  if (!isSafeOptionalSystemId(systemId)) {
    issues.push("L'identifiant optionnel du systeme n'est pas un identifiant sur.")
  }
  if (parseCanonicalSeedU64(seedU64) === null) {
    issues.push('Le seed doit etre une chaine decimale u64 canonique, sans zero initial.')
  }
  if (
    proposedRenderScale === null ||
    !Number.isFinite(proposedRenderScale) ||
    proposedRenderScale < 1 ||
    proposedRenderScale > 1e12
  ) {
    issues.push('Definissez une echelle commune comprise entre 1 et 10^12 metres par unite.')
  }

  const byPlanet = new Map<string, SolarManifestReference>()
  const byContent = new Set<string>()
  for (const reference of references) {
    if (!isManifestReference(reference)) {
      issues.push('La bibliotheque locale contient un recu de publication invalide.')
      continue
    }
    if (byPlanet.has(reference.planet_id)) {
      issues.push(`Le recu ${reference.planet_id} est duplique.`)
      continue
    }
    if (byContent.has(reference.content_id)) {
      issues.push(`Le content_id ${reference.content_id} est utilise deux fois.`)
      continue
    }
    byPlanet.set(reference.planet_id, reference)
    byContent.add(reference.content_id)
  }

  const planetCount = byPlanet.size
  if (planetCount < SOLAR_PREVIEW_MIN_PLANETS || planetCount > SOLAR_PREVIEW_MAX_PLANETS) {
    issues.push(
      `La previsualisation exige ${SOLAR_PREVIEW_MIN_PLANETS} a ${SOLAR_PREVIEW_MAX_PLANETS} planetes publiees.`,
    )
  }

  return {
    canPreview: issues.length === 0,
    issues,
    planetCount,
    effectiveRenderScale:
      proposedRenderScale !== null && Number.isFinite(proposedRenderScale) ? proposedRenderScale : null,
    candidateReferences: [...byPlanet.values()],
  }
}

export function buildSolarSystemPreviewRequest(
  name: string,
  seedU64: string,
  references: SolarManifestReference[],
  renderScaleMetersPerUnit: number,
  systemId?: string,
  epochS = 0,
): SolarSystemPreviewRequest | null {
  const readiness = analyzeSolarSystemPreview(references, renderScaleMetersPerUnit, name, seedU64, systemId)
  if (!readiness.canPreview || readiness.effectiveRenderScale === null) return null
  if (!Number.isInteger(epochS)) return null
  return {
    schema: SOLAR_PREVIEW_REQUEST_SCHEMA,
    name,
    ...(systemId ? { system_id: systemId } : {}),
    seed_u64: seedU64,
    manifest_references: readiness.candidateReferences,
    render_scale_meters_per_unit: readiness.effectiveRenderScale,
    epoch_s: epochS,
  }
}

function isPreviewMetrics(value: unknown): value is SolarSystemPreviewResponse['metrics'] {
  if (typeof value !== 'object' || value === null) return false
  const metrics = value as Record<string, unknown>
  const counts = ['planet_count', 'interior_hot', 'overlaps', 'contained', 'exterior_cold', 'climate_consistent', 'climate_mismatch', 'climate_unresolved'] as const
  for (const key of counts) {
    if (typeof metrics[key] !== 'number' || !Number.isInteger(metrics[key]) || (metrics[key] as number) < 0) {
      return false
    }
  }
  return (
    typeof metrics.min_radial_clearance_ratio === 'number' &&
    Number.isFinite(metrics.min_radial_clearance_ratio) &&
    metrics.min_radial_clearance_ratio >= 1.1 &&
    (metrics.interior_hot as number) +
      (metrics.overlaps as number) +
      (metrics.contained as number) +
      (metrics.exterior_cold as number) ===
      (metrics.planet_count as number) &&
    (metrics.climate_consistent as number) +
      (metrics.climate_mismatch as number) +
      (metrics.climate_unresolved as number) ===
      (metrics.planet_count as number) &&
    (metrics.planet_count as number) >= SOLAR_PREVIEW_MIN_PLANETS &&
    (metrics.planet_count as number) <= SOLAR_PREVIEW_MAX_PLANETS
  )
}

export function parseSolarSystemPreviewResponse(value: unknown): SolarSystemPreviewResponse | null {
  if (typeof value !== 'object' || value === null) return null
  const candidate = value as Record<string, unknown>
  if (Object.keys(candidate).length !== 6) return null
  if (
    candidate.schema !== SOLAR_PREVIEW_RESPONSE_SCHEMA ||
    candidate.persisted !== false ||
    typeof candidate.seed_u64 !== 'string' ||
    parseCanonicalSeedU64(candidate.seed_u64) === null ||
    typeof candidate.manifest_json !== 'string' ||
    candidate.manifest_json.length === 0 ||
    typeof candidate.descriptor_sha256 !== 'string' ||
    !/^[a-fA-F0-9]{64}$/.test(candidate.descriptor_sha256) ||
    !isPreviewMetrics(candidate.metrics)
  ) {
    return null
  }
  try {
    JSON.parse(candidate.manifest_json)
  } catch {
    return null
  }
  return candidate as unknown as SolarSystemPreviewResponse
}

export function toSolarPreviewComparisonRow(preview: SolarSystemPreviewResponse): SolarPreviewComparisonRow {
  return {
    seed_u64: preview.seed_u64,
    descriptor_sha256: preview.descriptor_sha256,
    planet_count: preview.metrics.planet_count,
    interior_hot: preview.metrics.interior_hot,
    overlaps: preview.metrics.overlaps,
    contained: preview.metrics.contained,
    exterior_cold: preview.metrics.exterior_cold,
    min_radial_clearance_ratio: preview.metrics.min_radial_clearance_ratio,
    climate_consistent: preview.metrics.climate_consistent,
    climate_mismatch: preview.metrics.climate_mismatch,
    climate_unresolved: preview.metrics.climate_unresolved,
    persisted: false,
  }
}

export function solarPreviewDownloadName(preview: SolarSystemPreviewResponse): string {
  return `solar-preview-${preview.seed_u64}-${preview.descriptor_sha256.slice(0, 12)}.json`
}

function parsePreviewLibraryEntry(value: unknown): SolarPreviewLibraryEntry | null {
  if (!isManifestReference(value) || typeof value !== 'object' || value === null) return null
  const candidate = value as SolarManifestReference & { updated_at?: unknown }
  if (typeof candidate.updated_at !== 'string' || candidate.updated_at.length === 0) return null
  return {
    planet_id: candidate.planet_id,
    content_id: candidate.content_id,
    recipe_schema: candidate.recipe_schema,
    sha256: candidate.sha256,
    updated_at: candidate.updated_at,
  }
}

export function parseSolarPreviewLibrary(raw: string | null): SolarPreviewLibrary | null {
  if (!raw) return { schema: SOLAR_PREVIEW_LIBRARY_SCHEMA, entries: [], updated_at: new Date(0).toISOString() }
  try {
    const value = JSON.parse(raw) as Partial<SolarPreviewLibrary>
    if (
      value.schema !== SOLAR_PREVIEW_LIBRARY_SCHEMA ||
      typeof value.updated_at !== 'string' ||
      !Array.isArray(value.entries) ||
      value.entries.length > SOLAR_PREVIEW_MAX_PLANETS
    ) {
      return null
    }
    const entries: SolarPreviewLibraryEntry[] = []
    const planetIds = new Set<string>()
    for (const item of value.entries) {
      const parsed = parsePreviewLibraryEntry(item)
      if (!parsed || planetIds.has(parsed.planet_id)) return null
      planetIds.add(parsed.planet_id)
      entries.push(parsed)
    }
    return { schema: SOLAR_PREVIEW_LIBRARY_SCHEMA, entries, updated_at: value.updated_at }
  } catch {
    return null
  }
}

export function upsertSolarPreviewLibraryEntry(
  library: SolarPreviewLibrary,
  reference: SolarManifestReference,
): SolarPreviewLibrary {
  const nextEntry: SolarPreviewLibraryEntry = {
    ...reference,
    updated_at: new Date().toISOString(),
  }
  const remaining = library.entries.filter((entry) => entry.planet_id !== reference.planet_id)
  remaining.push(nextEntry)
  remaining.sort((left, right) => left.planet_id.localeCompare(right.planet_id))
  return {
    schema: SOLAR_PREVIEW_LIBRARY_SCHEMA,
    entries: remaining.slice(-SOLAR_PREVIEW_MAX_PLANETS),
    updated_at: nextEntry.updated_at,
  }
}

export function removeSolarPreviewLibraryEntry(library: SolarPreviewLibrary, planetId: string): SolarPreviewLibrary {
  return {
    schema: SOLAR_PREVIEW_LIBRARY_SCHEMA,
    entries: library.entries.filter((entry) => entry.planet_id !== planetId),
    updated_at: new Date().toISOString(),
  }
}

export function loadSolarPreviewLibrary(): SolarPreviewLibrary {
  if (typeof window === 'undefined') {
    return { schema: SOLAR_PREVIEW_LIBRARY_SCHEMA, entries: [], updated_at: new Date(0).toISOString() }
  }
  try {
    return (
      parseSolarPreviewLibrary(window.localStorage.getItem(PREVIEW_LIBRARY_STORAGE_KEY)) ?? {
        schema: SOLAR_PREVIEW_LIBRARY_SCHEMA,
        entries: [],
        updated_at: new Date(0).toISOString(),
      }
    )
  } catch {
    return { schema: SOLAR_PREVIEW_LIBRARY_SCHEMA, entries: [], updated_at: new Date(0).toISOString() }
  }
}

export function saveSolarPreviewLibrary(library: SolarPreviewLibrary): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(PREVIEW_LIBRARY_STORAGE_KEY, JSON.stringify(library))
    return true
  } catch {
    return false
  }
}

export async function previewSolarSystemV2(
  request: SolarSystemPreviewRequest,
): Promise<SolarSystemPreviewResponse> {
  const response = await apiService.post<unknown>('/solar-systems/generate', request)
  const parsed = parseSolarSystemPreviewResponse(response.data)
  if (!parsed) {
    throw new Error('La previsualisation solaire a renvoye un contrat invalide.')
  }
  if (parsed.seed_u64 !== request.seed_u64) {
    throw new Error('Le seed renvoye par le serveur n est pas identique a la requete.')
  }
  if (parsed.persisted !== false) {
    throw new Error('La previsualisation a tente de persister un manifeste.')
  }
  return parsed
}

export function buildSolarSystemPersistRequest(
  preview: SolarSystemPreviewRequest,
  expectedDescriptorSha256: string,
  confirm: boolean,
): SolarSystemPersistRequest | null {
  if (!confirm) return null
  if (!/^[a-fA-F0-9]{64}$/.test(expectedDescriptorSha256)) return null
  if (preview.schema !== SOLAR_PREVIEW_REQUEST_SCHEMA) return null
  return {
    schema: SOLAR_PERSIST_REQUEST_SCHEMA,
    confirm: true,
    expected_descriptor_sha256: expectedDescriptorSha256.toLowerCase(),
    preview,
  }
}

export function parseSolarSystemPersistReceipt(value: unknown): SolarSystemPersistReceipt | null {
  if (typeof value !== 'object' || value === null) return null
  const candidate = value as Record<string, unknown>
  if (Object.keys(candidate).length !== 7) return null
  if (
    candidate.schema !== SOLAR_PERSIST_RECEIPT_SCHEMA ||
    candidate.persisted !== true ||
    typeof candidate.system_id !== 'string' ||
    !/^\d+$/.test(candidate.system_id) ||
    typeof candidate.name !== 'string' ||
    candidate.name.length === 0 ||
    typeof candidate.version !== 'number' ||
    candidate.version !== 1 ||
    typeof candidate.seed_u64 !== 'string' ||
    parseCanonicalSeedU64(candidate.seed_u64) === null ||
    typeof candidate.descriptor_sha256 !== 'string' ||
    !/^[a-fA-F0-9]{64}$/.test(candidate.descriptor_sha256)
  ) {
    return null
  }
  return candidate as unknown as SolarSystemPersistReceipt
}

export async function persistSolarSystemV2(
  request: SolarSystemPersistRequest,
): Promise<SolarSystemPersistReceipt> {
  if (request.confirm !== true) {
    throw new Error('La persistance exige confirm=true.')
  }
  const response = await apiService.post<unknown>('/solar-systems/create', request)
  const parsed = parseSolarSystemPersistReceipt(response.data)
  if (!parsed) {
    throw new Error('La persistance solaire a renvoye un contrat invalide.')
  }
  if (parsed.descriptor_sha256.toLowerCase() !== request.expected_descriptor_sha256.toLowerCase()) {
    throw new Error('Le SHA persiste n est pas identique a la previsualisation.')
  }
  if (parsed.seed_u64 !== request.preview.seed_u64) {
    throw new Error('Le seed persiste n est pas identique a la previsualisation.')
  }
  return parsed
}

export function analyzeSolarManifestBatch(
  summary: SolarSystemManifestSummary,
  draftReferences: SolarManifestReference[],
  proposedRenderScale: number | null,
): SolarManifestBatchReadiness {
  const issues: string[] = []
  const orbitIds = summary.orbits.map((orbit) => orbit.planet_id)
  const orbitIdSet = new Set(orbitIds)
  if (orbitIdSet.size !== orbitIds.length) {
    issues.push('Le manifeste contient plusieurs orbites avec le même planet_id.')
  }

  const activeByPlanet = new Map<string, SolarManifestReference>()
  for (const current of summary.world_recipes) {
    if (!isManifestReference(current) || !orbitIdSet.has(current.planet_id)) {
      issues.push('Les références actives sont invalides ou visent une planète absente du système.')
      continue
    }
    if (activeByPlanet.has(current.planet_id)) {
      issues.push(`La planète ${current.planet_id} possède plusieurs recettes actives.`)
      continue
    }
    activeByPlanet.set(current.planet_id, current)
  }

  const draftByPlanet = new Map<string, SolarManifestReference>()
  for (const reference of draftReferences) {
    if (!isManifestReference(reference)) {
      issues.push('Le brouillon contient un reçu de publication invalide.')
      continue
    }
    if (!orbitIdSet.has(reference.planet_id)) {
      issues.push(`La planète ${reference.planet_id} n’existe pas dans les orbites de ce système.`)
      continue
    }
    if (draftByPlanet.has(reference.planet_id)) {
      issues.push(`Le brouillon contient plusieurs reçus pour ${reference.planet_id}.`)
      continue
    }
    draftByPlanet.set(reference.planet_id, reference)
  }

  const candidateByPlanet = new Map(activeByPlanet)
  for (const [planetId, reference] of draftByPlanet) candidateByPlanet.set(planetId, reference)
  const missingPlanetIds = orbitIds.filter((planetId) => !candidateByPlanet.has(planetId))
  if (missingPlanetIds.length > 0) {
    issues.push('Ajoutez un reçu publié pour chaque orbite avant l’activation atomique.')
  }

  let effectiveRenderScale = summary.render_scale_meters_per_unit
  if (effectiveRenderScale === null) {
    if (
      proposedRenderScale === null ||
      !Number.isFinite(proposedRenderScale) ||
      proposedRenderScale < 1 ||
      proposedRenderScale > 1e12
    ) {
      issues.push('Définissez une échelle commune comprise entre 1 et 10¹² mètres par unité.')
    } else {
      effectiveRenderScale = proposedRenderScale
    }
  } else if (proposedRenderScale !== null && proposedRenderScale !== effectiveRenderScale) {
    issues.push('L’échelle active du système ne peut pas être remplacée par ce brouillon.')
  }

  const changedPlanetIds = [...draftByPlanet.entries()]
    .filter(([planetId, reference]) => !sameReference(activeByPlanet.get(planetId), reference))
    .map(([planetId]) => planetId)
  const alreadyActive = draftByPlanet.size > 0 && changedPlanetIds.length === 0 && issues.length === 0

  return {
    canActivate: issues.length === 0 && changedPlanetIds.length > 0,
    alreadyActive,
    changedPlanetIds,
    missingPlanetIds,
    issues,
    effectiveRenderScale,
    candidateReferences: orbitIds.flatMap((planetId) => {
      const reference = candidateByPlanet.get(planetId)
      return reference ? [reference] : []
    }),
  }
}

export function analyzeSolarManifestLink(
  summary: SolarSystemManifestSummary,
  reference: WorldRecipeManifestReference,
  proposedRenderScale: number | null,
): SolarManifestLinkReadiness {
  if (!isManifestReference(reference)) {
    return {
      canLink: false,
      alreadyLinked: false,
      replacesExisting: false,
      missingPlanetIds: summary.orbits.map((orbit) => orbit.planet_id),
      issues: ['Le reçu ne contient pas de référence de planète valide. Republiez la recette avec un planet_id.'],
      effectiveRenderScale: summary.render_scale_meters_per_unit,
    }
  }
  const batch = analyzeSolarManifestBatch(summary, [reference], proposedRenderScale)
  const active = summary.world_recipes.find((item) => item.planet_id === reference.planet_id)
  return {
    canLink: batch.canActivate,
    alreadyLinked: batch.alreadyActive,
    replacesExisting: Boolean(active),
    missingPlanetIds: batch.missingPlanetIds,
    issues: batch.issues,
    effectiveRenderScale: batch.effectiveRenderScale,
  }
}

export function rebaseSolarManifestDraft(
  draft: SolarManifestDraft | null,
  summary: SolarSystemManifestSummary,
  fallbackRenderScale: number | null,
): SolarManifestDraft {
  const orbitIds = new Set(summary.orbits.map((orbit) => orbit.planet_id))
  const activeByPlanet = new Map(
    summary.world_recipes
      .filter(isManifestReference)
      .map((reference) => [reference.planet_id, reference] as const),
  )
  const referencesByPlanet = new Map<string, SolarManifestReference>()
  if (draft?.system_id === summary.system_id) {
    for (const reference of draft.manifest_references) {
      if (!isManifestReference(reference) || !orbitIds.has(reference.planet_id)) continue
      if (sameReference(activeByPlanet.get(reference.planet_id), reference)) continue
      referencesByPlanet.set(reference.planet_id, reference)
    }
  }
  return {
    schema: SOLAR_MANIFEST_DRAFT_SCHEMA,
    system_id: summary.system_id,
    expected_version: summary.version,
    render_scale_meters_per_unit:
      summary.render_scale_meters_per_unit ?? draft?.render_scale_meters_per_unit ?? fallbackRenderScale,
    manifest_references: [...referencesByPlanet.values()],
    updated_at: new Date().toISOString(),
  }
}

export function upsertSolarManifestDraft(
  draft: SolarManifestDraft,
  reference: SolarManifestReference,
  renderScaleMetersPerUnit: number | null,
): SolarManifestDraft {
  const references = draft.manifest_references.filter((item) => item.planet_id !== reference.planet_id)
  references.push(reference)
  return {
    ...draft,
    render_scale_meters_per_unit: renderScaleMetersPerUnit,
    manifest_references: references,
    updated_at: new Date().toISOString(),
  }
}

export function removeSolarManifestDraftReference(
  draft: SolarManifestDraft,
  planetId: string,
): SolarManifestDraft {
  return {
    ...draft,
    manifest_references: draft.manifest_references.filter((reference) => reference.planet_id !== planetId),
    updated_at: new Date().toISOString(),
  }
}

export function parseSolarManifestDraft(raw: string | null, systemId: string): SolarManifestDraft | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<SolarManifestDraft>
    if (
      value.schema !== SOLAR_MANIFEST_DRAFT_SCHEMA ||
      value.system_id !== systemId ||
      !Number.isInteger(value.expected_version) ||
      (value.expected_version ?? 0) < 1 ||
      !Array.isArray(value.manifest_references) ||
      value.manifest_references.length > MAX_REFERENCES ||
      typeof value.updated_at !== 'string'
    ) {
      return null
    }
    const scale = value.render_scale_meters_per_unit
    if (scale !== null && (typeof scale !== 'number' || !Number.isFinite(scale) || scale < 1 || scale > 1e12)) {
      return null
    }
    if (!value.manifest_references.every(isManifestReference)) return null
    const planetIds = value.manifest_references.map((reference) => reference.planet_id)
    if (new Set(planetIds).size !== planetIds.length) return null
    return value as SolarManifestDraft
  } catch {
    return null
  }
}

function draftStorageKey(systemId: string): string {
  return `${DRAFT_STORAGE_PREFIX}${systemId}`
}

export function loadSolarManifestDraft(systemId: string): SolarManifestDraft | null {
  if (typeof window === 'undefined') return null
  try {
    return parseSolarManifestDraft(window.localStorage.getItem(draftStorageKey(systemId)), systemId)
  } catch {
    return null
  }
}

export function saveSolarManifestDraft(draft: SolarManifestDraft): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(draftStorageKey(draft.system_id), JSON.stringify(draft))
    return true
  } catch {
    return false
  }
}

export function clearSolarManifestDraft(systemId: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.removeItem(draftStorageKey(systemId))
    return true
  } catch {
    return false
  }
}

export async function listSolarSystems(): Promise<SolarSystemListResponse> {
  const response = await apiService.get<SolarSystemListResponse>('/solar-systems/list')
  return response.data
}

export async function getSolarSystemManifest(systemId: string): Promise<SolarSystemManifestSummary> {
  const response = await apiService.get<SolarSystemManifestSummary>(
    `/solar-systems/manifest/${encodeURIComponent(systemId)}`,
  )
  return response.data
}

export async function linkWorldRecipeToSolarSystem(
  summary: SolarSystemManifestSummary,
  reference: SolarManifestReference,
  renderScaleMetersPerUnit: number | null,
): Promise<SolarManifestLinkReceipt> {
  const response = await apiService.post<SolarManifestLinkReceipt>(
    `/solar-systems/manifest/${encodeURIComponent(summary.system_id)}`,
    {
      schema: SOLAR_MANIFEST_LINK_SCHEMA,
      expected_version: summary.version,
      manifest_reference: reference,
      ...(summary.render_scale_meters_per_unit === null && renderScaleMetersPerUnit !== null
        ? { render_scale_meters_per_unit: renderScaleMetersPerUnit }
        : {}),
    },
  )
  return response.data
}

export async function linkWorldRecipesToSolarSystem(
  summary: SolarSystemManifestSummary,
  references: SolarManifestReference[],
  renderScaleMetersPerUnit: number | null,
): Promise<SolarManifestLinkReceipt> {
  const response = await apiService.post<SolarManifestLinkReceipt>(
    `/solar-systems/manifest/${encodeURIComponent(summary.system_id)}`,
    {
      schema: SOLAR_MANIFEST_BATCH_LINK_SCHEMA,
      expected_version: summary.version,
      manifest_references: references,
      ...(summary.render_scale_meters_per_unit === null && renderScaleMetersPerUnit !== null
        ? { render_scale_meters_per_unit: renderScaleMetersPerUnit }
        : {}),
    },
  )
  return response.data
}
