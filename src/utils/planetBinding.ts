export interface PlanetKillZone {
  enabled: boolean
  deepest_point_y: number
  offset_meters: number
  radius_meters: number
  center_x: number
  center_z: number
  respawn_x: number
  respawn_y: number
  respawn_z: number
}

export interface PlanetViewModel {
  id: string
  name: string
  system: string
  coordinates: string
  gravity: number
  inputs: PlanetInputs
  biomes: string[]
  cities: string[]
  dungeons: string[]
  creaturePool: PlanetCreaturePool
  weatherProfile: WeatherProfile
  status: 'draft' | 'published'
  kill_zone: PlanetKillZone
  descriptor: string
}

export interface PlanetInputs {
  seed: number
  gravity_ms2: number
  oxygen_fraction: number
  pressure_atm: number
  temperature_k: number
  star_luminosity: number
}

export interface PlanetCreaturePool {
  include: string[]
  exclude: string[]
}

export const WEATHER_PROFILES = [
  '',
  'clear',
  'cloudy',
  'rainy',
  'stormy',
  'snowy',
  'foggy',
  'windy',
  'hot',
  'cold',
  'magical_storm',
  'blood_moon',
  'eclipse',
] as const

export type WeatherProfile = (typeof WEATHER_PROFILES)[number]

export const EARTH_GRAVITY_MS2 = 9.80665

export function gravityMs2ToG(gravityMs2: number): number {
  return gravityMs2 / EARTH_GRAVITY_MS2
}

export function gravityGToMs2(gravityG: number): number {
  return gravityG * EARTH_GRAVITY_MS2
}

const DEFAULT_KILL_ZONE: PlanetKillZone = {
  enabled: false,
  deepest_point_y: 0,
  offset_meters: 800,
  radius_meters: 500,
  center_x: 0,
  center_z: 0,
  respawn_x: 0,
  respawn_y: 10,
  respawn_z: 0,
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function killZoneFrom(value: unknown): PlanetKillZone {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  return {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : DEFAULT_KILL_ZONE.enabled,
    deepest_point_y: numberOr(source.deepest_point_y, DEFAULT_KILL_ZONE.deepest_point_y),
    offset_meters: numberOr(source.offset_meters, DEFAULT_KILL_ZONE.offset_meters),
    radius_meters: numberOr(source.radius_meters, DEFAULT_KILL_ZONE.radius_meters),
    center_x: numberOr(source.center_x, DEFAULT_KILL_ZONE.center_x),
    center_z: numberOr(source.center_z, DEFAULT_KILL_ZONE.center_z),
    respawn_x: numberOr(source.respawn_x, DEFAULT_KILL_ZONE.respawn_x),
    respawn_y: numberOr(source.respawn_y, DEFAULT_KILL_ZONE.respawn_y),
    respawn_z: numberOr(source.respawn_z, DEFAULT_KILL_ZONE.respawn_z),
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function normalizeTemplateIds(values: unknown): string[] {
  if (!Array.isArray(values)) return []

  const unique = new Set<string>()
  for (const value of values) {
    if (typeof value !== 'string') continue
    const id = value.trim().toLowerCase().replace(/\s+/g, '_')
    if (id && /^[a-z0-9_-]+$/.test(id)) unique.add(id)
  }
  return [...unique]
}

function normalizeCreaturePatterns(values: unknown): string[] {
  if (!Array.isArray(values)) return []

  const unique = new Set<string>()
  for (const value of values) {
    if (typeof value !== 'string') continue
    const pattern = value.trim().toLowerCase()
    if (pattern === '*' || /^[a-z0-9_-]+\*?$/.test(pattern)) unique.add(pattern)
  }
  return [...unique]
}

function creaturePoolFrom(value: unknown): PlanetCreaturePool {
  const source = value && typeof value === 'object'
    ? value as Record<string, unknown>
    : {}
  return {
    include: normalizeCreaturePatterns(source.include),
    exclude: normalizeCreaturePatterns(source.exclude),
  }
}

function weatherProfileFrom(value: unknown): WeatherProfile {
  if (typeof value !== 'string') return ''
  const normalized = value.trim().toLowerCase()
  return (WEATHER_PROFILES as readonly string[]).includes(normalized)
    ? normalized as WeatherProfile
    : ''
}

function inputsFrom(value: unknown): PlanetInputs {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  return {
    seed: Math.max(0, Math.trunc(numberOr(source.seed, 0))),
    gravity_ms2: clamp(numberOr(source.gravity_ms2, EARTH_GRAVITY_MS2), 0.001, 1000),
    oxygen_fraction: clamp(numberOr(source.oxygen_fraction, 0), 0, 1),
    pressure_atm: clamp(numberOr(source.pressure_atm, 0), 0, 10_000),
    temperature_k: clamp(numberOr(source.temperature_k, 288.15), 0.001, 10_000),
    star_luminosity: clamp(numberOr(source.star_luminosity, 1), 0.001, 1_000_000),
  }
}

export function planetFromBinding(binding: Record<string, unknown>): PlanetViewModel {
  const id = String(binding.planet_id ?? binding.id ?? '')
  const inputs = inputsFrom(binding.inputs)
  const coordinates = binding.coordinates && typeof binding.coordinates === 'object'
    ? binding.coordinates as Record<string, unknown>
    : null

  return {
    id,
    name: String(binding.name ?? (id || 'Planète sans nom')),
    system: String(binding.solar_system_id ?? 'Non attribué'),
    coordinates: coordinates
      ? `X: ${numberOr(coordinates.x, 0)}, Y: ${numberOr(coordinates.y, 0)}, Z: ${numberOr(coordinates.z, 0)}`
      : 'Non renseignées',
    gravity: gravityMs2ToG(inputs.gravity_ms2),
    inputs,
    biomes: normalizeTemplateIds(binding.biomes),
    cities: normalizeTemplateIds(binding.cities),
    dungeons: normalizeTemplateIds(binding.dungeons),
    creaturePool: creaturePoolFrom(binding.creature_pool),
    weatherProfile: weatherProfileFrom(binding.weather_profile),
    status: 'published',
    kill_zone: killZoneFrom(binding.kill_zone),
    descriptor: JSON.stringify(binding, null, 2),
  }
}

export function updatePlanetBiomes(
  planet: PlanetViewModel,
  values: string[],
): PlanetViewModel {
  const biomes = normalizeTemplateIds(values)
  const descriptor = JSON.parse(planet.descriptor) as Record<string, unknown>
  descriptor.biomes = biomes
  return {
    ...planet,
    status: 'draft',
    biomes,
    descriptor: JSON.stringify(descriptor, null, 2),
  }
}

export interface PlanetWorldAssignments {
  cities?: string[]
  dungeons?: string[]
}

export function updatePlanetWorldAssignments(
  planet: PlanetViewModel,
  update: PlanetWorldAssignments,
): PlanetViewModel {
  const cities = update.cities === undefined
    ? planet.cities
    : normalizeTemplateIds(update.cities)
  const dungeons = update.dungeons === undefined
    ? planet.dungeons
    : normalizeTemplateIds(update.dungeons)
  const descriptor = JSON.parse(planet.descriptor) as Record<string, unknown>
  descriptor.cities = cities
  descriptor.dungeons = dungeons
  return {
    ...planet,
    status: 'draft',
    cities,
    dungeons,
    descriptor: JSON.stringify(descriptor, null, 2),
  }
}

export function updatePlanetCreaturePool(
  planet: PlanetViewModel,
  update: Partial<PlanetCreaturePool>,
): PlanetViewModel {
  const creaturePool = {
    include: update.include === undefined
      ? planet.creaturePool.include
      : normalizeCreaturePatterns(update.include),
    exclude: update.exclude === undefined
      ? planet.creaturePool.exclude
      : normalizeCreaturePatterns(update.exclude),
  }
  const descriptor = JSON.parse(planet.descriptor) as Record<string, unknown>
  descriptor.creature_pool = creaturePool
  return {
    ...planet,
    status: 'draft',
    creaturePool,
    descriptor: JSON.stringify(descriptor, null, 2),
  }
}

export function updatePlanetWeatherProfile(
  planet: PlanetViewModel,
  profile: WeatherProfile,
): PlanetViewModel {
  const weatherProfile = weatherProfileFrom(profile)
  const descriptor = JSON.parse(planet.descriptor) as Record<string, unknown>
  descriptor.weather_profile = weatherProfile
  return {
    ...planet,
    status: 'draft',
    weatherProfile,
    descriptor: JSON.stringify(descriptor, null, 2),
  }
}

export function updatePlanetInputs(
  planet: PlanetViewModel,
  update: Partial<PlanetInputs>,
): PlanetViewModel {
  const inputs = inputsFrom({ ...planet.inputs, ...update, seed: planet.inputs.seed })
  const descriptor = JSON.parse(planet.descriptor) as Record<string, unknown>
  descriptor.inputs = inputs
  return {
    ...planet,
    status: 'draft',
    gravity: gravityMs2ToG(inputs.gravity_ms2),
    inputs,
    descriptor: JSON.stringify(descriptor, null, 2),
  }
}

export function updatePlanetKillZone(
  planet: PlanetViewModel,
  update: Partial<PlanetKillZone>,
): PlanetViewModel {
  const kill_zone = { ...planet.kill_zone, ...update }
  const descriptor = JSON.parse(planet.descriptor) as Record<string, unknown>
  descriptor.kill_zone = kill_zone
  return {
    ...planet,
    status: 'draft',
    kill_zone,
    descriptor: JSON.stringify(descriptor, null, 2),
  }
}
