import {
  WORLD_RECIPE_SCHEMA,
  type WorldRecipeBundleSelection,
  type WorldRecipeDocument,
  type WorldRecipeOutputDescriptor,
  type WorldRecipeSelectedAsset,
  type WorldRecipeUploadSession,
} from '../types/worldRecipe'
import { sha256 } from './sha256'

export { sha256Portable } from './sha256'

const RECIPE_FILE_NAME = 'world_recipe.json'
const MAX_RECIPE_BYTES = 1024 * 1024
const MAX_ASSET_BYTES = 256 * 1024 * 1024
const MAX_REQUIRED_ASSET_BYTES = 512 * 1024 * 1024
const MAX_BUNDLE_BYTES = 1024 * 1024 * 1024
const MAX_OUTPUTS = 64
const REQUIRED_OUTPUTS = ['height_r16', 'albedo', 'biome_index'] as const
const SHA256_PATTERN = /^[a-f0-9]{64}$/
const SAFE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const SAFE_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/
export class WorldRecipeBundleError extends Error {
  readonly issues: string[]

  constructor(issues: string[]) {
    super(issues[0] ?? 'Bundle de planète invalide')
    this.name = 'WorldRecipeBundleError'
    this.issues = issues
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function getRecord(parent: Record<string, unknown>, key: string): Record<string, unknown> | null {
  const value = parent[key]
  return isRecord(value) ? value : null
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] * 0x1000000 +
    bytes[offset + 1] * 0x10000 +
    bytes[offset + 2] * 0x100 +
    bytes[offset + 3]
  )
}

async function readPngDimensions(file: File): Promise<{ width: number; height: number } | null> {
  if (file.size < 24) return null
  const header = new Uint8Array(await file.slice(0, 24).arrayBuffer())
  const signature = [137, 80, 78, 71, 13, 10, 26, 10]
  if (!signature.every((byte, index) => header[index] === byte)) return null
  if (String.fromCharCode(...header.slice(12, 16)) !== 'IHDR') return null
  return {
    width: readUint32BE(header, 16),
    height: readUint32BE(header, 20),
  }
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

function asPositiveInteger(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null
}

export function isSafeWorldIdentifier(value: string): boolean {
  return /^[A-Za-z0-9_-]+$/.test(value)
}

export function suggestedWorldIdentifier(name: string, recipeSha256: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return `${slug || 'world'}-${recipeSha256.slice(0, 12)}`
}

export function assertBundleMatchesSession(
  selection: WorldRecipeBundleSelection,
  session: WorldRecipeUploadSession,
): void {
  const issues: string[] = []
  if (selection.recipeSha256 !== session.recipe_sha256) {
    issues.push('La recette sélectionnée ne correspond pas au SHA-256 de cette session.')
  }

  const localByName = new Map(selection.assets.map((asset) => [asset.file.name, asset.file.size]))
  for (const remote of session.files) {
    if (localByName.get(remote.file) !== remote.size_bytes) {
      issues.push(`Le fichier ${remote.file} est absent ou sa taille ne correspond pas à la session.`)
    }
  }
  if (session.files.length !== selection.assets.length) {
    issues.push('Le nombre de fichiers de la session ne correspond pas au bundle sélectionné.')
  }

  if (issues.length > 0) throw new WorldRecipeBundleError(issues)
}

export async function inspectWorldRecipeBundle(
  inputFiles: readonly File[],
): Promise<WorldRecipeBundleSelection> {
  const issues: string[] = []
  const recipeFiles = inputFiles.filter((file) => file.name === RECIPE_FILE_NAME)
  if (recipeFiles.length !== 1) {
    throw new WorldRecipeBundleError([
      recipeFiles.length === 0
        ? 'world_recipe.json est absent de la sélection.'
        : 'Plusieurs fichiers world_recipe.json ont été sélectionnés.',
    ])
  }

  const recipeFile = recipeFiles[0]
  if (recipeFile.size === 0 || recipeFile.size > MAX_RECIPE_BYTES) {
    throw new WorldRecipeBundleError(['world_recipe.json doit contenir entre 1 octet et 1 Mio.'])
  }

  const recipeBytes = await recipeFile.arrayBuffer()
  let parsed: unknown
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(recipeBytes)
    parsed = JSON.parse(text)
  } catch {
    throw new WorldRecipeBundleError(['world_recipe.json ne contient pas un JSON UTF-8 valide.'])
  }

  if (!isRecord(parsed)) {
    throw new WorldRecipeBundleError(['La racine de world_recipe.json doit être un objet.'])
  }

  const world = getRecord(parsed, 'world')
  const quality = getRecord(parsed, 'quality')
  const dimensions = quality ? getRecord(quality, 'dimensions') : null
  const outputs = getRecord(parsed, 'outputs')
  const runtimeTarget = getRecord(parsed, 'runtime_target')

  if (parsed.schema !== WORLD_RECIPE_SCHEMA) issues.push(`Le schéma requis est ${WORLD_RECIPE_SCHEMA}.`)
  if (!world) issues.push('La section world est absente.')
  if (!quality) issues.push('La section quality est absente.')
  if (!dimensions) issues.push('Les dimensions quality.dimensions sont absentes.')
  if (!outputs) issues.push('La section outputs est absente.')
  if (!runtimeTarget) issues.push('La cible runtime_target est absente.')

  const worldName = world?.name
  if (typeof worldName !== 'string' || worldName.trim().length === 0 || worldName.length > 128) {
    issues.push('world.name doit être un nom non vide de 128 caractères maximum.')
  }
  if (world?.kind !== 'planet' && world?.kind !== 'mega_planet') {
    issues.push('world.kind doit valoir planet ou mega_planet.')
  }
  if (world?.projection !== 'equirectangular') {
    issues.push('La projection doit être equirectangular.')
  }
  if (!isPositiveFinite(world?.radius_m)) issues.push('world.radius_m doit être strictement positif.')
  if (typeof world?.seed_u64 !== 'string' || !/^\d+$/.test(world.seed_u64)) {
    issues.push('world.seed_u64 doit être un entier non signé encodé en texte.')
  }

  if (quality?.ready_for_runtime !== true) issues.push('La recette n’est pas marquée ready_for_runtime.')
  if (!Array.isArray(quality?.errors) || quality.errors.length > 0) {
    issues.push('quality.errors doit être une liste vide.')
  }

  const width = asPositiveInteger(dimensions?.width)
  const height = asPositiveInteger(dimensions?.height)
  if (!width || !height || width !== height * 2 || width > 16_384 || height > 16_384) {
    issues.push('Les cartes doivent être équirectangulaires en 2:1, au maximum 16384 × 8192.')
  }

  if (
    runtimeTarget?.component !== 'CubeSpherePlanet' ||
    runtimeTarget?.height_model !== 'EquirectHeightmap'
  ) {
    issues.push('runtime_target doit viser CubeSpherePlanet / EquirectHeightmap.')
  }

  const outputEntries = outputs ? Object.entries(outputs) : []
  if (outputEntries.length === 0 || outputEntries.length > MAX_OUTPUTS) {
    issues.push(`La recette doit déclarer entre 1 et ${MAX_OUTPUTS} sorties.`)
  }
  for (const required of REQUIRED_OUTPUTS) {
    if (!outputs || !(required in outputs)) issues.push(`La sortie obligatoire ${required} est absente.`)
  }

  const selectedByName = new Map<string, File>()
  for (const file of inputFiles) {
    if (file === recipeFile) continue
    if (selectedByName.has(file.name)) {
      issues.push(`Plusieurs fichiers portent le nom ${file.name}.`)
    } else {
      selectedByName.set(file.name, file)
    }
  }

  const assets: WorldRecipeSelectedAsset[] = []
  const declaredNames = new Set<string>()
  let requiredAssetBytes = 0
  let totalSizeBytes = recipeFile.size

  for (const [key, value] of outputEntries) {
    if (!SAFE_KEY_PATTERN.test(key) || !isRecord(value)) {
      issues.push(`La sortie ${key} possède un descripteur invalide.`)
      continue
    }

    const fileName = value.file
    const expectedSize = asPositiveInteger(value.size_bytes)
    const expectedSha = value.sha256
    if (typeof fileName !== 'string' || !SAFE_NAME_PATTERN.test(fileName)) {
      issues.push(`Le nom de fichier déclaré pour ${key} n’est pas sûr.`)
      continue
    }
    if (declaredNames.has(fileName)) issues.push(`Le fichier ${fileName} est déclaré plusieurs fois.`)
    declaredNames.add(fileName)
    if (typeof expectedSha !== 'string' || !SHA256_PATTERN.test(expectedSha)) {
      issues.push(`Le SHA-256 déclaré pour ${fileName} est invalide.`)
    }
    if (!expectedSize || expectedSize > MAX_ASSET_BYTES) {
      issues.push(`${fileName} doit contenir entre 1 octet et 256 Mio.`)
      continue
    }

    if (key === 'height_r16' && !fileName.endsWith('.bin')) {
      issues.push('height_r16 doit référencer un fichier .bin.')
    }
    if ((key === 'albedo' || key === 'biome_index') && !fileName.endsWith('.png')) {
      issues.push(`${key} doit référencer un fichier .png.`)
    }
    if (!fileName.endsWith('.png') && !fileName.endsWith('.bin')) {
      issues.push(`${fileName} doit être un fichier .png ou .bin.`)
    }

    const selected = selectedByName.get(fileName)
    if (!selected) {
      issues.push(`Le fichier déclaré ${fileName} n’a pas été sélectionné.`)
      continue
    }
    if (selected.size !== expectedSize) {
      issues.push(`${fileName} pèse ${selected.size} octets au lieu des ${expectedSize} déclarés.`)
    }

    const descriptor: WorldRecipeOutputDescriptor = {
      file: fileName,
      sha256: typeof expectedSha === 'string' ? expectedSha : '',
      size_bytes: expectedSize,
    }
    assets.push({ key, descriptor, file: selected })
    totalSizeBytes += expectedSize
    if (REQUIRED_OUTPUTS.some((required) => required === key)) requiredAssetBytes += expectedSize
  }

  if (requiredAssetBytes > MAX_REQUIRED_ASSET_BYTES) {
    issues.push('Les trois sorties obligatoires dépassent ensemble 512 Mio.')
  }
  if (totalSizeBytes > MAX_BUNDLE_BYTES) issues.push('Le bundle complet dépasse 1 Gio.')

  if (width && height) {
    const heightAsset = assets.find((asset) => asset.key === 'height_r16')
    if (heightAsset && heightAsset.file.size !== width * height * 2) {
      issues.push('La heightmap R16 ne contient pas exactement width × height × 2 octets.')
    }
    for (const key of ['albedo', 'biome_index']) {
      const pngAsset = assets.find((asset) => asset.key === key)
      if (!pngAsset) continue
      const pngDimensions = await readPngDimensions(pngAsset.file)
      if (!pngDimensions) {
        issues.push(`${pngAsset.file.name} ne possède pas un en-tête PNG/IHDR valide.`)
      } else if (pngDimensions.width !== width || pngDimensions.height !== height) {
        issues.push(`${pngAsset.file.name} ne correspond pas aux dimensions ${width} × ${height}.`)
      }
    }
  }

  if (issues.length > 0) throw new WorldRecipeBundleError(issues)

  const typedRecipe = parsed as unknown as WorldRecipeDocument
  const ignoredFileCount = Array.from(selectedByName.keys()).filter((name) => !declaredNames.has(name)).length
  return {
    recipe: typedRecipe,
    recipeFile,
    recipeSha256: await sha256(recipeBytes),
    assets,
    totalSizeBytes,
    ignoredFileCount,
  }
}
